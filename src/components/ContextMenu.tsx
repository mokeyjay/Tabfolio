import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../app/AppContext'
import { canDeleteNode, canEditNode, collectBookmarks } from '../platform/bookmarks'
import { openAll } from '../platform/tabs'
import { updateSettings } from '../state/settingsStore'
import { useDeleteBookmark } from '../hooks/useDeleteBookmark'
import { splitLeadingEmoji } from '../utils/emoji'
import { useDismiss } from '../hooks/useDismiss'
import { IconAdd, IconCopy, IconEdit, IconExternal, IconFolderAdd, IconLink, IconPinOutline, IconTrash, IconUnpin } from './icons'
import { useMessages } from '../i18n'

export function ContextMenu() {
  const { menu, closeMenu, settings, open, setEditNode, setNewBookmarkParent, setNewFolderParent, askConfirm, showToast } = useApp()
  const t = useMessages()
  const deleteBookmark = useDeleteBookmark()
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: menu!.x, y: menu!.y })
  const { closing, dismiss } = useDismiss(closeMenu, { resetKey: menu })

  // 贴着视口边缘弹出时把菜单收回来
  useLayoutEffect(() => {
    if (!menu || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    setPos({
      x: Math.min(menu.x, window.innerWidth - rect.width - 8),
      y: Math.min(menu.y, window.innerHeight - rect.height - 8),
    })
  }, [menu])

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      // 右键要等 contextmenu 再处理，书签上的 openMenu 会接管并阻止事件冒泡。
      if (event.button !== 2) dismiss()
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('contextmenu', dismiss)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('contextmenu', dismiss)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [menu, dismiss])

  const node = menu!.node!
  const isFolder = !node.url
  const label = splitLeadingEmoji(node.title).label
  const isPinnedFolder = isFolder && settings.selection.pinnedFolderPath === node.path

  // 动作立刻执行，菜单自己淡出
  const run = (fn: () => void) => () => {
    dismiss()
    fn()
  }

  const copy = async (text: string, success: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast(success)
    } catch {
      showToast(t.menu.copyFailed)
    }
  }

  const openAllIn = () => {
    const urls = collectBookmarks(node)
      .map((b) => b.url!)
      .filter(Boolean)
    if (!urls.length) {
      showToast(t.menu.emptyFolder)
      return
    }

    const threshold = Math.max(0, Math.floor(settings.tabOpening.confirmThreshold))
    if (urls.length <= threshold) {
      openAll(urls)
      return
    }

    askConfirm({
      title: t.menu.openAllTitle,
      message: t.menu.openAllMessage(label, urls.length, threshold),
      confirmLabel: t.menu.openAllConfirm(urls.length),
      confirmIcon: IconExternal,
      danger: true,
      onConfirm: () => openAll(urls),
    })
  }

  return (
    <div
      ref={ref}
      className={`bnt-menu bnt-glass${closing ? ' is-closing' : ''}`}
      style={{ left: pos.x, top: pos.y }}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {!isFolder && (
        <>
          <button type="button" className="bnt-menu-item" onClick={run(() => open(node))}>
            <IconExternal size={16} />
            {t.menu.open}
          </button>
          <button
            type="button"
            className="bnt-menu-item"
            onClick={run(() => open(node, true))}
          >
            <IconExternal size={16} />
            {t.menu.openInNewTab}
            <span className="bnt-menu-shortcut">{t.menu.newTabShortcut}</span>
          </button>
          <div className="bnt-menu-sep" />
          <button
            type="button"
            className="bnt-menu-item"
            onClick={run(() => { void copy(node.title, t.menu.titleCopied) })}
          >
            <IconCopy size={16} />
            {t.menu.copyTitle}
          </button>
          <button
            type="button"
            className="bnt-menu-item"
            onClick={run(() => { void copy(node.url!, t.menu.linkCopied) })}
          >
            <IconLink size={16} />
            {t.menu.copyLink}
          </button>
          <div className="bnt-menu-sep" />
        </>
      )}

      {isFolder && (
        <>
          <button type="button" className="bnt-menu-item" onClick={run(openAllIn)}>
            <IconExternal size={16} />
            {t.menu.openAll}
            <span className="bnt-menu-shortcut">{node.count}</span>
          </button>
          <button
            type="button"
            className="bnt-menu-item"
            onClick={run(() =>
              updateSettings((p) => ({
                ...p,
                selection: {
                  ...p.selection,
                  pinnedFolderPath: isPinnedFolder ? null : node.path,
                },
              })),
            )}
          >
            {isPinnedFolder ? <IconUnpin size={16} /> : <IconPinOutline size={16} />}
            {isPinnedFolder ? t.menu.unpin : t.menu.pin}
            <span className="bnt-menu-shortcut">{t.menu.pinHint}</span>
          </button>
          <div className="bnt-menu-sep" />
          <button type="button" className="bnt-menu-item" onClick={run(() => setNewBookmarkParent(node))}>
            <IconAdd size={16} />
            {t.bookmark.create}
          </button>
          <button type="button" className="bnt-menu-item" onClick={run(() => setNewFolderParent(node))}>
            <IconFolderAdd size={16} />
            {t.folder.create}
          </button>
          {canEditNode(node) && <div className="bnt-menu-sep" />}
        </>
      )}

      {canEditNode(node) && (
        <button type="button" className="bnt-menu-item" onClick={run(() => setEditNode(node))}>
          <IconEdit size={16} />
          {t.menu.edit}
        </button>
      )}
      {canDeleteNode(node) && (
        <>
          <div className="bnt-menu-sep" />
          <button
            type="button"
            className="bnt-menu-item is-danger"
            onClick={run(() => deleteBookmark(node))}
          >
            <IconTrash size={16} />
            {t.menu.delete}
          </button>
        </>
      )}
    </div>
  )
}
