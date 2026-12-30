import {
  createContext,
  useCallback,
  useContext,
  useId,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  defaultDropAnimationSideEffects,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core'
import type { BookmarkNode } from '../types'
import { BookmarkCardSurface } from '../components/BookmarkCardSurface'
import { useApp } from './AppContext'
import { useMessages } from '../i18n'
import { bookmarkCollision } from './bookmarkCollision'
import { persistBookmarkDrop } from './bookmarkDrop'

/** 拖拽数据的两种形态：可排序的节点，和「放进这个目录」的落点 */
export type DragData =
  | { kind: 'node'; node: BookmarkNode }
  | { kind: 'into'; node: BookmarkNode }

/** 「放进目录」落点的 droppable id —— 和节点自身的 id 区分开 */
export function intoId(node: BookmarkNode, instance: string): string {
  return `into:${node.id}:${instance}`
}

interface DragValue {
  activeNode: BookmarkNode | null
  /** 刚刚结束一次拖拽 —— 卡片用它来吞掉拖拽后误触的 click */
  justDragged(): boolean
}

const Ctx = createContext<DragValue>({ activeNode: null, justDragged: () => false })

export function useDrag(): DragValue {
  return useContext(Ctx)
}

/**
 * 「把东西放进这个目录」的落点。
 *
 * 用在三个地方：目录树的行、目录区块的内容区、内容区最外层(= 当前目录)。
 * 后两个面积很大，靠碰撞检测按面积排序来保证它们的优先级最低。
 */
export function IntoZone({
  node,
  className,
  activeClassName = 'is-drop-into',
  children,
}: {
  node: BookmarkNode
  className: string
  activeClassName?: string
  children?: ReactNode
}) {
  const instance = useId()
  const { setNodeRef, isOver } = useDroppable({
    id: intoId(node, instance),
    data: { kind: 'into', node },
  })
  return (
    <div ref={setNodeRef} className={`${className}${isOver ? ` ${activeClassName}` : ''}`}>
      {children}
    </div>
  )
}

/**
 * 泊入动画：位移由 dnd-kit 负责，浮层自身的倾斜、投影、底色则靠 is-dropping 这个类
 * 用 CSS 过渡回到静止样式。时长和缓动要与 base.css 里 --bnt-drop-motion 保持一致。
 */
const DROP_ANIMATION: DropAnimation = {
  duration: 250,
  easing: 'ease',
  sideEffects: defaultDropAnimationSideEffects({
    styles: { active: { opacity: '0' } },
    className: { dragOverlay: 'is-dropping' },
  }),
}

function CardPreview({ node }: { node: BookmarkNode }) {
  return <BookmarkCardSurface node={node} className="is-overlay" />
}

export function DragProvider({
  Preview = CardPreview,
  children,
}: {
  /** 当前主题的拖拽外观，不传时使用通用书签卡片 */
  Preview?: ComponentType<{ node: BookmarkNode }>
  children: ReactNode
}) {
  const t = useMessages()
  const { showToast } = useApp()
  const [activeNode, setActiveNode] = useState<BookmarkNode | null>(null)
  const draggedAt = useRef(0)
  const committing = useRef(false)

  // 6px 的位移才算开始拖拽，这样单击打开书签不受影响
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )

  const onDragStart = (e: DragStartEvent) => {
    const data = e.active.data.current as DragData | undefined
    if (data?.kind === 'node') setActiveNode(data.node)
  }

  const finish = () => {
    setActiveNode(null)
    draggedAt.current = Date.now()
  }

  const cancelDrop = async (event: DragEndEvent): Promise<boolean> => {
    committing.current = true
    try {
      // onDragEnd 的返回值不会被排序库等待。cancelDrop 的异步结果会被等待，
      // 因而书签树刷新前仍保留浮层与让位状态，避免先回到旧位置、再跳到新位置。
      await persistBookmarkDrop(
        (event.active.data.current as DragData | undefined)?.node,
        event.over?.data.current as DragData | undefined,
      )
      return false
    } catch (cause) {
      showToast(t.drag.moveFailed(cause instanceof Error ? cause.message : String(cause)))
      return true
    } finally {
      committing.current = false
    }
  }

  const justDragged = useCallback(() => committing.current || Date.now() - draggedAt.current < 250, [])

  return (
    <Ctx.Provider value={{ activeNode, justDragged }}>
      <DndContext
        sensors={sensors}
        collisionDetection={bookmarkCollision}
        cancelDrop={cancelDrop}
        onDragStart={onDragStart}
        onDragEnd={finish}
        onDragCancel={finish}
      >
        {children}
        {/* 保存和树刷新已由 cancelDrop 等待完成，这里直接泊入最终位置。 */}
        <DragOverlay className="bnt-drag-overlay" dropAnimation={DROP_ANIMATION}>
          {activeNode && (
            // dnd-kit 按第一个子元素的外接矩形算落点。外观套在这一层里面，
            // 主题就能随意倾斜或放大它，而不会让落点跟着偏。
            <div aria-hidden>
              <Preview node={activeNode} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </Ctx.Provider>
  )
}
