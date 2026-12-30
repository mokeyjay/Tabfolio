import type { PresetWallpaper } from '../types'

/** 主题推荐背景也作为内置壁纸提供，可在背景页单独选择。 */
function background(theme: string, name: string, order: number, css: string): PresetWallpaper {
  return { id: `theme-${theme}`, kind: 'preset', name, parentId: null, order, css }
}

/** 蓝雾：新安装时的默认壁纸，同时是默认主题（毛玻璃）的推荐背景。 */
export const MIST_BACKGROUND: PresetWallpaper = {
  id: 'mist',
  kind: 'preset',
  name: '蓝雾',
  parentId: null,
  order: 0,
  css: 'radial-gradient(120% 100% at 20% 10%,#dfeafc 0%,#c6dbf6 45%,#a9c8ef 100%)',
}

/** 晨曦：亚克力主题的推荐背景。 */
export const DAWN_BACKGROUND: PresetWallpaper = {
  id: 'dawn',
  kind: 'preset',
  name: '晨曦',
  parentId: null,
  order: 1,
  css: 'radial-gradient(120% 100% at 80% 0%,#ffe9d9 0%,#e4dcf5 48%,#c9d8f5 100%)',
}

export const THEME_BACKGROUNDS = {
  paper: background('paper', '暖纸', 9,
    'radial-gradient(ellipse at 30% 0%,#fffaf0 0%,transparent 70%),linear-gradient(150deg,#f2ecdf,#e2d7c5)'),
  whitespace: background('whitespace', '晨白', 10,
    'radial-gradient(ellipse at 50% 0%,#fffefa 0%,transparent 75%),linear-gradient(180deg,#f5f2ec,#eae6de)'),
  columns: background('columns', '雾灰蓝', 11,
    'radial-gradient(ellipse at 10% 0%,#eaf0f8 0%,transparent 65%),linear-gradient(135deg,#dce4ef,#bccbdb)'),
  columnar: background('columnar', '银灰', 12,
    'radial-gradient(ellipse at 80% 10%,#fafaf8 0%,transparent 65%),linear-gradient(135deg,#e8e9e7,#cdd2d4)'),
} satisfies Record<string, PresetWallpaper>
