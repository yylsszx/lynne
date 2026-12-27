import { useCallback, useEffect, useRef, useState } from 'react'
import { GlassSurfaceProvider } from '@/components/liquid-glass/glass-surface'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { setGlassTempo } from '@/components/liquid-glass'
import { Chrome } from './components/lynne/Chrome'
import { PageArea } from './components/lynne/PageArea'
import { Wallpaper } from './components/lynne/Wallpaper'
import { hostOf, titleForUrl } from './lib/url'
import { currentUrl } from './state/browser'
import { useBrowser } from './state/useBrowser'
import { useLynneData } from './state/useLynneData'
import { useShortcuts } from './state/useShortcuts'

export default function App() {
  const data = useLynneData()
  const { settings } = data
  const [focusRequest, setFocusRequest] = useState(0)
  const browser = useBrowser(settings, data.recordVisit)
  const { state, activeTab } = browser
  const url = activeTab ? currentUrl(activeTab) : null
  const activeId = activeTab?.id ?? null
  const hintShown = useRef(false)

  useEffect(() => {
    setGlassTempo(settings.tempo)
  }, [settings.tempo])

  useEffect(() => {
    const title = activeTab?.kind === 'web' && url ? `${titleForUrl(url)} · Lynne` : 'Lynne'
    if (document.title !== title) document.title = title
  }, [activeTab, url])

  const focusAddress = useCallback(() => setFocusRequest((n) => n + 1), [])

  const openExternal = useCallback((u: string) => {
    window.open(u, '_blank', 'noopener,noreferrer')
    toast('已在新窗口打开', { description: hostOf(u) || u })
  }, [])

  const copyUrl = useCallback(async (u: string) => {
    try {
      await navigator.clipboard.writeText(u)
      toast('网址已复制')
    } catch {
      toast('复制失败，网址是：' + u)
    }
  }, [])

  const newTab = useCallback(() => browser.newTab(), [browser])
  const open = useCallback((kind: 'start' | 'history' | 'bookmarks' | 'settings' | 'about') => {
    if (activeId) browser.openInternal(activeId, kind)
    else browser.newTab({ kind })
  }, [activeId, browser])

  const toggleShelf = useCallback(() => data.setSettings((s) => ({ ...s, showShelf: !s.showShelf })), [data])

  // 第一次成功载入网页后，提醒一下"拒绝连接"是怎么回事（只提醒一次）
  useEffect(() => {
    if (hintShown.current || settings.hintSeen) return
    if (activeTab?.kind !== 'web' || activeTab.loading || activeTab.blocked || !activeTab.initialUrl) return
    hintShown.current = true
    const id = toast('页面显示"拒绝了连接请求"？', {
      description: '那是网站禁止被嵌入。点地址栏右侧的 ↗ 可以在新窗口打开它。',
      duration: 12000,
      action: { label: '知道了', onAction: () => data.setSettings((s) => ({ ...s, hintSeen: true })) },
    })
    return () => toast.dismiss?.(id)
  }, [activeTab, settings.hintSeen, data])

  useShortcuts((e) => {
    const mod = e.ctrlKey || e.metaKey
    const key = e.key
    const target = e.target as HTMLElement | null
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
    const shift = e.shiftKey

    if (mod && !e.altKey) {
      if (key === 't' && !shift) {
        e.preventDefault()
        newTab()
        return
      }
      if (key === 'w' && !shift) {
        e.preventDefault()
        if (activeId) browser.closeTab(activeId)
        return
      }
      if ((key === 'l' || key === 'k') && !shift) {
        e.preventDefault()
        focusAddress()
        return
      }
      if (key === 'Tab') {
        e.preventDefault()
        const n = state.tabs.length
        if (!n) return
        const i = state.tabs.findIndex((t) => t.id === activeId)
        const next = shift ? (i - 1 + n) % n : (i + 1) % n
        browser.activateTab(state.tabs[next].id)
        return
      }
      if (key === 'r' && !shift) {
        e.preventDefault()
        if (activeId) browser.reload(activeId)
        return
      }
      if (key === 'd' && !shift) {
        e.preventDefault()
        if (url && activeTab?.kind === 'web') data.toggleBookmark(url)
        return
      }
      if (key === 'h' && !shift) {
        e.preventDefault()
        open('history')
        return
      }
      if (key === 'h' && shift) {
        e.preventDefault()
        open('start')
        return
      }
      if (key === 'b' && !shift) {
        e.preventDefault()
        toggleShelf()
        return
      }
      if (key === 'O' && shift) {
        e.preventDefault()
        open('bookmarks')
        return
      }
      if (/^[1-9]$/.test(key) && !shift) {
        e.preventDefault()
        const n = state.tabs.length
        const i = key === '9' ? n - 1 : Number(key) - 1
        if (state.tabs[i]) browser.activateTab(state.tabs[i].id)
        return
      }
      if ((key === '+' || key === '=') && !shift) {
        e.preventDefault()
        if (activeId) browser.stepZoom(activeId, 1)
        return
      }
      if (key === '-' && !shift) {
        e.preventDefault()
        if (activeId) browser.stepZoom(activeId, -1)
        return
      }
      if (key === '0' && !shift) {
        e.preventDefault()
        if (activeId) browser.setZoom(activeId, 1)
        return
      }
      return
    }

    if (e.altKey && !mod) {
      if (key === 'ArrowLeft') {
        e.preventDefault()
        if (activeId) browser.goBack(activeId)
      } else if (key === 'ArrowRight') {
        e.preventDefault()
        if (activeId) browser.goForward(activeId)
      } else if (key === 't') {
        e.preventDefault()
        newTab()
      } else if (key === 'w') {
        e.preventDefault()
        if (activeId) browser.closeTab(activeId)
      } else if (key === 'd' || key === 'D') {
        e.preventDefault()
        focusAddress()
      } else if (/^[1-9]$/.test(key)) {
        e.preventDefault()
        const n = state.tabs.length
        const i = key === '9' ? n - 1 : Number(key) - 1
        if (state.tabs[i]) browser.activateTab(state.tabs[i].id)
      }
      return
    }

    if (key === 'F5') {
      e.preventDefault()
      if (activeId) browser.reload(activeId)
      return
    }
    if (key === 'F6') {
      e.preventDefault()
      focusAddress()
      return
    }
    if (key === 'Escape' && !typing) {
      if (activeTab?.loading && activeId) {
        e.preventDefault()
        browser.stop(activeId)
      }
    }
  })

  return (
    <GlassSurfaceProvider surface={settings.surface}>
      <div className="relative isolate h-full overflow-hidden bg-cream-100">
        <Wallpaper id={settings.wallpaper} />
        <div className="relative z-10 flex h-full flex-col">
          <Chrome
            tabs={state.tabs}
            activeTab={activeTab}
            settings={settings}
            history={data.history}
            bookmarks={data.bookmarks}
            dial={data.dial}
            focusRequest={focusRequest}
            onActivate={browser.activateTab}
            onCloseTab={browser.closeTab}
            onNewTab={newTab}
            onBack={() => activeId && browser.goBack(activeId)}
            onForward={() => activeId && browser.goForward(activeId)}
            onReload={() => {
              if (!activeId) return
              const exact = browser.reload(activeId)
              if (exact === false) toast('已重新载入最近已知的网址', { description: '页面内跳转后的地址读不到，只能回到跳转前的地址。' })
            }}
            onStop={() => activeId && browser.stop(activeId)}
            onHome={() => open('start')}
            onNavigate={(input) => (activeId ? browser.navigate(activeId, input) : false)}
            onOpenExternal={openExternal}
            onCopyUrl={copyUrl}
            onToggleBookmark={(u) => {
              const was = data.isBookmarked(u)
              data.toggleBookmark(u)
              toast(was ? '已取消收藏' : '已加入书签', { description: hostOf(u) })
            }}
            onOpen={open}
            onNewWindow={() => window.open(location.href, '_blank', 'noopener')}
            onToggleShelf={toggleShelf}
            onZoom={(z) => activeId && browser.setZoom(activeId, z)}
            onRemoveBookmark={data.removeBookmark}
          />
          <PageArea
            tabs={state.tabs}
            activeTab={activeTab}
            data={data}
            registerFrame={browser.registerFrame}
            onFrameLoad={browser.onFrameLoad}
            onNavigate={(input) => (activeId ? browser.navigate(activeId, input) : false)}
            onOpenExternal={openExternal}
            onCopyUrl={copyUrl}
            onForceEmbed={() => activeId && browser.forceEmbed(activeId)}
            onReload={() => activeId && browser.reload(activeId)}
            onHome={() => open('start')}
            onOpen={open}
            onAllowHost={(h) => {
              data.allowHost(h)
              toast(`以后不再提醒 ${h}`, { description: '可以在设置里恢复。' })
              if (activeId) browser.forceEmbed(activeId)
            }}
            onNewTab={(u) => browser.newTab({ url: u })}
            toast={toast}
          />
        </div>
        <GlassToaster labels={{ less: '收起', clear: '全部清除' }} title="Lynne" aria-label="通知" shortcut={null} side="top" align="end" className="mt-40" />
      </div>
    </GlassSurfaceProvider>
  )
}
