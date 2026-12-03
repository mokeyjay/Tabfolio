import { useRef, useState } from 'react'
import type { BookmarkNode } from '../types'
import { useApp } from '../app/AppContext'
import { collectFolders, findById } from '../platform/bookmarks'
import { createBookmark, getRoot } from '../state/bookmarksStore'
import { ensureScheme, isValidUrl } from '../utils/url'
import { useDismiss } from '../hooks/useDismiss'
import { useModalA11y } from '../hooks/useModalA11y'
import { useMessages } from '../i18n'
import { Field } from './ui'
import { FolderPicker } from './FolderPicker'
import { IconAdd, IconClose, IconFolderAdd } from './icons'

/** 书签和文件夹共用创建表单，保证目录选择、保存反馈和关闭行为一致。 */
export function CreateBookmarkDialog({
  parent,
  onClose,
  kind = 'bookmark',
}: {
  parent: BookmarkNode | null
  onClose(): void
  kind?: 'bookmark' | 'folder'
}) {
  const { root, setExpandedOpen, selectFolder, showToast } = useApp()
  const t = useMessages()
  const isFolder = kind === 'folder'
  const heading = isFolder ? t.folder.create : t.bookmark.create
  const folders = collectFolders(root)
  const [parentId, setParentId] = useState(
    folders.find((folder) => folder.id === parent?.id)?.id ?? folders[0]?.id ?? '',
  )
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saving = useRef(false)
  const overlayRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLFormElement>(null)
  const { closing, dismiss } = useDismiss(onClose, { escape: !busy })
  useModalA11y(overlayRef, dialogRef)
  const canCreate = !!title.trim() && !!parentId && (isFolder || !!url.trim())

  const create = async () => {
    if (saving.current || closing || !canCreate) return
    const finalUrl = isFolder ? undefined : ensureScheme(url)
    if (!isFolder && !isValidUrl(finalUrl ?? '')) {
      setError(t.edit.invalidUrl)
      return
    }
    // 同步锁住提交，避免连续按回车时在 React 更新按钮状态前创建多份书签。
    saving.current = true
    setBusy(true)
    setError(null)
    try {
      await createBookmark({ parentId, title: title.trim(), url: finalUrl })
      const destination = findById(getRoot(), parentId)
      if (destination) {
        setExpandedOpen(destination.path, true)
        if (!isFolder) selectFolder(destination.path)
      }
      showToast(isFolder ? t.folder.created : t.bookmark.created)
      dismiss()
    } catch (cause) {
      setError(t.common.failed(cause instanceof Error ? cause.message : String(cause)))
      saving.current = false
      setBusy(false)
    }
  }

  return (
    <div
      ref={overlayRef}
      className={`bnt-overlay${closing ? ' is-closing' : ''}`}
      onMouseDown={busy ? undefined : dismiss}
    >
      <form
        ref={dialogRef}
        className="bnt-dialog bnt-dialog-sm bnt-glass"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={heading}
        style={{ maxWidth: 'calc(100vw - 32px)' }}
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={(event) => { event.preventDefault(); void create() }}
      >
        <div className="bnt-dialog-head">
          <div className="bnt-dialog-title">{heading}</div>
          <span className="bnt-spacer" />
          <button type="button" className="bnt-iconbtn" disabled={busy} aria-label={t.common.close} onClick={dismiss}>
            <IconClose size={15} />
          </button>
        </div>
        <Field label={t.edit.name}>
          <input
            className="bnt-input"
            value={title}
            placeholder={isFolder ? t.folder.namePlaceholder : t.bookmark.namePlaceholder}
            autoFocus
            required
            disabled={busy}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        {!isFolder && (
          <Field label={t.edit.url}>
            <input
              className="bnt-input"
              value={url}
              inputMode="url"
              placeholder={t.bookmark.urlPlaceholder}
              required
              disabled={busy}
              onChange={(event) => { setUrl(event.target.value); setError(null) }}
            />
          </Field>
        )}
        <FolderPicker
          label={t.edit.parentFolder}
          value={parentId}
          disabled={busy}
          onChange={setParentId}
          folders={folders}
        />
        {isFolder && <div className="bnt-hint">{t.edit.emojiHint}</div>}
        {error && <div className="bnt-error" role="alert">{error}</div>}
        <div className="bnt-dialog-foot">
          <span className="bnt-spacer" />
          <button type="button" className="bnt-btn-ghost" disabled={busy} onClick={dismiss}>
            <IconClose size={16} aria-hidden />
            {t.common.cancel}
          </button>
          <button type="submit" className="bnt-btn bnt-btn-primary bnt-btn-lg" disabled={busy || closing || !canCreate}>
            {isFolder ? <IconFolderAdd size={16} aria-hidden /> : <IconAdd size={16} aria-hidden />}
            {busy ? t.common.working : t.folder.createConfirm}
          </button>
        </div>
      </form>
    </div>
  )
}
