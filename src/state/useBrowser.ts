import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { KNOWN_BLOCKED_HOSTS } from '@/lib/hosts'
import { load, remove, save } from '@/lib/storage'
import type { Settings } from '@/lib/types'
import { hostOf, isBlockedHost, parseAddressInput, engineById, toUrl, uid, isInternalUrl, INTERNAL_SCHEME } from '@/lib/url'
import {
  canGoBack as canGoBackPure,
  canGoForward as canGoForwardPure,
  createTab,
  currentEntry,
  currentIsImplicit,
  currentUrl,
  reducer,
  ZOOM_STEPS,
  type Action,
  type BrowserState,
  type Entry,
  type Tab,
  type TabKind,
} from './browser'

export interface SessionShape {
  tabs: { kind: TabKind; url: string | null }[]
  activeIndex: number
}

const SESSION_KEY = 'session'
/** 等待 history.back() 产生 load 事件的时间；页面用 pushState 时不会有 load */
const TRAVERSAL_GRACE = 3000

type Expect = 'load' | 'stop'

function kindFromInternal(url: string): Exclude<TabKind, 'web'> {
  const k = url.slice(INTERNAL_SCHEME.length)
  if (k === 'history' || k === 'bookmarks' || k === 'settings' || k === 'about') return k
  return 'start'
}

export interface NavigateOptions {
  /** 跳过"已知禁止嵌入"名单，强行加载 */
  force?: boolean
}

/**
 * 浏览器的全部状态和导航动作。
 *
 * 导航模型（受浏览器跨域限制）：
 * - 自己发起的导航用 iframe.contentWindow.location.replace()，不往联合历史里加条目；
 * - 页面内自己发生的跳转（点了链接）父页面读不到地址，只记一条"地址未知"的记录，
 *   同时它是联合历史里的新条目——只有当它是最新的条目时，才能用 history.back() 回去；
 * - 否则回退/前进都跳到最近一个"已知地址"。
 */
export function useBrowser(settings: Settings, onVisit: (url: string) => void) {
  const init = (): BrowserState => {
    const seq = Math.floor(Math.random() * 1e6)
    const saved = load<SessionShape>(
      SESSION_KEY,
      { tabs: [], activeIndex: 0 },
      (v) => !!v && typeof v === 'object' && Array.isArray((v as SessionShape).tabs),
    )
    if (settings.restoreSession && saved.tabs.length > 0) {
      const tabs = saved.tabs.slice(0, 24).map((t) => ({
        id: uid(),
        kind: t.kind,
        url: t.kind === 'web' ? toUrl(t.url ?? '') : null,
        blocked: false,
      }))
      return reducer({ tabs: [], activeId: null, seq }, { type: 'RESTORE', tabs, activeIndex: saved.activeIndex })
    }
    const first = createTab(`t${seq}`, 'start')
    return { tabs: [first], activeId: first.id, seq: seq + 1 }
  }

  const [state, dispatch] = useReducer(reducer, undefined, init)
  const stateRef = useRef(state)
  stateRef.current = state
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const frames = useRef(new Map<string, HTMLIFrameElement>()).current
  /** 我们自己触发的导航，等它触发的 load 事件 */
  const expecting = useRef(new Map<string, Expect>()).current
  const timers = useRef(new Map<string, number>()).current
  /** 联合历史里，各标签页"页面内跳转"造成的条目（按时间顺序） */
  const navLog = useRef<{ tabId: string }[]>([]).current

  const clearTimer = (tabId: string) => {
    const t = timers.get(tabId)
    if (t) {
      window.clearTimeout(t)
      timers.delete(tabId)
    }
  }

  const expectLoad = useCallback(
    (tabId: string, kind: Expect = 'load', expires?: number) => {
      expecting.set(tabId, kind)
      clearTimer(tabId)
      if (expires) {
        timers.set(
          tabId,
          window.setTimeout(() => {
            expecting.delete(tabId)
            timers.delete(tabId)
            dispatch({ type: 'LOADED', id: tabId })
          }, expires),
        )
      }
    },
    [expecting, timers],
  )

  const forgetTab = (tabId: string) => {
    expecting.delete(tabId)
    clearTimer(tabId)
    for (let i = navLog.length - 1; i >= 0; i--) if (navLog[i].tabId === tabId) navLog.splice(i, 1)
  }

  const blockedFor = useCallback((url: string) => {
    const s = settingsRef.current
    return s.blockKnown && isBlockedHost(hostOf(url), s.blockedHosts, s.allowedHosts, KNOWN_BLOCKED_HOSTS)
  }, [])

  const replaceLocation = (frame: HTMLIFrameElement, url: string) => {
    try {
      // 跨域也允许：Location 的 replace 是少数对外开放的成员
      frame.contentWindow?.location.replace(url)
    } catch {
      frame.src = url
    }
  }

  const findTab = (tabId: string): Tab | undefined => stateRef.current.tabs.find((t) => t.id === tabId)

  /** 在已有 iframe 里换一个地址（或重新载入） */
  const jumpTo = useCallback(
    (tabId: string, url: string, to: number | null) => {
      const frame = frames.get(tabId)
      forgetTab(tabId)
      dispatch({ type: 'STEPPED', id: tabId, to: to ?? stateRef.current.tabs.find((t) => t.id === tabId)?.index ?? 0 })
      if (!frame) return
      expectLoad(tabId)
      replaceLocation(frame, url)
    },
    [expectLoad, frames],
  )

  /** 载入一个网址（已解析过） */
  const go = useCallback(
    (tabId: string, url: string, opts: NavigateOptions = {}) => {
      const tab = findTab(tabId)
      if (!tab) return
      if (isInternalUrl(url)) {
        openInternal(tabId, kindFromInternal(url))
        return
      }
      const blocked = !opts.force && blockedFor(url)
      onVisit(url)
      const frame = frames.get(tabId)
      if (tab.kind !== 'web' || !frame || tab.blocked || tab.stopped) {
        forgetTab(tabId)
        dispatch({ type: 'NAVIGATE_FRESH', id: tabId, url, blocked })
        if (!blocked) expectLoad(tabId)
      } else {
        dispatch({ type: 'NAVIGATE_PUSH', id: tabId, url, blocked })
        forgetTab(tabId)
        if (!blocked) {
          expectLoad(tabId)
          replaceLocation(frame, url)
        }
      }
    },
    [blockedFor, expectLoad, frames, onVisit],
  )

  /** 解析地址栏输入（网址或搜索词）并在标签页里打开 */
  const navigate = useCallback(
    (tabId: string, raw: string, opts: NavigateOptions = {}) => {
      const s = settingsRef.current
      const parsed = parseAddressInput(raw, engineById(s.engineId, { name: s.customEngineName, url: s.customEngineUrl }))
      if (!parsed) return false
      if (parsed.type === 'url') {
        go(tabId, parsed.url, opts)
        return true
      }
      if (!parsed.engine.embeddable && !opts.force) {
        window.open(parsed.url, '_blank', 'noopener,noreferrer')
        return false
      }
      go(tabId, parsed.url, opts)
      return true
    },
    [go],
  )

  const openInternal = useCallback((tabId: string, kind: Exclude<TabKind, 'web'>) => {
    if (!findTab(tabId)) return
    forgetTab(tabId)
    dispatch({ type: 'OPEN_INTERNAL', id: tabId, kind })
  }, [])

  const newTab = useCallback(
    (opts: { kind?: TabKind; url?: string | null; background?: boolean } = {}) => {
      const s = stateRef.current
      const id = `t${s.seq}-${Math.random().toString(36).slice(2, 6)}`
      const kind = opts.kind ?? (opts.url ? 'web' : 'start')
      const url = opts.url ? toUrl(opts.url) : null
      const blocked = !!url && blockedFor(url)
      if (url) onVisit(url)
      dispatch({ type: 'NEW_TAB', id, kind, url, blocked, background: !!opts.background })
      if (url && !blocked) expectLoad(id)
      return id
    },
    [blockedFor, expectLoad, onVisit],
  )

  const closeTab = useCallback((tabId: string) => {
    forgetTab(tabId)
    dispatch({ type: 'CLOSE_TAB', id: tabId })
  }, [])

  const activateTab = useCallback((tabId: string) => dispatch({ type: 'ACTIVATE', id: tabId }), [])

  const goBack = useCallback(
    (tabId: string) => {
      const tab = findTab(tabId)
      if (!tab || !canGoBackPure(tab)) return
      const cur = currentEntry(tab)
      const top = navLog[navLog.length - 1]
      if (cur?.implicit && top?.tabId === tabId) {
        navLog.pop()
        dispatch({ type: 'STEPPED', id: tabId, to: tab.index - 1 })
        expectLoad(tabId, 'load', TRAVERSAL_GRACE)
        window.history.back()
        return
      }
      let j = tab.index - 1
      while (j >= 0 && !tab.entries[j].url) j--
      if (j < 0) return
      jumpTo(tabId, tab.entries[j].url as string, j)
    },
    [expectLoad, jumpTo],
  )

  const goForward = useCallback(
    (tabId: string) => {
      const tab = findTab(tabId)
      if (!tab || !canGoForwardPure(tab)) return
      let j = tab.index + 1
      while (j < tab.entries.length && !tab.entries[j].url) j++
      if (j >= tab.entries.length) return
      jumpTo(tabId, tab.entries[j].url as string, j)
    },
    [jumpTo],
  )

  /** 重新载入。返回 false 表示当前地址读不到（页面内跳转过），已改为载入最近已知的地址。 */
  const reload = useCallback(
    (tabId: string): boolean | undefined => {
      const tab = findTab(tabId)
      const frame = frames.get(tabId)
      if (!tab || !frame) return undefined
      const url = currentUrl(tab)
      if (!url) return undefined
      const exact = !currentIsImplicit(tab)
      dispatch({ type: 'LOADING', id: tabId })
      expectLoad(tabId)
      replaceLocation(frame, url)
      return exact
    },
    [expectLoad, frames],
  )

  const stop = useCallback(
    (tabId: string) => {
      if (!findTab(tabId)) return
      // 跨域的 location.replace('about:blank') 不可靠，所以直接换一个空白的 iframe
      expectLoad(tabId, 'stop')
      dispatch({ type: 'STOP', id: tabId })
    },
    [expectLoad],
  )

  const forceEmbed = useCallback(
    (tabId: string) => {
      const tab = findTab(tabId)
      const frame = frames.get(tabId)
      if (!tab) return
      const url = currentUrl(tab)
      if (!url) return
      dispatch({ type: 'SET_BLOCKED', id: tabId, blocked: false })
      if (!frame) {
        dispatch({ type: 'NAVIGATE_FRESH', id: tabId, url, blocked: false })
        expectLoad(tabId)
        return
      }
      dispatch({ type: 'LOADING', id: tabId })
      expectLoad(tabId)
      replaceLocation(frame, url)
    },
    [expectLoad, frames],
  )

  const setZoom = useCallback((tabId: string, zoom: number) => dispatch({ type: 'SET_ZOOM', id: tabId, zoom }), [])

  const stepZoom = useCallback((tabId: string, direction: 1 | -1) => {
    const tab = findTab(tabId)
    if (!tab) return
    const sorted = [...ZOOM_STEPS].sort((a, b) => a - b)
    let next = sorted[sorted.length - 1]
    if (direction > 0) next = sorted.find((z) => z > tab.zoom + 1e-6) ?? sorted[sorted.length - 1]
    else next = [...sorted].reverse().find((z) => z < tab.zoom - 1e-6) ?? sorted[0]
    dispatch({ type: 'SET_ZOOM', id: tabId, zoom: next })
  }, [])

  const registerFrame = useCallback(
    (tabId: string, el: HTMLIFrameElement | null) => {
      if (el) frames.set(tabId, el)
      else frames.delete(tabId)
    },
    [frames],
  )

  const onFrameLoad = useCallback(
    (tabId: string) => {
      const kind = expecting.get(tabId)
      if (kind) {
        expecting.delete(tabId)
        clearTimer(tabId)
        dispatch(kind === 'stop' ? { type: 'STOPPED', id: tabId } : { type: 'LOADED', id: tabId })
        return
      }
      const tab = findTab(tabId)
      if (!tab || tab.kind !== 'web' || tab.blocked) return
      navLog.push({ tabId })
      dispatch({ type: 'IMPLICIT', id: tabId })
    },
    [expecting, timers],
  )

  // 会话持久化（恢复会话关闭时不保存）
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!settingsRef.current.restoreSession) {
        remove(SESSION_KEY)
        return
      }
      const tabs = stateRef.current.tabs.map((t) => {
        if (t.kind === 'web') return { kind: t.kind, url: currentUrl(t) }
        return { kind: t.kind, url: null }
      })
      const activeIndex = stateRef.current.tabs.findIndex((t) => t.id === stateRef.current.activeId)
      save(SESSION_KEY, { tabs, activeIndex })
    }, 250)
    return () => window.clearTimeout(t)
  }, [state])

  // 恢复的标签页：等它们的第一次 load
  useEffect(() => {
    for (const t of stateRef.current.tabs) if (t.kind === 'web' && t.initialUrl) expectLoad(t.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 用户用浏览器自己的后退/前进按钮时，联合历史的位置就不再是我们记的那样了
  useEffect(() => {
    const onPop = () => {
      navLog.length = 0
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const activeTab = state.tabs.find((t) => t.id === state.activeId) ?? null

  const api = useMemo(
    () => ({
      state,
      activeTab,
      navigate,
      go,
      openInternal,
      newTab,
      closeTab,
      activateTab,
      goBack,
      goForward,
      reload,
      stop,
      forceEmbed,
      setZoom,
      stepZoom,
      registerFrame,
      onFrameLoad,
      blockedFor,
    }),
    [
      state,
      activeTab,
      navigate,
      go,
      openInternal,
      newTab,
      closeTab,
      activateTab,
      goBack,
      goForward,
      reload,
      stop,
      forceEmbed,
      setZoom,
      stepZoom,
      registerFrame,
      onFrameLoad,
      blockedFor,
    ],
  )
  return api
}

export type BrowserApi = ReturnType<typeof useBrowser>
export type { Entry, Tab, TabKind, Action }
