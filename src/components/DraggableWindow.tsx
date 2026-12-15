import { useRef, type ReactNode, type RefObject } from 'react'
import { useDraggableWindow } from '../hooks/useDraggableWindow'
import { useMessages } from '../i18n'
import { IconClose } from './icons'

interface DraggableWindowProps {
  id?: string
  className?: string
  dialogClassName?: string
  dialogRef?: RefObject<HTMLDivElement | null>
  title: string
  moveLabel?: string
  closing?: boolean
  modal?: boolean
  closeDisabled?: boolean
  onClose(): void
  children: ReactNode
}

/** 统一的可拖动窗口外壳：顶栏整条区域可拖动（关闭按钮除外），打开居中并限制在视口内。 */
export function DraggableWindow({
  id,
  className,
  dialogClassName,
  dialogRef,
  title,
  moveLabel,
  closing = false,
  modal = false,
  closeDisabled = false,
  onClose,
  children,
}: DraggableWindowProps) {
  const t = useMessages()
  const windowRef = useRef<HTMLDivElement>(null)
  const { position, dragging, handleProps } = useDraggableWindow(windowRef)

  const windowClass = [
    'bnt-window',
    className,
    closing && 'is-closing',
    dragging && 'is-dragging',
  ].filter(Boolean).join(' ')

  const dialogClass = [
    'bnt-dialog',
    dialogClassName,
    'bnt-glass',
  ].filter(Boolean).join(' ')

  return (
    <div
      ref={windowRef}
      id={id}
      className={windowClass}
      style={{ left: position.x, top: position.y }}
      onMouseDown={modal ? (event) => event.stopPropagation() : undefined}
    >
      <div
        ref={dialogRef}
        className={dialogClass}
        role="dialog"
        aria-modal={modal || undefined}
        tabIndex={-1}
        aria-label={title}
      >
        <div className="bnt-window-titlebar">
          <button
            type="button"
            className="bnt-window-drag-handle"
            aria-label={moveLabel ?? t.common.moveWindow}
            title={t.common.moveWindowHint}
            {...handleProps}
          >
            <span>{title}</span>
          </button>
          <button
            type="button"
            className="bnt-iconbtn bnt-window-close"
            disabled={closeDisabled}
            aria-label={t.common.close}
            onClick={onClose}
          >
            <IconClose size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
