import { useApp } from '../app/AppContext'
import { CreateBookmarkDialog } from './CreateBookmarkDialog'

export function CreateFolderDialog() {
  const { newFolderParent, setNewFolderParent } = useApp()
  return <CreateBookmarkDialog kind="folder" parent={newFolderParent} onClose={() => setNewFolderParent(null)} />
}
