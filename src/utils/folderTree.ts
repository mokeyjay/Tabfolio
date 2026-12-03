import type { BookmarkNode } from '../types'

export interface FolderTreeNode {
  folder: BookmarkNode
  children: FolderTreeNode[]
}

export interface FolderTreeRow extends FolderTreeNode {
  level: number
  expanded: boolean
  matched: boolean
  position: number
  size: number
}

/** 只使用允许选择的目录重建层级，编辑目录时不会泄漏已被排除的子孙节点。 */
export function buildFolderTree(folders: BookmarkNode[]): FolderTreeNode[] {
  const nodes = new Map(folders.map((folder) => [folder.id, { folder, children: [] as FolderTreeNode[] }]))
  const roots: FolderTreeNode[] = []
  for (const folder of folders) {
    const node = nodes.get(folder.id)!
    const parent = folder.parentId ? nodes.get(folder.parentId) : undefined
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

export function folderAncestors(folders: BookmarkNode[], id: string): string[] {
  const map = new Map(folders.map((folder) => [folder.id, folder]))
  const chain: string[] = []
  let current = map.get(id)
  while (current && !chain.includes(current.id)) {
    chain.push(current.id)
    current = current.parentId ? map.get(current.parentId) : undefined
  }
  return chain.reverse()
}

/** 搜索保留匹配目录的祖先；空搜索只展开用户打开的分支。 */
export function visibleFolderRows(tree: FolderTreeNode[], expanded: ReadonlySet<string>, query = ''): FolderTreeRow[] {
  const term = query.trim().toLocaleLowerCase()
  const matches = (node: FolderTreeNode) => !term || `${node.folder.title}\n${node.folder.displayPath}`.toLocaleLowerCase().includes(term)
  const filter = (nodes: FolderTreeNode[]): FolderTreeNode[] => nodes.flatMap((node) => {
    const children = filter(node.children)
    return matches(node) || children.length ? [{ ...node, children }] : []
  })
  const rows: FolderTreeRow[] = []
  const flatten = (nodes: FolderTreeNode[], level: number) => {
    nodes.forEach((node, index) => {
      const open = node.children.length > 0 && (!!term || expanded.has(node.folder.id))
      rows.push({ ...node, level, expanded: open, matched: matches(node), position: index + 1, size: nodes.length })
      if (open) flatten(node.children, level + 1)
    })
  }
  flatten(term ? filter(tree) : tree, 0)
  return rows
}
