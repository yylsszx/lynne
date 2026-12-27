import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { KNOWN_BLOCKED_HOSTS } from '@/lib/hosts'
import { load, remove, save } from '@/lib/storage'
import type { Settings } from '@/lib/types'
import { hostOf, isBlockedHost, parseAddressInput, engineById, toUrl, uid, isInternalUrl, INTERNAL_SCHEME } from '@/lib/url'
import { ensureProxyEngine, realUrlFromLocation, serviceUrlFor, titleFromWindow } from '@/lib/uv'
import {
  canGoBack as canGoBackPure,
  canGoForward as canGoForwardPure,
  createTab,
  currentEntry,
  currentIsImplicit,
  currentUrl,
  reducer,
  ZOOM_STEPS,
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
/** 对代理中的页面轮询地址/标题的间隔 */
const POLL_MS = 700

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
 * 两条加载路径：
 *  - 直接嵌入：允许被嵌入的网站，iframe 直接显示原网址（最保真）。
 *  - 内置代理（/service/…）：禁止被嵌入的网站走 Ultraviolet + /bare/v3/，
 *    页面与 Lynne 同源，所以能读到它的真实地址和标题；页内跳转、后退/前进都是精确的。
 *
 * 跨域直接嵌入的页面读不到地址（浏览器限制）：页内跳转只记一条"地址未知"的记录，
 * 仅当它是最新的跳转时可用 history.back() 回去，否则跳到最近一个已知地址。
 */
export function useBrowser(settings: Settings, onVisit: (url: string) => void) {
  const [engineOk, setEngineOk] = useState(false)

  const init = (): BrowserState => {
    const seq = Math.floor(Math.random() * 1e6)
    const saved = load<SessionShape>(
      SESSION_KEY,
      { tabs: [], activeIndex: 0 },
      (v) => !!v && typeof v === 'object' && Array.isArray((v as SessionShape).tabs),
    )
    if (settings.restoreSession && saved.tabs.length > 0) {
      const tabs = saved.tabs.slice(0, 24).map((t) => {
        const url = t.kind === 'web' ? (toUrl(t.url ?? '') ?? null) : null
        // 禁止嵌入的网站恢复时直接按代理处理；代理的 src 要等编码器就绪，先空着
        const proxied =
          !!url &&
          settings.useProxy &&
          settings.blockKnown &&
          isBlockedHost(hostOf(url), settings.blockedHosts, settings.allowedHosts, KNOWN_BLOCKED_HOSTS)
        return { id: uid(), kind: t.kind, url, blocked: false, proxied }
      })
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

  const findTab = (tabId: string): Tab | undefined => stateRef.current.tabs.find((t) => t.id === tabId)

  /** 这个网址该不该走代理？需要且引擎未就绪时先等它（导航会在引擎就绪后继续） */
  const proxySrcFor = useCallback(async (url: string, force?: boolean): Promise<string | null> => {
    const s = settingsRef.current
    if (!s.useProxy) return null
    if (!force && !blockedFor(url)) return null
    if (!engineOk) {
      const ok = await ensureProxyEngine()
      if (!ok) return null
    }
    return serviceUrlFor(url)
  }, [blockedFor, engineOk])

  const replaceLocation = (frame: HTMLIFrameElement, src: string) => {
    try {
      // 跨域也允许：Location 的 replace 是少数对外开放的成员
      frame.contentWindow?.location.replace(src)
    } catch {
      frame.src = src
    }
  }

  /** 在已有 iframe 里跳到一个已知地址（后退/前进/前进到已知地址） */
  const jumpTo = useCallback(
    (tabId: string, url: string, to: number | null) => {
      const tab = findTab(tabId)
      const frame = frames.get(tabId)
      forgetTab(tabId)
      dispatch({ type: 'STEPPED', id: tabId, to: to ?? tab?.index ?? 0 })
      if (!frame) return
      const src = tab?.proxied ? (serviceUrlFor(url) ?? url) : url
      expectLoad(tabId)
      replaceLocation(frame, src)
    },
    [expectLoad, frames],
  )

  /** 载入一个网址（已解析过）。需要代理时先等引擎就绪。 */
  const go = useCallback(
    (tabId: string, url: string, opts: NavigateOptions = {}) => {
      const tab = findTab(tabId)
      if (!tab) return Promise.resolve()
      if (isInternalUrl(url)) {
        openInternal(tabId, kindFromInternal(url))
        return Promise.resolve()
      }
      onVisit(url)
      return proxySrcFor(url, opts.force).then((proxySrc) => {
      const frame = frames.get(tabId)
      const viaProxy = proxySrc !== null
      const blocked = proxySrc === null && !opts.force && blockedFor(url)
      const src = proxySrc !== null ? proxySrc : blocked ? null : url
      if (tab.kind !== 'web' || !frame || tab.blocked || tab.stopped) {
        forgetTab(tabId)
        dispatch({ type: 'NAVIGATE_FRESH', id: tabId, url, src, blocked, proxied: viaProxy })
        if (src !== null) expectLoad(tabId)
        return
      }
      forgetTab(tabId)
      dispatch({ type: 'NAVIGATE_PUSH', id: tabId, url, src, blocked, proxied: viaProxy })
      if (src !== null) {
        expectLoad(tabId)
        replaceLocation(frame, src)
      }
      })
    },
    [blockedFor, expectLoad, frames, onVisit, proxySrcFor],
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
        // 搜索引擎自己的结果页禁止嵌入（必应）：代理也读它不稳，新窗口最干净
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
      if (url) onVisit(url)
      const promise = url ? proxySrcFor(url) : Promise.resolve(null)
      void promise.then((proxySrc) => {
        const blocked = url !== null && proxySrc === null && blockedFor(url)
        const src = url === null ? null : proxySrc !== null ? proxySrc : blocked ? null : url
        dispatch({ type: 'NEW_TAB', id, kind, url, src, blocked, proxied: proxySrc !== null, background: !!opts.background })
        if (proxySrc !== null) expectLoad(id)
      })
      return id
    },
    [blockedFor, expectLoad, onVisit, proxySrcFor],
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
      if (cur?.implicit && top?.tabId === tabId && !tab.proxied) {
        navLog.pop()
        dispatch({ type: 'STEPPED', id: tabId, to: tab.index - 1 })
        expectLoad(tabId, 'load', TRAVERSAL_GRACE)
        window.history.back()
        return
      }
      // 代理中的标签页地址都是已知的，直接跳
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

  /** 重新载入。返回 false 表示当前地址读不到（页面内跳转过后），载入的是最近已知的地址。 */
  const reload = useCallback(
    (tabId: string): boolean | undefined => {
      const tab = findTab(tabId)
      const frame = frames.get(tabId)
      if (!tab || !frame) return undefined
      const url = currentUrl(tab)
      if (!url) return undefined
      const exact = !currentIsImplicit(tab)
      const src = tab.proxied ? (serviceUrlFor(url) ?? url) : url
      dispatch({ type: 'LOADING', id: tabId })
      expectLoad(tabId)
      replaceLocation(frame, src)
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
      void proxySrcFor(url, true).then((proxySrc) => {
      dispatch({ type: 'SET_BLOCKED', id: tabId, blocked: false })
      if (proxySrc !== null) {
        if (!frame) {
          dispatch({ type: 'NAVIGATE_FRESH', id: tabId, url, src: proxySrc, blocked: false, proxied: true })
        } else {
          dispatch({ type: 'LOADING', id: tabId })
        }
        expectLoad(tabId)
        if (frame) replaceLocation(frame, proxySrc)
        return
      }
      if (!frame) {
        dispatch({ type: 'NAVIGATE_FRESH', id: tabId, url, src: url, blocked: false, proxied: false })
        expectLoad(tabId)
        return
      }
      dispatch({ type: 'LOADING', id: tabId })
      expectLoad(tabId)
      replaceLocation(frame, url)
      })
    },
    [expectLoad, frames, proxySrcFor],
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

  /** 页面内的跳转落地后：代理中的标签页可以读到真实地址与标题。
   *  落点地址与当前条目一致（普通落地）只刷标题；不一致（重定向/页内跳转）才记新条目。 */
  const absorbProxiedState = useCallback(
    (tab: Tab, record: boolean) => {
      const frame = frames.get(tab.id)
      const win = frame?.contentWindow
      if (!win) return
      const real = realUrlFromLocation(win)
      const title = titleFromWindow(win)
      if (!real) {
        if (title) dispatch({ type: 'META', id: tab.id, title })
        return
      }
      if (real === currentUrl(tab)) {
        if (title) dispatch({ type: 'META', id: tab.id, title })
        return
      }
      if (record) onVisit(real)
      dispatch({ type: 'IMPLICIT', id: tab.id, url: real, title })
    },
    [frames, onVisit],
  )

  const onFrameLoad = useCallback(
    (tabId: string) => {
      const kind = expecting.get(tabId)
      if (kind) {
        expecting.delete(tabId)
        clearTimer(tabId)
        dispatch(kind === 'stop' ? { type: 'STOPPED', id: tabId } : { type: 'LOADED', id: tabId })
        const tab = findTab(tabId)
        if (kind === 'load' && tab?.proxied) absorbProxiedState(tab, false)
        return
      }
      const tab = findTab(tabId)
      if (!tab || tab.kind !== 'web' || tab.blocked) return
      if (tab.proxied) {
        absorbProxiedState(tab, true)
        return
      }
      navLog.push({ tabId })
      dispatch({ type: 'IMPLICIT', id: tabId, url: null })
    },
    [absorbProxiedState, expecting, findTab, timers],
  )

  // 代理引擎：注册 SW + 设置传输（App 启动时也会调，这里是幂等的）
  useEffect(() => {
    let alive = true
    ensureProxyEngine().then((ok) => {
      if (alive) setEngineOk(ok)
    })
    return () => {
      alive = false
    }
  }, [])

  // 引擎就绪后，把恢复会话时没有 src 的代理标签页补上
  useEffect(() => {
    if (!engineOk) return
    for (const t of stateRef.current.tabs) {
      if (t.kind !== 'web' || !t.proxied || t.blocked || t.stopped) continue
      if (t.initialUrl) continue
      const url = currentUrl(t)
      const src = url ? serviceUrlFor(url) : null
      if (src) {
        dispatch({ type: 'REHYDRATE', id: t.id, src })
        expectLoad(t.id)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineOk])

  // 对代理中的活动标签页轮询：SPA 的 pushState 不触发 load，靠读 location 兜住
  useEffect(() => {
    const timer = window.setInterval(() => {
      const s = stateRef.current
      const tab = s.tabs.find((t) => t.id === s.activeId)
      if (!tab || tab.kind !== 'web' || !tab.proxied || tab.blocked || tab.stopped || tab.loading) return
      // 我们自己触发的导航在途时让路，别把旧地址又记回来
      if (expecting.get(tab.id)) return
      const frame = frames.get(tab.id)
      const win = frame?.contentWindow
      if (!win) return
      const real = realUrlFromLocation(win)
      const title = titleFromWindow(win)
      if (real && real !== currentUrl(tab)) {
        onVisit(real)
        dispatch({ type: 'IMPLICIT', id: tab.id, url: real, title })
      } else if (title && title !== tab.title) {
        dispatch({ type: 'META', id: tab.id, title })
      }
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [frames, onVisit])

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
      engineOk,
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
      engineOk,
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
export type { Entry, Tab, TabKind }
