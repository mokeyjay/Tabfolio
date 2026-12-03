import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { BookmarkNode } from '../types'
import { useMessages } from '../i18n'
import { splitLeadingEmoji } from '../utils/emoji'
import { buildFolderTree, folderAncestors, visibleFolderRows } from '../utils/folderTree'
import { IconCheck, IconChevronDown, IconChevronRight, IconClose, IconFolderOpen, IconFolderOutline, IconSearch } from './icons'

function FolderSymbol({ folder, open = false }: { folder: BookmarkNode; open?: boolean }) {
  const { emoji } = splitLeadingEmoji(folder.title)
  return <span className="bnt-folder-picker-icon" aria-hidden>{emoji ?? (open ? <IconFolderOpen size={17} /> : <IconFolderOutline size={17} />)}</span>
}

function MatchedName({ name, query }: { name: string; query: string }) {
  const term = query.trim()
  const at = term ? name.toLocaleLowerCase().indexOf(term.toLocaleLowerCase()) : -1
  if (at < 0) return <>{name}</>
  return <>{name.slice(0, at)}<mark>{name.slice(at, at + term.length)}</mark>{name.slice(at + term.length)}</>
}

/** 目录较多时按树浏览或搜索路径，弹出层留在表单内以维持模态焦点管理。 */
export function FolderPicker({ label, value, folders, onChange, disabled = false }: {
  label: string
  value: string
  folders: BookmarkNode[]
  onChange(value: string): void
  disabled?: boolean
}) {
  const t = useMessages()
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const treeRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [activeId, setActiveId] = useState(value)
  const [position, setPosition] = useState({ left: 0, top: 0, width: 360, maxHeight: 420 })
  const tree = useMemo(() => buildFolderTree(folders), [folders])
  const rows = useMemo(() => visibleFolderRows(tree, expanded, query), [tree, expanded, query])
  const selected = folders.find((folder) => folder.id === value)
  const active = rows.find((row) => row.folder.id === activeId) ?? rows.find((row) => row.matched) ?? rows[0]
  const shown = open && !disabled && folders.length > 0
  const searching = !!query.trim()

  const show = () => {
    setExpanded((previous) => new Set([...previous, ...tree.map((node) => node.folder.id), ...folderAncestors(folders, value)]))
    setQuery('')
    setActiveId(value)
    setOpen(true)
  }
  const close = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) trigger.current?.focus({ preventScroll: true })
  }
  const choose = (folderId: string) => {
    onChange(folderId)
    close(true)
  }
  const toggle = (folderId: string) => setExpanded((previous) => {
    const next = new Set(previous)
    if (next.has(folderId)) next.delete(folderId)
    else next.add(folderId)
    return next
  })

  useLayoutEffect(() => {
    if (!shown) return
    popup.current?.showPopover()
    search.current?.focus({ preventScroll: true })
  }, [shown])

  useLayoutEffect(() => {
    if (!shown) return
    const place = () => {
      if (!trigger.current || !popup.current) return
      const rect = trigger.current.getBoundingClientRect()
      const below = window.innerHeight - rect.bottom - 14
      const above = rect.top - 14
      const upwards = above > below
      const maxHeight = Math.max(100, Math.min(420, upwards ? above : below))
      const height = Math.min(popup.current.scrollHeight, maxHeight)
      const width = Math.min(Math.max(360, rect.width), window.innerWidth - 24)
      setPosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        top: upwards ? Math.max(12, rect.top - height - 6) : rect.bottom + 6,
        width, maxHeight,
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [shown, rows.length])

  useEffect(() => {
    if (!shown) return
    const outside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!trigger.current?.contains(target) && !popup.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [shown])

  useEffect(() => {
    if (shown) treeRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [shown, active?.folder.id])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // 中文输入法确认候选词时的 Enter 不应提前选择目录。
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    const fromSearch = event.target === search.current
    if (fromSearch && event.key === 'ArrowDown') {
      event.preventDefault()
      treeRef.current?.focus({ preventScroll: true })
      return
    }
    if (event.key === 'Enter' || (!fromSearch && event.key === ' ')) {
      event.preventDefault()
      event.stopPropagation()
      if (active) choose(active.folder.id)
      return
    }
    if (fromSearch || !active) return
    const index = rows.findIndex((row) => row.folder.id === active.folder.id)
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1
        : Math.max(0, Math.min(rows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))
      setActiveId(rows[next].folder.id)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      if (active.children.length && !active.expanded) toggle(active.folder.id)
      else if (active.children.length) setActiveId(active.children[0].folder.id)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      if (active.expanded && !searching) toggle(active.folder.id)
      else if (active.folder.parentId && rows.some((row) => row.folder.id === active.folder.parentId)) setActiveId(active.folder.parentId)
    } else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault()
      setQuery(event.key)
      setActiveId('')
      search.current?.focus({ preventScroll: true })
    }
  }

  return (
    <div className="bnt-field">
      <span id={`${id}-label`} className="bnt-field-label">{label}</span>
      <button
        ref={trigger} type="button" role="combobox"
        className="bnt-select bnt-folder-picker-trigger"
        aria-labelledby={`${id}-label`} aria-haspopup="tree" aria-expanded={shown}
        aria-controls={shown ? `${id}-tree` : undefined}
        disabled={disabled || !folders.length}
        onClick={() => shown ? close() : show()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); show() }
          if (event.key === 'Escape' && shown) { event.preventDefault(); event.stopPropagation(); close(true) }
        }}
      >
        {selected ? <FolderSymbol folder={selected} open /> : <IconFolderOutline size={18} />}
        <span className="bnt-folder-picker-selection">
          <strong>{selected ? splitLeadingEmoji(selected.title).label : t.folderPicker.choose}</strong>
          <small title={selected?.displayPath}>{selected?.displayPath ?? t.folderPicker.search}</small>
        </span>
        <IconChevronDown size={17} className={`bnt-select-arrow${shown ? ' is-open' : ''}`} aria-hidden />
      </button>
      {shown && (
        <div
          ref={popup} popover="manual" className="bnt-folder-picker-popover bnt-glass"
          style={position} data-dismiss-scope="popover" onKeyDown={onKeyDown}
          onMouseDown={(event) => event.stopPropagation()}
          onBlur={(event) => {
            const next = event.relatedTarget
            if (next instanceof Node && !popup.current?.contains(next) && !trigger.current?.contains(next)) close()
          }}
        >
          <div className="bnt-folder-picker-search">
            <IconSearch size={17} aria-hidden />
            <input
              ref={search} value={query} aria-label={t.folderPicker.search} placeholder={t.folderPicker.search}
              onChange={(event) => { setQuery(event.target.value); setActiveId('') }}
            />
            {query && <button type="button" className="bnt-iconbtn" aria-label={t.folderPicker.clear} onClick={() => { setQuery(''); setActiveId(value); search.current?.focus() }}><IconClose size={14} /></button>}
          </div>
          <div ref={treeRef} id={`${id}-tree`} role="tree" aria-label={label} tabIndex={0}
            aria-activedescendant={active ? `${id}-node-${active.folder.id}` : undefined}
            className="bnt-folder-picker-tree"
          >
            {rows.map((row) => (
              <div
                key={row.folder.id} id={`${id}-node-${row.folder.id}`} role="treeitem"
                aria-label={splitLeadingEmoji(row.folder.title).label}
                aria-selected={row.folder.id === value} aria-level={row.level + 1}
                aria-expanded={row.children.length ? row.expanded : undefined}
                aria-posinset={row.position} aria-setsize={row.size}
                data-active={active?.folder.id === row.folder.id}
                className={`bnt-folder-picker-row${searching && !row.matched ? ' is-context' : ''}`}
                style={{ '--bnt-folder-level': row.level } as CSSProperties}
                title={row.folder.displayPath}
                onMouseDown={(event) => { event.preventDefault(); treeRef.current?.focus({ preventScroll: true }) }}
                onClick={() => choose(row.folder.id)}
              >
                {row.children.length && !searching ? (
                  <button type="button" tabIndex={-1} className="bnt-folder-picker-disclosure"
                    aria-label={row.expanded ? t.folderPicker.collapse(row.folder.title) : t.folderPicker.expand(row.folder.title)}
                    onClick={(event) => { event.stopPropagation(); toggle(row.folder.id) }}
                  ><IconChevronRight size={14} className={row.expanded ? 'is-open' : undefined} /></button>
                ) : <span className="bnt-folder-picker-disclosure" aria-hidden>{row.children.length ? <IconChevronDown size={14} /> : null}</span>}
                <FolderSymbol folder={row.folder} open={row.expanded} />
                <span className="bnt-folder-picker-name"><MatchedName name={splitLeadingEmoji(row.folder.title).label} query={query} /></span>
                {row.folder.id === value && <IconCheck size={16} className="bnt-folder-picker-selected" aria-hidden />}
              </div>
            ))}
            {!rows.length && <div className="bnt-folder-picker-empty" role="status"><IconSearch size={23} aria-hidden /><span>{t.folderPicker.empty}</span></div>}
          </div>
        </div>
      )}
    </div>
  )
}
