import { useId, useRef } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { BookmarkNode } from '../types'
import { useApp } from '../app/AppContext'
import { intoId, useDrag } from '../app/DragProvider'
import { BookmarkCardSurface } from './BookmarkCardSurface'

/** 目录卡片中段的落点 —— 拖到这里是「放进这个目录」，拖到两侧则是排序 */
function FolderDropZone({ node }: { node: BookmarkNode }) {
  const instance = useId()
  const { setNodeRef, isOver } = useDroppable({
    id: intoId(node, instance),
    data: { kind: 'into', node },
  })
  return (
    <span ref={setNodeRef} className={`bnt-card-into${isOver ? ' is-over' : ''}`} aria-hidden />
  )
}

/**
 * 一张书签卡片。目录也用同一张卡片渲染：「默认」展示方案下，目录就是列表里的普通一项，
 * 除了图标不同没有任何区别，没必要为它另做一套组件。
 */
export function BookmarkCard({ node }: { node: BookmarkNode }) {
  const { open, selectFolder, openMenu } = useApp()
  const { justDragged, activeNode } = useDrag()
  const skipEntryAnimation = useRef(false)
  // DOM 重排可能重新播放入场动画。参与过拖拽后持续停用它，避免松手时闪隐再淡入。
  if (activeNode) skipEntryAnimation.current = true
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } =
    useSortable({ id: node.id, data: { kind: 'node', node } })

  const isFolder = !node.url

  // 插入位置提示：同目录内往后拖时落在目标右侧，其余情况落在左侧
  const insertAfter =
    !!activeNode &&
    activeNode.parentId === node.parentId &&
    activeNode.index < node.index
  const dropClass =
    isOver && activeNode && activeNode.id !== node.id
      ? insertAfter
        ? ' is-drop-after'
        : ' is-drop-before'
      : ''

  // 重排时即便位移已清空，排序库的零时长过渡仍必须生效。
  // 若此时提前退回 CSS 的 hover 过渡，旧位移会从新的网格位置再滑一次。
  const dragStyle = transform || transition
    ? { transform: CSS.Translate.toString(transform), transition }
    : undefined
  const motionStyle = skipEntryAnimation.current ? { ...dragStyle, animation: 'none' } : dragStyle

  return (
    <BookmarkCardSurface
      node={node}
      ref={setNodeRef}
      style={motionStyle}
      className={`${isDragging ? 'is-dragging' : ''}${dropClass}`}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        // 拖拽结束时浏览器还会补一次 click，这里吞掉
        if (justDragged()) return
        if (isFolder) selectFolder(node.path)
        else open(node, e.metaKey || e.ctrlKey)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        if (isFolder) selectFolder(node.path)
        else open(node)
      }}
      onAuxClick={(e) => {
        // 中键在新标签页打开，和浏览器里的习惯一致
        if (e.button === 1 && !isFolder) {
          e.preventDefault()
          open(node, true)
        }
      }}
      onContextMenu={(e) => openMenu(e, node)}
    >
      {isFolder && <FolderDropZone node={node} />}
    </BookmarkCardSurface>
  )
}
