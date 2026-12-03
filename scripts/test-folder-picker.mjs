import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
after(() => server.close())
const { buildFolderTree, folderAncestors, visibleFolderRows } = await server.ssrLoadModule('/src/utils/folderTree.ts')
const folder = (id, title, parentId, displayPath) => ({ id, title, parentId, displayPath })
const folders = [
  folder('1', '书签栏', '0', '/书签栏'),
  folder('11', '工作', '1', '/书签栏/工作'),
  folder('20', '设计/规范', '11', '/书签栏/工作/设计/规范'),
  folder('21', '开发', '11', '/书签栏/工作/开发'),
  folder('12', '学习', '1', '/书签栏/学习'),
  folder('2', '其他书签', '0', '/其他书签'),
]

await test('层级按父 ID 还原，名称中的斜杠不产生额外目录', () => {
  const tree = buildFolderTree(folders)
  assert.deepEqual(tree.map((node) => node.folder.id), ['1', '2'])
  assert.deepEqual(tree[0].children[0].children.map((node) => node.folder.id), ['20', '21'])
  assert.deepEqual(folderAncestors(folders, '20'), ['1', '11', '20'])
  const rows = visibleFolderRows(tree, new Set(['1', '11']))
  assert.deepEqual(rows.map((row) => [row.folder.id, row.level]), [['1', 0], ['11', 1], ['20', 2], ['21', 2], ['12', 1], ['2', 0]])
  assert.deepEqual(rows[2].position, 1)
  assert.deepEqual(rows[2].size, 2)
})

await test('收起分支后隐藏子孙，搜索会自动展示匹配项和祖先', () => {
  const tree = buildFolderTree(folders)
  assert.deepEqual(visibleFolderRows(tree, new Set()).map((row) => row.folder.id), ['1', '2'])
  const result = visibleFolderRows(tree, new Set(), '  开发  ')
  assert.deepEqual(result.map((row) => row.folder.id), ['1', '11', '21'])
  assert.deepEqual(result.map((row) => row.matched), [false, false, true])
  assert.equal(result[0].expanded, true)
  assert.deepEqual(visibleFolderRows(tree, new Set(), '不存在'), [])
})

await test('支持完整路径搜索，并保留同名目录各自的身份', () => {
  const duplicate = folder('22', '开发', '2', '/其他书签/开发')
  const tree = buildFolderTree([...folders, duplicate])
  assert.deepEqual(visibleFolderRows(tree, new Set(), '开发').filter((row) => row.matched).map((row) => row.folder.id), ['21', '22'])
  assert.deepEqual(visibleFolderRows(tree, new Set(), '其他书签/开发').map((row) => row.folder.id), ['2', '22'])
})

await test('已排除的目录不会通过原始 children 泄漏到树中', () => {
  const inputs = folders.filter((node) => node.id !== '20')
  inputs[1] = { ...inputs[1], children: [folders[2]] }
  const rows = visibleFolderRows(buildFolderTree(inputs), new Set(['1', '11']), '设计')
  assert.deepEqual(rows, [])
})

await test('数千个目录仍可按名称或路径找到目标，仅保留相关层级', () => {
  const many = [folders[0], ...Array.from({ length: 3000 }, (_, index) => folder(`many-${index}`, `目录 ${index}`, '1', `/书签栏/目录 ${index}`))]
  const result = visibleFolderRows(buildFolderTree(many), new Set(), '目录 2999')
  assert.deepEqual(result.map((row) => row.folder.id), ['1', 'many-2999'])
  assert.equal(result[1].level, 1)
})
