import { useApp } from '../app/AppContext'
import { canDeleteNode, findById } from '../platform/bookmarks'
import { getRoot, removeBookmark } from '../state/bookmarksStore'
import { useMessages } from '../i18n'
import type { BookmarkNode } from '../types'
import { IconFolderOpen, IconTrash } from '../components/icons'

/** 右键菜单和编辑窗口共用同一套删除选择。 */
export function useDeleteBookmark() {
  const { askConfirm, currentFolder, selectFolder, showToast } = useApp()
  const t = useMessages()

  return (node: BookmarkNode, onDeleted?: () => void) => {
    if (!canDeleteNode(node)) return
    const parent = node.parentId ? findById(getRoot(), node.parentId) : null
    const remove = async (keepContents = false) => {
      await removeBookmark(node, { keepContents })
      if (currentFolder) {
        const root = getRoot()
        const selected = currentFolder.id === root.id ? root : findById(root, currentFolder.id)
        const parent = node.parentId ? findById(getRoot(), node.parentId) : null
        // 同级重名目录的定位路径也可能变化，始终按 id 追踪原选中项。
        if (!selected || selected.path !== currentFolder.path) {
          selectFolder(selected?.path ?? parent?.path ?? '')
        }
      }
      showToast(keepContents ? t.menu.deletedKeepingContents : t.menu.deleted)
      onDeleted?.()
    }

    askConfirm(node.url ? {
      title: t.menu.deleteBookmarkTitle,
      message: t.menu.deleteBookmarkMessage(node.title),
      confirmLabel: t.menu.delete,
      confirmIcon: IconTrash,
      danger: true,
      onConfirm: () => remove(),
    } : {
      title: t.menu.deleteFolderTitle,
      message: t.menu.deleteFolderMessage(parent?.title || t.content.bookmarks),
      confirmLabel: t.menu.keepContents,
      confirmIcon: IconFolderOpen,
      onConfirm: () => remove(true),
      alternative: {
        label: t.menu.deleteWithContents,
        icon: IconTrash,
        danger: true,
        onConfirm: () => remove(),
        confirmation: {
          title: t.menu.deleteFolderContentsTitle,
          message: t.menu.deleteFolderContentsMessage(node.title, node.count),
          confirmLabel: t.menu.deleteWithContents,
          confirmIcon: IconTrash,
        },
      },
    })
  }
}
