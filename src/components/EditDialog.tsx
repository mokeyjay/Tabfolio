import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CustomIcon } from '../types'
import { useApp } from '../app/AppContext'
import { canDeleteNode, collectFolders } from '../platform/bookmarks'
import { downscaleImage, newImageId, putImage, removeImage } from '../platform/blobs'
import { getDeviceId } from '../platform/env'
import { invalidateLocalImage, useLocalImage } from '../hooks/useLocalImage'
import { saveBookmark } from '../state/bookmarksStore'
import { useDeleteBookmark } from '../hooks/useDeleteBookmark'
import { getMeta, updateMeta } from '../state/metaStore'
import { ensureScheme, isValidUrl } from '../utils/url'
import { splitLeadingEmoji } from '../utils/emoji'
import { BookmarkIcon } from './BookmarkIcon'
import { Field, IconButton } from './ui'
import { FolderPicker } from './FolderPicker'
import { useDismiss } from '../hooks/useDismiss'
import { useModalA11y } from '../hooks/useModalA11y'
import { IconCheck, IconClose, IconLink, IconReset, IconTrash, IconUpload } from './icons'
import { useMessages } from '../i18n'

export function EditDialog() {
  const { editNode, setEditNode, root, meta, showToast, confirm } = useApp()
  const t = useMessages()
  const deleteBookmark = useDeleteBookmark()
  const node = editNode!
  const isFolder = !node.url
  const existing = meta[node.key] ?? {}
  const oldLocalIconId = existing.icon?.kind === 'local' ? existing.icon.id : null

  const [title, setTitle] = useState(node.title)
  const [url, setUrl] = useState(node.url ?? '')
  const [parentId, setParentId] = useState(node.parentId ?? '')
  const [icon, setIcon] = useState<CustomIcon | undefined>(existing.icon)
  const [iconUrlDraft, setIconUrlDraft] = useState<string | null>(null)
  const [iconUrlError, setIconUrlError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const iconUrlEditorId = useId()
  const iconUrlButtonRef = useRef<HTMLButtonElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const temporaryImageIds = useRef(new Set<string>())
  const saved = useRef(false)

  // 不能把一个目录移动到它自己或它的子孙下面
  const folders = useMemo(
    () =>
      collectFolders(root).filter(
        (f) => !isFolder || (f.id !== node.id && !f.path.startsWith(`${node.path}/`)),
      ),
    [root, isFolder, node.id, node.path],
  )
  const localIconSrc = useLocalImage(icon?.kind === 'local' ? icon.id : undefined)

  useEffect(() => {
    titleRef.current?.focus()
    titleRef.current?.select()
  }, [])

  const { closing, dismiss: close } = useDismiss(() => {
    if (!saved.current) {
      for (const id of temporaryImageIds.current) {
        void removeImage(id).catch((cause: unknown) => {
          console.error('清理未保存的临时图标失败', cause)
        })
      }
    }
    setEditNode(null)
  }, { escape: !confirm && iconUrlDraft === null })
  useModalA11y(overlayRef, dialogRef)

  const cancelIconUrl = () => {
    // 取消只丢弃地址草稿，不改动已经选定的图标。
    setIconUrlDraft(null)
    setIconUrlError(null)
    iconUrlButtonRef.current?.focus({ preventScroll: true })
  }

  const discardTemporaryIcon = async (current: CustomIcon | undefined) => {
    if (current?.kind !== 'local' || !temporaryImageIds.current.has(current.id)) return
    temporaryImageIds.current.delete(current.id)
    await removeImage(current.id)
  }

  const applyIconUrl = async () => {
    if (iconUrlDraft === null) return
    let parsed: URL
    try {
      parsed = new URL(iconUrlDraft.trim())
    } catch {
      setIconUrlError(t.edit.invalidIconUrl)
      return
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      setIconUrlError(t.edit.iconProtocol)
      return
    }
    try {
      await discardTemporaryIcon(icon)
      setIcon({ kind: 'url', url: parsed.toString() })
      cancelIconUrl()
    } catch (cause) {
      setIconUrlError(t.edit.cleanupFailed(String(cause)))
    }
  }

  const pickFile = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError(t.edit.pickImageFile)
      return
    }
    try {
      const small = await downscaleImage(file, 128)
      const id = newImageId()
      await putImage(id, small)
      temporaryImageIds.current.add(id)
      invalidateLocalImage(id)
      await discardTemporaryIcon(icon)
      setIcon({ kind: 'local', id, mime: small.type, deviceId: getDeviceId() })
      setIconUrlDraft(null)
      setIconUrlError(null)
      setError(null)
    } catch (cause) {
      setError(t.edit.readImageFailed(cause instanceof Error ? cause.message : String(cause)))
    }
  }

  const save = async () => {
    const cleanTitle = title.trim() || node.title
    const finalUrl = isFolder ? undefined : ensureScheme(url)
    if (!isFolder && !isValidUrl(finalUrl ?? '')) {
      setError(t.edit.invalidUrl)
      return
    }
    try {
      const updated = await saveBookmark(node, {
        title: cleanTitle,
        url: finalUrl,
        parentId,
      })
      await updateMeta(updated.key, { icon })
      if (icon?.kind === 'local') temporaryImageIds.current.delete(icon.id)
      saved.current = true

      // Meta 已成功切换后才能删除旧图片；取消编辑绝不会再破坏旧引用。
      if (
        oldLocalIconId &&
        (icon?.kind !== 'local' || icon.id !== oldLocalIconId) &&
        !Object.values(getMeta()).some(
          (remaining) =>
            remaining.icon?.kind === 'local' && remaining.icon.id === oldLocalIconId,
        )
      ) {
        try {
          await removeImage(oldLocalIconId)
        } catch (cause) {
          console.error('清理旧图标失败', cause)
        }
      }
      showToast(t.edit.saved)
      close()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      setError(t.edit.saveFailed(message))
    }
  }

  const previewNode = {
    ...node,
    title: title || node.title,
    url: isFolder ? undefined : ensureScheme(url || 'https://example.com'),
  }
  const customSrc =
    icon?.kind === 'url' ? icon.url : icon?.kind === 'local' ? localIconSrc : null

  return (
    <div ref={overlayRef} className={`bnt-overlay${closing ? ' is-closing' : ''}`} onMouseDown={close}>
      <div
        ref={dialogRef}
        className="bnt-dialog bnt-dialog-sm bnt-glass"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={isFolder ? t.edit.editFolder : t.edit.editBookmark}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || iconUrlDraft === null || confirm) return
          event.preventDefault()
          event.stopPropagation()
          cancelIconUrl()
        }}
      >
        <div className="bnt-dialog-head">
          <div className="bnt-dialog-title">{isFolder ? t.edit.editFolder : t.edit.editBookmark}</div>
          <span className="bnt-spacer" />
          <button type="button" className="bnt-iconbtn" aria-label={t.common.close} onClick={close}>
            <IconClose size={15} />
          </button>
        </div>

        <div className="bnt-icon-editor">
          {customSrc ? (
            <span className="bnt-icon is-image" style={{ width: 40, height: 40 }}>
              <img src={customSrc} alt="" />
            </span>
          ) : (
            <BookmarkIcon node={previewNode} size={40} />
          )}
          <div className="bnt-field">
            <span className="bnt-field-label">{t.edit.icon}</span>
            <div className="bnt-row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="bnt-inline-action"
                onClick={() => fileRef.current?.click()}
              >
                <IconUpload size={12} />
                {t.edit.uploadImage}
              </button>
              <button
                ref={iconUrlButtonRef}
                type="button"
                className="bnt-inline-action"
                aria-expanded={iconUrlDraft !== null}
                aria-controls={iconUrlDraft !== null ? iconUrlEditorId : undefined}
                onClick={() => {
                  if (iconUrlDraft !== null) cancelIconUrl()
                  else {
                    setIconUrlError(null)
                    setIconUrlDraft(icon?.kind === 'url' ? icon.url : 'https://')
                  }
                }}
              >
                <IconLink size={12} />
                {t.edit.imageUrl}
              </button>
              {icon && (
                <button
                  type="button"
                  className="bnt-inline-action"
                  onClick={() => {
                    void discardTemporaryIcon(icon).then(() => {
                      setIcon(undefined)
                      setIconUrlDraft(null)
                      setIconUrlError(null)
                    }).catch((cause: unknown) => {
                      setError(t.edit.cleanupFailed(String(cause)))
                    })
                  }}
                >
                  <IconReset size={12} />
                  {t.edit.restoreDefaultIcon}
                </button>
              )}
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => void pickFile(e.target.files?.[0])}
          />
        </div>

        {iconUrlDraft !== null && (
          <div id={iconUrlEditorId} className="bnt-group">
            <div className="bnt-input-group">
              <input
                autoFocus
                aria-label={t.edit.imageUrl}
                value={iconUrlDraft}
                placeholder={t.edit.iconUrlPlaceholder}
                onChange={(event) => {
                  setIconUrlDraft(event.target.value)
                  setIconUrlError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  void applyIconUrl()
                }}
              />
              <IconButton
                icon={<IconCheck size={17} aria-hidden />}
                title={t.edit.useIcon}
                className="bnt-input-confirm"
                onClick={() => void applyIconUrl()}
              />
              <IconButton
                icon={<IconClose size={17} aria-hidden />}
                title={t.edit.cancelImageUrl}
                onClick={cancelIconUrl}
              />
            </div>
            {iconUrlError && <div className="bnt-error" role="alert">{iconUrlError}</div>}
          </div>
        )}
        {icon?.kind === 'local' && (
          <div className="bnt-hint">
            {t.edit.localIconHint}
          </div>
        )}

        <Field label={t.edit.name}>
          <input
            ref={titleRef}
            className="bnt-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void save()}
          />
        </Field>
        {isFolder && splitLeadingEmoji(title).emoji && (
          <div className="bnt-hint">{t.edit.emojiHint}</div>
        )}

        {!isFolder && (
          <div className="bnt-field">
            <span className="bnt-field-label">{t.edit.url}</span>
            <div className="bnt-input-group">
              <input
                value={url}
                placeholder="https://"
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void save()}
              />
            </div>
          </div>
        )}

        <FolderPicker
          label={t.edit.parentFolder}
          value={parentId}
          onChange={setParentId}
          folders={folders}
        />

        {error && <div className="bnt-error">{error}</div>}

        <div className="bnt-divider" />
        <div className="bnt-dialog-foot">
          {canDeleteNode(node) && (
            <button type="button" className="bnt-btn-danger" onClick={() => deleteBookmark(node, close)}>
              <IconTrash size={16} aria-hidden />
              {t.common.delete}
            </button>
          )}
          <span className="bnt-spacer" />
          <button type="button" className="bnt-btn-ghost" onClick={close}>
            <IconClose size={16} aria-hidden />
            {t.edit.cancel}
          </button>
          <button
            type="button"
            className="bnt-btn bnt-btn-primary bnt-btn-lg"
            onClick={() => void save()}
          >
            <IconCheck size={16} aria-hidden />
            {t.edit.save}
          </button>
        </div>
      </div>
    </div>
  )
}
