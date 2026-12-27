/** 标签页状态机（纯函数）。带副作用的导航逻辑在 useBrowser.ts 里。 */

export type TabKind = 'start' | 'web' | 'history' | 'bookmarks' | 'settings' | 'about'

export const INTERNAL_KINDS: Exclude<TabKind, 'web'>[] = ['start', 'history', 'bookmarks', 'settings', 'about']

/** 一条历史记录。`url` 为 null 表示页面自己跳转到了一个父页面读不到的地址（跨域限制）。 */
export interface Entry {
  url: string | null
  implicit: boolean
}

export interface Tab {
  id: string
  kind: TabKind
  entries: Entry[]
  index: number
  loading: boolean
  /** iframe 挂载时的 src。被拦住的网页为 null（先不加载） */
  initialUrl: string | null
  /** 改变它会让 iframe 重新挂载 */
  frameKey: number
  /** 正在内置代理里显示（iframe 的 src 是 /service/…，页面与 Lynne 同源） */
  proxied: boolean
  /** 从同源的代理页面里读到的标题 */
  title: string | null
  /** 正在显示"该网站不允许嵌入"的说明页 */
  blocked: boolean
  /** 用户按了停止 */
  stopped: boolean
  zoom: number
  createdAt: number
}

export interface BrowserState {
  tabs: Tab[]
  activeId: string | null
  seq: number
}

export const ZOOM_MIN = 0.5
export const ZOOM_MAX = 2
export const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]

export function createTab(id: string, kind: TabKind, url: string | null = null, blocked = false, at = Date.now()): Tab {
  return {
    id,
    kind,
    entries: kind === 'web' && url ? [{ url, implicit: false }] : [],
    index: 0,
    loading: kind === 'web' && !!url && !blocked,
    initialUrl: kind === 'web' && url && !blocked ? url : null,
    frameKey: 0,
    blocked: kind === 'web' && blocked,
    stopped: false,
    zoom: 1,
    proxied: false,
    title: null,
    createdAt: at,
  }
}

/** 当前条目 */
export function currentEntry(tab: Tab): Entry | undefined {
  return tab.index >= 0 && tab.index < tab.entries.length ? tab.entries[tab.index] : undefined
}

/** 当前"已知"的网址：当前条目的地址，或它之前最近一个已知地址 */
export function currentUrl(tab: Tab): string | null {
  for (let i = tab.index; i >= 0; i--) {
    const e = tab.entries[i]
    if (e && e.url) return e.url
  }
  return tab.initialUrl
}

/** 当前地址是否是页面自己跳转后的（读不到真实地址） */
export function currentIsImplicit(tab: Tab): boolean {
  const e = currentEntry(tab)
  return !!e && e.implicit
}

export function canGoBack(tab: Tab): boolean {
  return tab.kind === 'web' && tab.entries.slice(0, tab.index).some((e) => e.url !== null)
}

export function canGoForward(tab: Tab): boolean {
  return tab.kind === 'web' && tab.entries.slice(tab.index + 1).some((e) => e.url !== null)
}

export type Action =
  | { type: 'RESTORE'; tabs: { id: string; kind: TabKind; url: string | null; blocked: boolean; proxied: boolean }[]; activeIndex: number }
  | { type: 'NEW_TAB'; id: string; kind: TabKind; url: string | null; src: string | null; blocked: boolean; proxied: boolean; background: boolean }
  | { type: 'CLOSE_TAB'; id: string }
  | { type: 'ACTIVATE'; id: string }
  | { type: 'NAVIGATE_FRESH'; id: string; url: string; src: string | null; blocked: boolean; proxied: boolean }
  | { type: 'NAVIGATE_PUSH'; id: string; url: string; src: string | null; blocked: boolean; proxied: boolean }
  | { type: 'LOADED'; id: string }
  | { type: 'IMPLICIT'; id: string; url: string | null; title?: string | null }
  | { type: 'META'; id: string; title: string | null }
  | { type: 'STEPPED'; id: string; to: number }
  | { type: 'REHYDRATE'; id: string; src: string }
  | { type: 'LOADING'; id: string }
  | { type: 'STOPPED'; id: string }
  | { type: 'STOP'; id: string }
  | { type: 'OPEN_INTERNAL'; id: string; kind: TabKind }
  | { type: 'SET_BLOCKED'; id: string; blocked: boolean }
  | { type: 'SET_ZOOM'; id: string; zoom: number }

function patch(state: BrowserState, id: string, change: (t: Tab) => Tab): BrowserState {
  let changed = false
  const tabs = state.tabs.map((t) => {
    if (t.id !== id) return t
    changed = true
    return change(t)
  })
  return changed ? { ...state, tabs } : state
}

export function reducer(state: BrowserState, action: Action): BrowserState {
  switch (action.type) {
    case 'RESTORE': {
      const tabs = action.tabs.map((t) => {
        const tab = createTab(t.id, t.kind, t.url, t.blocked, Date.now())
        tab.proxied = t.proxied
        if (t.proxied) {
          tab.initialUrl = null
          tab.loading = !!t.url
        }
        return tab
      })
      const active = tabs[Math.min(Math.max(action.activeIndex, 0), tabs.length - 1)]
      return { tabs, activeId: active ? active.id : null, seq: state.seq }
    }
    case 'NEW_TAB': {
      const tab = createTab(action.id, action.kind, action.url, action.blocked)
      tab.proxied = action.proxied
      if (action.proxied && action.src) tab.initialUrl = action.src
      const at = state.tabs.findIndex((t) => t.id === state.activeId)
      const tabs = [...state.tabs]
      tabs.splice(at < 0 ? tabs.length : at + 1, 0, tab)
      return { tabs, activeId: action.background ? state.activeId : tab.id, seq: state.seq + 1 }
    }
    case 'CLOSE_TAB': {
      const i = state.tabs.findIndex((t) => t.id === action.id)
      if (i < 0) return state
      const tabs = state.tabs.filter((t) => t.id !== action.id)
      if (tabs.length === 0) {
        const fresh = createTab(`t${state.seq}`, 'start')
        return { tabs: [fresh], activeId: fresh.id, seq: state.seq + 1 }
      }
      const activeId = state.activeId === action.id ? tabs[Math.min(i, tabs.length - 1)].id : state.activeId
      return { tabs, activeId, seq: state.seq }
    }
    case 'ACTIVATE':
      return state.tabs.some((t) => t.id === action.id) ? { ...state, activeId: action.id } : state
    case 'NAVIGATE_FRESH':
      return patch(state, action.id, (t) => ({
        ...t,
        kind: 'web',
        entries: [{ url: action.url, implicit: false }],
        index: 0,
        loading: !action.blocked,
        initialUrl: action.blocked ? null : action.src,
        frameKey: t.frameKey + 1,
        blocked: action.blocked,
        stopped: false,
        proxied: action.proxied,
        title: null,
      }))
    case 'NAVIGATE_PUSH':
      return patch(state, action.id, (t) => {
        const entries = [...t.entries.slice(0, t.index + 1), { url: action.url, implicit: false }]
        return {
          ...t,
          kind: 'web',
          entries,
          index: entries.length - 1,
          loading: !action.blocked,
          blocked: action.blocked,
          stopped: false,
          proxied: action.proxied,
          title: null,
        }
      })
    case 'LOADED':
      return patch(state, action.id, (t) => (t.loading ? { ...t, loading: false } : t))
    case 'IMPLICIT':
      return patch(state, action.id, (t) => {
        if (t.kind !== 'web') return t
        const entries = [...t.entries.slice(0, t.index + 1), { url: action.url, implicit: true }]
        return { ...t, entries, index: entries.length - 1, loading: false, blocked: false, stopped: false, title: action.title ?? t.title }
      })
    case 'META':
      return patch(state, action.id, (t) => ({ ...t, title: action.title ?? t.title }))
    case 'STEPPED':
      return patch(state, action.id, (t) => ({ ...t, index: action.to, loading: true, blocked: false, stopped: false }))
    // 恢复会话的代理标签页：引擎就绪后把 src 补上（这一次属性更新就是它的首次导航）
    case 'REHYDRATE':
      return patch(state, action.id, (t) => (t.initialUrl === null && !t.stopped ? { ...t, initialUrl: action.src, loading: true } : t))
    case 'LOADING':
      return patch(state, action.id, (t) => ({ ...t, loading: true, stopped: false }))
    case 'STOPPED':
      return patch(state, action.id, (t) => ({ ...t, loading: false, stopped: true }))
    case 'STOP':
      // 重新挂载一个空白的 iframe：浏览器层面直接掐断正在进行的载入
      return patch(state, action.id, (t) => ({ ...t, loading: false, stopped: true, initialUrl: null, frameKey: t.frameKey + 1 }))
    case 'OPEN_INTERNAL':
      return patch(state, action.id, (t) => ({
        ...t,
        kind: action.kind,
        entries: [],
        index: 0,
        loading: false,
        initialUrl: null,
        blocked: false,
        stopped: false,
      }))
    case 'SET_BLOCKED':
      return patch(state, action.id, (t) => ({ ...t, blocked: action.blocked }))
    case 'SET_ZOOM': {
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(action.zoom * 100) / 100))
      return patch(state, action.id, (t) => ({ ...t, zoom }))
    }
  }
}
