import { useApp } from '../app/AppContext'
import { useMessages } from '../i18n'
import { IconAdd } from './icons'

/** 新书签默认保存到当前目录，所有主题使用同一个入口。 */
export function CreateBookmarkButton() {
  const { currentFolder, root, setNewBookmarkParent } = useApp()
  const t = useMessages()
  return (
    <button
      type="button"
      className="bnt-iconbtn bnt-iconbtn-lg"
      title={t.bookmark.create}
      aria-label={t.bookmark.create}
      aria-haspopup="dialog"
      onClick={() => setNewBookmarkParent(currentFolder ?? root)}
    >
      <IconAdd size={18} />
    </button>
  )
}
