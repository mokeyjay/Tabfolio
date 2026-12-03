import { forwardRef, type CSSProperties, type HTMLAttributes } from 'react'
import type { BookmarkNode } from '../types'
import { useApp } from '../app/AppContext'
import { useMessages } from '../i18n'
import { useCardTint } from '../hooks/useCardTint'
import { splitLeadingEmoji } from '../utils/emoji'
import { displayDomain } from '../utils/url'
import { BookmarkIcon } from './BookmarkIcon'

/** 书签本体和拖拽浮层共用外观；浮层不注册拖拽行为，由 dnd-kit 管理动画。 */
export const BookmarkCardSurface = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { node: BookmarkNode }>(
  function BookmarkCardSurface({ node, className = '', style, children, ...props }, ref) {
    const { settings, meta } = useApp()
    const t = useMessages()
    const isFolder = !node.url
    const { label } = splitLeadingEmoji(node.title)
    const tint = useCardTint(node, meta[node.key], settings.display.tintCards)
    const sub = isFolder ? t.card.folderCount(node.count)
      : settings.display.showDomain ? displayDomain(node.url!) : ''
    const cardStyle: CSSProperties & { '--bnt-card-tint'?: string; '--bnt-tint-a'?: number } = {
      ...style,
      ...(tint ? { '--bnt-card-tint': tint, '--bnt-tint-a': settings.display.tintStrength / 100 } : {}),
    }
    return (
      <div {...props} ref={ref} style={cardStyle}
        className={`bnt-card${className ? ` ${className}` : ''}${tint ? ' has-tint' : ''}`}
        title={props.title ?? (isFolder ? label : `${label}\n${node.url}`)}
      >
        <BookmarkIcon node={node} meta={meta[node.key]} />
        <span className="bnt-card-body">
          <span className="bnt-card-title">{label || t.common.untitled}</span>
          {sub && <span className="bnt-card-sub">{sub}</span>}
        </span>
        {children}
      </div>
    )
  },
)
