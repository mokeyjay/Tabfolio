import { useRef, useState } from 'react'
import { useApp, type ConfirmSpec } from '../app/AppContext'
import { useDismiss } from '../hooks/useDismiss'
import { useModalA11y } from '../hooks/useModalA11y'
import { useMessages } from '../i18n'
import { IconCheck, IconClose } from './icons'

export function ConfirmDialog() {
  const { confirm: spec, closeConfirm } = useApp()
  return <ConfirmModal confirm={spec!} onClose={closeConfirm} />
}

function ConfirmModal({ confirm, onClose, level = 0 }: {
  confirm: ConfirmSpec
  onClose: () => void
  level?: number
}) {
  const t = useMessages()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [secondaryOpen, setSecondaryOpen] = useState(false)
  const { closing, dismiss } = useDismiss(onClose, { escape: !busy && !secondaryOpen })
  const overlayRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const alternativeRef = useRef<HTMLButtonElement>(null)
  const alternative = confirm.alternative
  const ConfirmIcon = confirm.confirmIcon ?? IconCheck
  const AlternativeIcon = alternative?.icon ?? IconCheck
  useModalA11y(overlayRef, dialogRef)

  const run = async (action: () => void | Promise<void>) => {
    if (busy || closing) return
    setBusy(true)
    setError(null)
    try {
      await action()
      dismiss()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      setError(t.common.failed(message))
      setBusy(false)
    }
  }

  return (
    <>
      <div
        ref={overlayRef}
        className={`bnt-overlay bnt-overlay-scrim${closing ? ' is-closing' : ''}`}
        style={{ zIndex: 90 + level * 10 }}
        onMouseDown={busy || secondaryOpen ? undefined : dismiss}
      >
        <div
          ref={dialogRef}
          className="bnt-dialog bnt-dialog-sm bnt-glass"
          role="alertdialog"
          aria-modal="true"
          tabIndex={-1}
          aria-label={confirm.title}
          style={{ width: confirm.alternative ? 560 : 400, maxWidth: 'calc(100vw - 32px)' }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="bnt-dialog-title">{confirm.title}</div>
          <div className="bnt-hint" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
            {confirm.message}
          </div>
          {error && <div className="bnt-error">{error}</div>}
          <div className="bnt-dialog-foot" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button type="button" className="bnt-btn-ghost" disabled={busy} onClick={dismiss}>
              <IconClose size={16} aria-hidden />
              {confirm.cancelLabel ?? t.common.cancel}
            </button>
            {alternative && (
              <button
                ref={alternativeRef}
                type="button"
                className={alternative.danger ? 'bnt-btn-danger' : 'bnt-btn-ghost'}
                disabled={busy || closing}
                onClick={() => alternative.confirmation ? setSecondaryOpen(true) : void run(alternative.onConfirm)}
              >
                <span aria-hidden><AlternativeIcon size={16} /></span>
                {alternative.label}
              </button>
            )}
            <button
              type="button"
              className={confirm.danger ? 'bnt-btn-danger' : 'bnt-btn bnt-btn-primary bnt-btn-lg'}
              autoFocus
              disabled={busy || closing}
              onClick={() => void run(confirm.onConfirm)}
            >
              <span aria-hidden><ConfirmIcon size={16} /></span>
              {busy ? t.common.working : confirm.confirmLabel}
            </button>
          </div>
        </div>
      </div>
      {secondaryOpen && alternative?.confirmation && (
        <ConfirmModal
          level={level + 1}
          confirm={{
            ...alternative.confirmation,
            danger: alternative.danger,
            onConfirm: async () => {
              await alternative.onConfirm()
              dismiss()
            },
          }}
          onClose={() => {
            setSecondaryOpen(false)
            // 等下层弹窗解除 inert，再把焦点还给发起二次确认的按钮。
            requestAnimationFrame(() => alternativeRef.current?.focus({ preventScroll: true }))
          }}
        />
      )}
    </>
  )
}
