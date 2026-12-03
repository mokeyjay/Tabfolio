import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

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
const { persistBookmarkDrop } = await server.ssrLoadModule('/src/app/bookmarkDrop.ts')
await store.loadBookmarks()
const node = (id) => findById(store.getRoot(), id)
const create = (parentId, title, url) => store.createBookmark({ parentId, title, url })
const order = (id) => node(id).children.map((child) => child.id)
const deferred = () => {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

await test('落位必须等待浏览器写入和书签树发布，不能只等 move 请求完成', async () => {
  const parent = await create('1', '异步落位')
  const a = await create(parent, 'a', 'https://a.example/')
  const b = await create(parent, 'b', 'https://b.example/')
  const c = await create(parent, 'c', 'https://c.example/')
  const originalMove = bookmarksApi.move
  const originalGetTree = bookmarksApi.getTree
  const writeGate = deferred()
  const treeGate = deferred()
  const treeRequested = deferred()
  let refreshing = false
  let finished = false
  bookmarksApi.move = async (...args) => {
    await writeGate.promise
    await originalMove(...args)
    refreshing = true
  }
  bookmarksApi.getTree = async () => {
    if (refreshing) {
      treeRequested.resolve()
      await treeGate.promise
    }
    return originalGetTree()
  }
  const pending = persistBookmarkDrop(node(a), { kind: 'node', node: node(c) }).then(() => { finished = true })
  try {
    await Promise.resolve()
    assert.equal(finished, false)
    assert.deepEqual(order(parent), [a, b, c])
    writeGate.resolve()
    await Promise.race([treeRequested.promise, pending])
    assert.equal(finished, false)
    assert.deepEqual(order(parent), [a, b, c])
    treeGate.resolve()
    await pending
    assert.equal(finished, true)
    assert.deepEqual(order(parent), [b, c, a])
  } finally {
    writeGate.resolve()
    treeGate.resolve()
    bookmarksApi.move = originalMove
    bookmarksApi.getTree = originalGetTree
    await pending
  }
})

await test('保存失败保留原顺序并向调用方报告失败，恢复后可重试', async () => {
  const parent = await create('1', '保存失败')
  const a = await create(parent, 'a', 'https://a.example/')
  const b = await create(parent, 'b', 'https://b.example/')
  const originalMove = bookmarksApi.move
  bookmarksApi.move = async () => { throw new Error('写入失败') }
  try {
    await assert.rejects(persistBookmarkDrop(node(a), { kind: 'node', node: node(b) }), /写入失败/)
    assert.deepEqual(order(parent), [a, b])
  } finally {
    bookmarksApi.move = originalMove
  }
  await persistBookmarkDrop(node(a), { kind: 'node', node: node(b) })
  assert.deepEqual(order(parent), [b, a])
  await persistBookmarkDrop(node(a), { kind: 'node', node: node(b) })
  assert.deepEqual(order(parent), [a, b])
})

await test('拖入目录和跨目录排序同样等待新书签树发布', async () => {
  const left = await create('1', '左侧')
  const right = await create('1', '右侧')
  const a = await create(left, 'a', 'https://a.example/')
  const b = await create(right, 'b', 'https://b.example/')
  const c = await create(left, 'c', 'https://c.example/')
  await persistBookmarkDrop(node(a), { kind: 'node', node: node(b) })
  assert.deepEqual(order(right), [a, b])
  assert.equal(node(a).parentId, right)
  await persistBookmarkDrop(node(c), { kind: 'into', node: node(right) })
  assert.deepEqual(order(right), [a, b, c])
  assert.deepEqual(order(left), [])
})

await test('无效落点、原目录空白和自己的子目录不会产生写入', async () => {
  const parent = await create('1', '无效落点')
  const child = await create(parent, '子目录')
  const originalMove = bookmarksApi.move
  let writes = 0
  bookmarksApi.move = async () => { writes++ }
  try {
    await persistBookmarkDrop(node(child), undefined)
    await persistBookmarkDrop(undefined, { kind: 'node', node: node(child) })
    await persistBookmarkDrop(node(child), { kind: 'node', node: node(child) })
    await persistBookmarkDrop(node(child), { kind: 'into', node: node(parent) })
    await persistBookmarkDrop(node(parent), { kind: 'into', node: node(child) })
    assert.equal(writes, 0)
  } finally {
    bookmarksApi.move = originalMove
  }
})
