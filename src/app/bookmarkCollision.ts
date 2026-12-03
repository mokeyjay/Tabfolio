import { closestCenter, pointerWithin, type CollisionDetection } from '@dnd-kit/core'
import type { DragData } from './DragProvider'

/** 优先命中最内层的卡片或目录，网格间隙则沿用当前网格的排序落点。 */
export const bookmarkCollision: CollisionDetection = (args) => {
  const area = (id: string | number) => {
    const rect = args.droppableRects.get(id)
    return rect ? rect.width * rect.height : Number.POSITIVE_INFINITY
  }
  const hits = pointerWithin(args).sort((a, b) => area(a.id) - area(b.id))
  const target = hits[0]?.data?.droppableContainer.data.current as DragData | undefined
  const source = args.active.data.current as (DragData & {
    sortable?: { containerId: string }
  }) | undefined
  const containerId = source?.sortable?.containerId
  const pointer = args.pointerCoordinates

  // 指针穿过卡片之间的空隙时，不能切到外围 IntoZone，否则 overIndex 会变为 -1，
  // 相邻卡片先复位、进入下一张时又让位。只填补当前网格范围内的空隙，外围空白仍可放入目录。
  if (
    pointer && containerId && source &&
    (!target || (target.kind === 'into' && target.node.id === source.node.parentId))
  ) {
    const siblings = args.droppableContainers.filter((container) =>
      container.data.current?.sortable?.containerId === containerId,
    )
    const rects = siblings.flatMap(({ id }) => {
      const rect = args.droppableRects.get(id)
      return rect ? [rect] : []
    })
    if (
      rects.length &&
      pointer.x >= Math.min(...rects.map((rect) => rect.left)) &&
      pointer.x <= Math.max(...rects.map((rect) => rect.right)) &&
      pointer.y >= Math.min(...rects.map((rect) => rect.top)) &&
      pointer.y <= Math.max(...rects.map((rect) => rect.bottom))
    ) {
      // 与 pointerWithin 使用同一指针坐标，避免抓住卡片边缘时两套判定互相跳转。
      return closestCenter({
        ...args,
        droppableContainers: siblings,
        collisionRect: {
          left: pointer.x, right: pointer.x, top: pointer.y, bottom: pointer.y,
          width: 0, height: 0,
        },
      })
    }
  }

  return hits.length ? hits : closestCenter(args)
}
