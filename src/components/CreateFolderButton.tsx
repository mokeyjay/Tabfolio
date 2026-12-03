import { useApp } from '../app/AppContext'
import { useMessages } from '../i18n'
import { IconFolderAdd } from './icons'

/** 各主题共用的新建入口，默认放在当前目录，也可在弹窗中改位置。 */
export function CreateFolderButton() {
  const { currentFolder, root, setNewFolderParent } = useApp()
  const t = useMessages()
  return (
    <button
      type="button"
      className="bnt-iconbtn bnt-iconbtn-lg"
      title={t.folder.create}
      aria-label={t.folder.create}
      aria-haspopup="dialog"
      onClick={() => setNewFolderParent(currentFolder ?? root)}
    >
      <IconFolderAdd size={17} />
    </button>
  )
}
