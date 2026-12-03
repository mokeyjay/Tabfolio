import { useRef, type ComponentProps } from 'react'
import { SortableContext } from '@dnd-kit/sortable'

/** 只有节点或顺序确实变化时，才向排序库提交新的 ID 数组。 */
export function BookmarkSortableContext({ items, ...props }: ComponentProps<typeof SortableContext>) {
  const ids = items.map((item) => typeof item === 'object' ? item.id : item)
  const stable = useRef(ids)
  // 目录区块本身也订阅拖拽状态，会在每次移动指针时重新渲染子网格。
  // 即使 ID 内容相同，新数组仍会让 useSortable 误判列表已变化，把尚未让位的卡片过渡清零。
  if (stable.current.length !== ids.length || stable.current.some((id, index) => id !== ids[index])) {
    stable.current = ids
  }
  return <SortableContext {...props} items={stable.current} />
}
