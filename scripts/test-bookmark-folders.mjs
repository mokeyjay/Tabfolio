import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

// 在独立内存中运行开发环境的书签 API，不读取或修改浏览器的真实书签。
const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
}
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
after(() => server.close())
const store = await server.ssrLoadModule('/src/state/bookmarksStore.ts')
const { bookmarksApi, findById } = await server.ssrLoadModule('/src/platform/bookmarks.ts')
const { getMeta, updateMeta } = await server.ssrLoadModule('/src/state/metaStore.ts')
const { recordVisit } = await server.ssrLoadModule('/src/state/statsStore.ts')
const { localArea } = await server.ssrLoadModule('/src/platform/storage.ts')
const { getSettings, updateSettings } = await server.ssrLoadModule('/src/state/settingsStore.ts')
await store.loadBookmarks()
const node = (id) => findById(store.getRoot(), id)
const create = (parentId, title, url) => store.createBookmark({ parentId, title, url })

await test('保留内容只提升一级，保持混合内容的顺序、子树、图标和访问统计', async () => {
  const a = await create('1', 'a')
  const left = await create(a, '之前', 'https://before.example/')
  const b = await create(a, 'b')
  const right = await create(a, '之后', 'https://after.example/')
  const c = await create(b, 'c')
  const d = await create(b, 'd', 'https://d.example/')
  const e = await create(b, 'e')
  const nested = await create(c, '深层书签', 'https://nested.example/')
  const oldKey = node(nested).key
  await updateMeta(oldKey, { icon: { kind: 'local', id: 'kept-icon', mime: 'image/png', deviceId: 'test' } })
  await localArea.set('img:kept-icon', { dataUrl: 'data:image/png;base64,test' })
  recordVisit(oldKey)
  updateSettings((settings) => ({ ...settings, selection: {
    ...settings.selection, lastFolderPath: node(c).path, pinnedFolderPath: node(c).path,
  } }))

  await store.removeBookmark(node(b), { keepContents: true })
  assert.equal(node(b), null)
  assert.deepEqual(node(a).children.map((child) => child.id), [left, c, d, e, right])
  assert.equal(node(c).parentId, a)
  assert.equal(node(e).parentId, a)
  assert.equal(node(nested).parentId, c)
  assert.equal(node(nested).url, 'https://nested.example/')
  assert.equal(getMeta()[node(nested).key].icon.id, 'kept-icon')
  assert.equal(getMeta()[oldKey], undefined)
  assert.equal((await localArea.get('stats'))[node(nested).key].count, 1)
  assert.ok(await localArea.get('img:kept-icon'))
  assert.equal(getSettings().selection.pinnedFolderPath, node(c).path)
  assert.equal(getSettings().selection.lastFolderPath, node(c).path)
})

await test('一起删除递归清理内容及其图标，并清空失效的钉住目录', async () => {
  const folder = await create('1', '递归删除')
  const child = await create(folder, '子目录')
  const bookmark = await create(child, '子书签', 'https://remove.example/')
  const key = node(bookmark).key
  await updateMeta(key, { icon: { kind: 'local', id: 'removed-icon', mime: 'image/png', deviceId: 'test' } })
  await localArea.set('img:removed-icon', { dataUrl: 'test' })
  recordVisit(key)
  updateSettings((settings) => ({ ...settings, selection: { ...settings.selection, pinnedFolderPath: node(child).path } }))
  await store.removeBookmark(node(folder))
  for (const id of [folder, child, bookmark]) assert.equal(node(id), null)
  assert.equal(getMeta()[key], undefined)
  assert.equal((await localArea.get('stats'))[key], undefined)
  assert.equal(await localArea.get('img:removed-icon'), undefined)
  assert.equal(getSettings().selection.pinnedFolderPath, null)
})

await test('删除重名目录不会清掉幸存目录的数据，也不会混入被删目录的统计', async () => {
  const parent = await create('1', '重名测试')
  const first = await create(parent, '同名')
  const second = await create(parent, '同名')
  await updateMeta(node(first).key, { icon: { kind: 'url', url: 'https://first.example/icon.png' } })
  await updateMeta(node(second).key, { icon: { kind: 'url', url: 'https://second.example/icon.png' } })
  recordVisit(node(first).key)
  recordVisit(node(second).key)
  recordVisit(node(second).key)
  await store.removeBookmark(node(first), { keepContents: true })
  assert.equal(getMeta()[node(second).key].icon.url, 'https://second.example/icon.png')
  assert.equal((await localArea.get('stats'))[node(second).key].count, 2)
})

await test('中途移动失败时保留未移动内容，刷新状态后可以重试', async () => {
  const parent = await create('1', '移动失败测试')
  const folder = await create(parent, 'b')
  const first = await create(folder, 'c')
  const second = await create(folder, 'd')
  const originalMove = bookmarksApi.move
  bookmarksApi.move = async (id, dest) => {
    if (id === second) throw new Error('模拟移动失败')
    return originalMove(id, dest)
  }
  try {
    await assert.rejects(store.removeBookmark(node(folder), { keepContents: true }), /模拟移动失败/)
  } finally {
    bookmarksApi.move = originalMove
  }
  assert.equal(node(first).parentId, parent)
  assert.equal(node(second).parentId, folder)
  assert.ok(node(folder))
  await store.removeBookmark(node(folder), { keepContents: true })
  assert.deepEqual(node(parent).children.map((child) => child.id), [first, second])
})

await test('保留内容时有新项目写入，不会递归删除新项目', async () => {
  const folder = await create('1', '并发新增测试')
  const originalRemove = bookmarksApi.remove
  let added
  bookmarksApi.remove = async (id, isFolder) => {
    if (id === folder) added = (await bookmarksApi.create({ parentId: folder, title: '新到内容' })).id
    return originalRemove(id, isFolder)
  }
  try {
    await assert.rejects(store.removeBookmark(node(folder), { keepContents: true }))
  } finally {
    bookmarksApi.remove = originalRemove
  }
  assert.ok(node(folder))
  assert.equal(node(added).parentId, folder)
})

await test('使用最新目录内容删除，并保护浏览器内置目录', async () => {
  const parent = await create('1', '最新内容测试')
  const folder = await create(parent, 'b')
  const stale = node(folder)
  const child = await create(folder, '之后新增的内容')
  await store.removeBookmark(stale, { keepContents: true })
  assert.equal(node(child).parentId, parent)
  const empty = await create(parent, '空目录')
  await store.removeBookmark(node(empty), { keepContents: true })
  assert.equal(node(empty), null)
  await assert.rejects(store.removeBookmark(node('1')))
  assert.ok(node('1'))
})

await test('根书签目录无法改名或移动，普通目录仍可编辑', async () => {
  for (const id of ['1', '2']) {
    const rootFolder = node(id)
    const originalTitle = rootFolder.title
    await assert.rejects(store.saveBookmark(rootFolder, { title: '改名', parentId: '2' }))
    await assert.rejects(store.updateBookmark(rootFolder, { title: '改名' }))
    assert.equal(node(id).title, originalTitle)
    assert.equal(node(id).parentId, '0')
  }
  const folder = await create('1', '普通目录')
  await store.saveBookmark(node(folder), { title: '修改成功', parentId: '2' })
  assert.equal(node(folder).title, '修改成功')
  assert.equal(node(folder).parentId, '2')
})
