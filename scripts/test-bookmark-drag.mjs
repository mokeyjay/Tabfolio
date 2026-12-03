import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
after(() => server.close())
const { bookmarkCollision } = await server.ssrLoadModule('/src/app/bookmarkCollision.ts')

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height })
const node = (id, parentId = 'parent') => ({ id, parentId })
const sortable = (id, containerId = 'grid', parentId) => ({
  id, data: { current: { kind: 'node', node: node(id, parentId), sortable: { containerId } } },
})
const into = (id, folderId) => ({ id, data: { current: { kind: 'into', node: node(folderId) } } })

function fixture() {
  const containers = [sortable('a'), sortable('b'), sortable('c'), into('parent-zone', 'parent')]
  const rects = new Map([
    ['a', rect(10, 10, 100, 60)], ['b', rect(120, 10, 100, 60)], ['c', rect(230, 10, 100, 60)],
    ['parent-zone', rect(0, 0, 400, 300)],
  ])
  return {
    active: containers[0], droppableContainers: containers, droppableRects: rects,
    // 故意偏离指针，模拟抓住卡片边缘拖动。
    collisionRect: rect(-100, -100, 100, 60),
  }
}
const target = (args, x, y) => bookmarkCollision({ ...args, pointerCoordinates: { x, y } })[0]?.id

await test('水平拖动穿过全部间隙时，落点只向前变化，不切回外围目录', () => {
  const args = fixture()
  const sequence = []
  for (let x = 60; x <= 280; x++) {
    const id = target(args, x, 40)
    if (sequence.at(-1) !== id) sequence.push(id)
  }
  assert.deepEqual(sequence, ['a', 'b', 'c'])
  const reverse = []
  for (let x = 280; x >= 60; x--) {
    const id = target(args, x, 40)
    if (reverse.at(-1) !== id) reverse.push(id)
  }
  assert.deepEqual(reverse, ['c', 'b', 'a'])
})

await test('跨行间隙继续排序，离开网格后的目录空白仍可作为落点', () => {
  const args = fixture()
  args.droppableRects.set('c', rect(10, 80, 100, 60))
  assert.equal(target(args, 60, 74), 'a')
  assert.equal(target(args, 60, 76), 'c')
  assert.equal(target(args, 60, 160), 'parent-zone')
  assert.equal(target(args, 300, 40), 'parent-zone')
})

await test('间隙按指针选择邻居，不受拖动时抓取位置影响', () => {
  const args = fixture()
  assert.equal(target(args, 116, 40), 'b')
  args.collisionRect = rect(400, 400, 100, 60)
  assert.equal(target(args, 116, 40), 'b')
})

await test('文件夹中央仍然放入目录，两侧仍然排序', () => {
  const args = fixture()
  args.droppableContainers.push(into('folder-center', 'b'))
  args.droppableRects.set('folder-center', rect(145, 10, 50, 60))
  assert.equal(target(args, 170, 40), 'folder-center')
  assert.equal(target(args, 130, 40), 'b')
  assert.equal(target(args, 210, 40), 'b')
})

await test('拖入其他目录的空白时保留目标，不吸附回原网格', () => {
  const args = fixture()
  args.droppableContainers.push(into('other-zone', 'other'))
  args.droppableRects.set('other-zone', rect(0, 150, 400, 100))
  assert.equal(target(args, 150, 200), 'other-zone')
})

await test('没有外围目录的网格间隙也能排序，并忽略未测量的节点', () => {
  const args = fixture()
  args.droppableContainers = args.droppableContainers.filter(({ id }) => id !== 'parent-zone')
  args.droppableContainers.push(sortable('unmeasured'))
  assert.equal(target(args, 116, 40), 'b')
})

await test('其他排序组不干扰当前组，精确命中时仍可跨组移动', () => {
  const args = fixture()
  args.droppableContainers.push(sortable('other', 'other-grid', 'other-parent'))
  args.droppableRects.set('other', rect(0, 80, 400, 60))
  assert.equal(target(args, 116, 40), 'b')
  assert.equal(target(args, 100, 100), 'other')
})
