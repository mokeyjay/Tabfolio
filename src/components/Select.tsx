import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { IconCheck, IconChevronDown } from './icons'

interface SelectOption {
  value: string
  label: string
}

/** 自绘单选下拉框，使用顶层弹出区域避免裁切，同时保留在模态窗口的可访问树中。 */
export function Select({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [position, setPosition] = useState({ left: 0, top: 0, width: 0, maxHeight: 280 })
  const selected = options.findIndex((option) => option.value === value)
  const expanded = open && !disabled && options.length > 0
  const typeahead = useRef({ text: '', time: 0 })

  const show = () => {
    setActive(Math.max(0, selected))
    setOpen(true)
  }
  const choose = (index: number) => {
    const option = options[index]
    if (!option) return
    onChange(option.value)
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    if (!expanded) return
    listRef.current?.showPopover()
    const place = () => {
      const trigger = triggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const below = window.innerHeight - rect.bottom - 12
      const above = rect.top - 12
      const upwards = below < 180 && above > below
      const maxHeight = Math.max(64, Math.min(280, upwards ? above : below))
      const height = Math.min(listRef.current?.scrollHeight ?? maxHeight, maxHeight)
      const width = Math.min(rect.width, window.innerWidth - 24)
      setPosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        top: upwards ? rect.top - height - 6 : rect.bottom + 6,
        width,
        maxHeight,
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [expanded, options.length])

  useEffect(() => {
    if (!expanded) return
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!triggerRef.current?.contains(target) && !listRef.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [expanded])

  useEffect(() => {
    if (expanded) listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [expanded, active, position.maxHeight])

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    if (event.key === 'Escape') {
      if (expanded) {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
      }
      return
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) {
      event.preventDefault()
      if (!expanded) {
        show()
      } else if (event.key === 'Enter' || event.key === ' ') {
        choose(active)
      } else {
        setActive(event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
          : (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
      }
      return
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now()
      typeahead.current = {
        text: (now - typeahead.current.time < 700 ? typeahead.current.text : '') + event.key.toLocaleLowerCase(),
        time: now,
      }
      const match = options.findIndex((option) => {
        const fullPath = option.label.toLocaleLowerCase()
        return fullPath.startsWith(typeahead.current.text) || fullPath.split('/').at(-1)?.startsWith(typeahead.current.text)
      })
      if (match >= 0) {
        event.preventDefault()
        setActive(match)
        setOpen(true)
      }
    }
  }

  return (
    <div className="bnt-field">
      <span id={`${id}-label`} className="bnt-field-label">{label}</span>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        className="bnt-select"
        aria-labelledby={`${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? `${id}-list` : undefined}
        aria-activedescendant={expanded ? `${id}-option-${active}` : undefined}
        disabled={disabled || options.length === 0}
        onClick={() => expanded ? setOpen(false) : show()}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      >
        <span className="bnt-select-value" title={options[selected]?.label}>{options[selected]?.label ?? ''}</span>
        <IconChevronDown size={18} className={`bnt-select-arrow${expanded ? ' is-open' : ''}`} aria-hidden />
      </button>
      {expanded && (
        <div
          ref={listRef}
          popover="manual"
          id={`${id}-list`}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="bnt-select-list bnt-glass"
          style={position}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={option.value === value}
              data-active={active === index}
              className="bnt-select-option"
              title={option.label}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(index)}
            >
              <span className="bnt-select-check" aria-hidden>{option.value === value && <IconCheck size={16} />}</span>
              <span className="bnt-select-value">{option.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
