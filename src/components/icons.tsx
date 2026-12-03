/**
 * 界面图标统一从这里出。
 *
 * 用 Remix Icon(@remixicon/react)—— 每个图标是一个独立的 React 组件，按名字引入，
 * 构建时能摇掉没用到的部分。集中在这一层再导出，是为了让「换一套图标库」只改这个文件，
 * 顺便给每个用途一个语义化的名字。
 */
export type { RemixiconComponentType as IconComponent } from '@remixicon/react'

export {
  RiSearchLine as IconSearch,
  RiCloseLine as IconClose,
  RiCloseCircleFill as IconClear,
  RiArrowRightSLine as IconChevronRight,
  RiArrowDownSLine as IconChevronDown,
  RiArrowLeftSLine as IconChevronLeft,
  RiSettings3Line as IconSettings,
  RiEqualizer2Line as IconSliders,
  RiFolderFill as IconFolder,
  RiFolderOpenFill as IconFolderOpen,
  RiFolderAddLine as IconFolderAdd,
  RiBookmarkFill as IconBookmark,
  RiPushpinFill as IconPin,
  RiUnpinLine as IconUnpin,
  RiPushpin2Line as IconPinOutline,
  RiEditLine as IconEdit,
  RiFileCopyLine as IconCopy,
  RiDeleteBinLine as IconTrash,
  RiExternalLinkLine as IconExternal,
  RiCheckLine as IconCheck,
  RiCheckboxMultipleLine as IconSelectAll,
  RiCheckboxMultipleBlankLine as IconSelectNone,
  RiAddLine as IconAdd,
  RiImageAddLine as IconImageAdd,
  RiLink as IconLink,
  RiLinkUnlink as IconUnlink,
  RiUploadLine as IconUpload,
  RiRefreshLine as IconReset,
  RiRestartLine as IconRestore,
  RiDragMove2Line as IconDrag,
  RiCommandLine as IconCommand,
  RiGlobalLine as IconGlobal,
  RiGithubLine as IconGithub,
  RiHome5Line as IconHome,
  RiFolderLine as IconFolderOutline,
  RiPaletteLine as IconPalette,
} from '@remixicon/react'
