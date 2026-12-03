import type { BookmarkNode } from '../types'
import { bookmarksApi, canDeleteNode, canEditNode, findById, findByPath, normalizeTree, walkTree } from '../platform/bookmarks'
import { createStore, debounce, useStore } from './store'
import { getMeta, remapMetaKeys, removeMetaKeys } from './metaStore'
import { messages } from '../i18n'
import { updateSettings } from './settingsStore'
import { removeImage } from '../platform/blobs'
import { remapStatsKeys, removeStatsKeys } from './statsStore'

interface BookmarksState {
  ready: boolean
  root: BookmarkNode
}

const EMPTY_ROOT: BookmarkNode = {
  id: 'root',
  index: 0,
  title: '',
  path: '',
  displayPath: '',
  key: '',
  depth: -1,
  count: 0,
  children: [],
}

const store = createStore<BookmarksState>({ ready: false, root: EMPTY_ROOT })
let refreshQueue: Promise<void> = Promise.resolve()

function nodesById(root: BookmarkNode): Map<string, BookmarkNode> {
  const map = new Map<string, BookmarkNode>()
  walkTree(root, (node) => {
    map.set(node.id, node)
  })
  return map
}

async function cleanupRemovedNodes(nodes: BookmarkNode[]): Promise<void> {
  if (!nodes.length) return
  const removedKeys = nodes.map((node) => node.key)
  const removedMeta = await removeMetaKeys(removedKeys)
  await removeStatsKeys(removedKeys)
  const remainingLocalImageIds = new Set(
    Object.values(getMeta()).flatMap((meta) => meta.icon?.kind === 'local' ? [meta.icon.id] : []),
  )
  const orphanedLocalImageIds = new Set(
    removedMeta.flatMap((meta) => meta.icon?.kind === 'local' ? [meta.icon.id] : []),
  )
  const cleanup = await Promise.allSettled(
    [...orphanedLocalImageIds]
      .filter((id) => !remainingLocalImageIds.has(id))
      .map((id) => removeImage(id)),
  )
  cleanup.forEach((result) => {
    if (result.status === 'rejected') console.error('清理已删除书签的本地图标失败', result.reason)
  })
}

async function performRefresh(): Promise<void> {
  const previous = store.get()
  const raw = await bookmarksApi.getTree()
  const root = normalizeTree(raw)

  if (previous.ready) {
    const before = nodesById(previous.root)
    const after = nodesById(root)
    // 先清理确实消失的节点，再重映射。否则同级重名项会占用刚删除节点的旧路径。
    await cleanupRemovedNodes([...before.values()].filter((node) => !after.has(node.id)))
    const keyMappings = [...before.entries()].flatMap(([id, oldNode]) => {
        const newNode = after.get(id)
        return newNode && newNode.key !== oldNode.key
          ? [[oldNode.key, newNode.key] as const]
          : []
      })
    await Promise.all([remapMetaKeys(keyMappings), remapStatsKeys(keyMappings)])

    // 钉住/上次选中要跟随当前会话里的改名和移动。
    updateSettings((settings) => {
      let changed = false
      const selection = { ...settings.selection }
      for (const field of ['lastFolderPath', 'pinnedFolderPath'] as const) {
        const oldPath = selection[field]
        const oldNode = oldPath ? findByPath(previous.root, oldPath) : null
        const newNode = oldNode ? after.get(oldNode.id) : null
        if (oldNode && newNode?.path !== oldPath) {
          selection[field] = newNode?.path ?? null
          changed = true
        }
      }
      return changed ? { ...settings, selection } : settings
    })
  }

  store.set({ ready: true, root })
}

function refreshBookmarks(): Promise<void> {
  const task = refreshQueue.then(performRefresh)
  refreshQueue = task.catch(() => {})
  return task
}

export async function loadBookmarks(): Promise<void> {
  await refreshBookmarks()
}

// 一次拖拽会连着触发 onMoved + onChildrenReordered，合并成一次重建
const reload = debounce(() => {
  void refreshBookmarks().catch((error: unknown) => {
    console.error('刷新书签树失败', error)
  })
}, 60)

export function watchBookmarks(): () => void {
  return bookmarksApi.subscribe(reload)
}

export function useBookmarksState(): BookmarksState {
  return useStore(store)
}

export function getRoot(): BookmarkNode {
  return store.get().root
}

/* ---------- 写操作。都会触发 onChanged，树由订阅统一重建 ---------- */

export async function createBookmark(input: {
  parentId: string
  title: string
  url?: string
  index?: number
}): Promise<string> {
  const node = await bookmarksApi.create(input)
  await refreshBookmarks()
  return node.id
}

export async function saveBookmark(
  node: BookmarkNode,
  changes: { title?: string; url?: string; parentId?: string },
): Promise<BookmarkNode> {
  if (!canEditNode(node)) throw new Error(messages().errors.protectedFolder)
  const { parentId, ...bookmarkChanges } = changes
  await bookmarksApi.update(node.id, bookmarkChanges)
  if (parentId && parentId !== node.parentId) {
    await bookmarksApi.move(node.id, { parentId })
  }
  await refreshBookmarks()
  const updated = findById(store.get().root, node.id)
  if (!updated) throw new Error(messages().errors.bookmarkMissingAfterSave)
  return updated
}

export async function updateBookmark(
  node: BookmarkNode,
  changes: { title?: string; url?: string },
): Promise<void> {
  if (!canEditNode(node)) throw new Error(messages().errors.protectedFolder)
  await bookmarksApi.update(node.id, changes)
  await refreshBookmarks()
}

export async function removeBookmark(
  target: BookmarkNode,
  options: { keepContents?: boolean } = {},
): Promise<void> {
  // 确认框打开期间书签可能已被修改，按最新节点处理，避免遗漏新内容。
  await refreshBookmarks()
  const node = findById(store.get().root, target.id)
  if (!node) throw new Error(messages().errors.bookmarkNotFound)
  if (!canDeleteNode(node)) throw new Error(messages().errors.protectedFolder)
  const keepContents = !node.url && options.keepContents
  try {
    if (keepContents) {
      // 依次移到原目录的位置，只提升一级，子目录内部结构与顺序保持不变。
      for (const [offset, child] of (node.children ?? []).entries()) {
        await bookmarksApi.move(child.id, { parentId: node.parentId, index: node.index + offset })
      }
    }
    // 保留内容时只允许删除空目录，移动失败或有新内容时绝不递归删除。
    await bookmarksApi.remove(node.id, !node.url && !keepContents)
  } finally {
    await refreshBookmarks()
  }
}

export async function moveBookmark(
  node: BookmarkNode,
  dest: { parentId?: string; index?: number },
): Promise<void> {
  await bookmarksApi.move(node.id, dest)
  await refreshBookmarks()
}
