export type WallpaperId = 'sunrise' | 'mint' | 'dusk' | 'rose'
export type GlassSurfaceId = 'hybrid' | 'liquid' | 'frosted'
export type Tempo = 'default' | 'quick'

export interface Settings {
  /** 搜索引擎 id；`custom` 时用下面两项 */
  engineId: string
  customEngineName: string
  /** 自定义搜索引擎的网址模板，`%s` 会被替换成编码后的关键词 */
  customEngineUrl: string
  wallpaper: WallpaperId
  surface: GlassSurfaceId
  tempo: Tempo
  showShelf: boolean
  restoreSession: boolean
  /** 用已知名单拦住禁止嵌入的网站（显示友好的说明页，而不是浏览器的报错页） */
  blockKnown: boolean
  /** 用内置代理（Ultraviolet + /bare/v3/）打开禁止嵌入的网站 */
  useProxy: boolean
  /** 用户选择"不再提醒"的站点 */
  allowedHosts: string[]
  /** 用户自己补充的、禁止嵌入的站点 */
  blockedHosts: string[]
  /** 是否已经看过"页面拒绝连接怎么办"的提示 */
  hintSeen: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  engineId: 'baidu',
  customEngineName: '',
  customEngineUrl: '',
  wallpaper: 'sunrise',
  surface: 'hybrid',
  tempo: 'default',
  showShelf: true,
  restoreSession: true,
  blockKnown: true,
  useProxy: true,
  allowedHosts: [],
  blockedHosts: [],
  hintSeen: false,
}

export interface Bookmark {
  id: string
  title: string
  url: string
  at: number
}

export interface HistoryItem {
  id: string
  url: string
  title: string
  at: number
}

export interface DialItem {
  id: string
  title: string
  url: string
}

export interface SearchEngine {
  id: string
  name: string
  /** 搜索结果页的网址模板，`%s` 为关键词 */
  search: string
  home: string
  /** 结果页允许被嵌入显示；否则搜索会在新窗口打开 */
  embeddable: boolean
}
