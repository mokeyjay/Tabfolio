import type { BookmarkNode } from '../types'
import type { DragData } from './DragProvider'
import { moveBookmark } from '../state/bookmarksStore'

/** 目录不能移到自己或子孙之下。 */
function isSelfOrDescendant(target: BookmarkNode, source: BookmarkNode): boolean {
  return target.id === source.id || (!source.url && target.path.startsWith(`${source.path}/`))
}

/** 完成浏览器写入及书签树刷新后，调用方才能撤掉拖拽预览。 */
export async function persistBookmarkDrop(source: BookmarkNode | undefined, target: DragData | undefined): Promise<void> {
  if (!source || !target) return
  if (target.kind === 'into') {
    if (isSelfOrDescendant(target.node, source) || source.parentId === target.node.id) return
    await moveBookmark(source, { parentId: target.node.id })
    return
  }

  const destination = target.node
  if (!destination.parentId || isSelfOrDescendant(destination, source)) return
  // Chrome 接收的是移出前的下标，同目录向后移需要把目标下标加一。
  const index = source.parentId === destination.parentId && destination.index > source.index
    ? destination.index + 1 : destination.index
  await moveBookmark(source, { parentId: destination.parentId, index })
}
