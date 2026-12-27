import { ArrowLeft, ArrowRight, Home, Plus, RotateCw, Square, Star, X } from 'lucide-react'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator } from '@/components/liquid-glass'
import type { Bookmark, DialItem, HistoryItem, Settings } from '@/lib/types'
import { displayUrl } from '@/lib/url'
import { canGoBack, canGoForward, currentUrl, type Tab } from '@/state/browser'
import { AddressBar } from './AddressBar'
import { LynneLogo } from './LynneLogo'
import { LynneMenu } from './LynneMenu'
import { SiteAvatar } from './SiteAvatar'
import { TabStrip } from './TabStrip'

interface Props {
  tabs: Tab[]
  activeTab: Tab | null
  settings: Settings
  history: HistoryItem[]
  bookmarks: Bookmark[]
  dial: DialItem[]
  onRemoveBookmark: (id: string) => void
  focusRequest: number
  onActivate: (id: string) => void
  onCloseTab: (id: string) => void
  onNewTab: () => void
  onBack: () => void
  onForward: () => void
  onReload: () => void
  onStop: () => void
  onHome: () => void
  onNavigate: (input: string) => boolean
  onOpenExternal: (url: string) => void
  onCopyUrl: (url: string) => void
  onToggleBookmark: (url: string) => void
  onOpen: (kind: 'start' | 'history' | 'bookmarks' | 'settings' | 'about') => void
  onNewWindow: () => void
  onToggleShelf: () => void
  onZoom: (zoom: number) => void
}

/** 顶部的"浏览器外框"：标签页条、工具栏、书签栏。 */
export function Chrome(props: Props) {
  const { tabs, activeTab, settings } = props
  const url = activeTab ? currentUrl(activeTab) : null
  const isWeb = activeTab?.kind === 'web'
  const loading = !!activeTab?.loading
  const bookmarked = !!url && props.bookmarks.some((b) => b.url === url)
  const backOk = !!activeTab && canGoBack(activeTab)
  const forwardOk = !!activeTab && canGoForward(activeTab)

  return (
    <header className="relative z-30 flex shrink-0 flex-col gap-2 px-3 pt-3 sm:px-5 sm:pt-4">
      {/* 第一行：标志 + 标签页 + 新建 */}
      <div className="flex items-center gap-2">
        <div className="flex shrink-0 items-center gap-2 pr-1 pl-1 select-none" aria-label="Lynne">
          <LynneLogo size={30} />
          <span className="hidden font-display text-xl text-ink-700 italic md:inline">Lynne</span>
        </div>
        <TabStrip tabs={tabs} activeId={activeTab?.id ?? null} onActivate={props.onActivate} onClose={props.onCloseTab} />
        <GlassButton size="md" aria-label="新标签页" title="新标签页 (Ctrl+T)" className="w-10 shrink-0 !px-0" onClick={props.onNewTab}>
          <Plus />
        </GlassButton>
      </div>

      {/* 第二行：导航 + 地址栏 + 收藏 + 菜单（48px 的一行） */}
      <div className="flex flex-wrap items-center gap-2">
        <GlassButtonGroup aria-label="页面导航" size="lg" className="shrink-0">
          <GlassButtonGroupItem aria-label="后退" title="后退 (Alt+←)" className="px-0" disabled={!backOk} onClick={props.onBack}>
            <ArrowLeft />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem aria-label="前进" title="前进 (Alt+→)" className="px-0" disabled={!forwardOk} onClick={props.onForward}>
            <ArrowRight />
          </GlassButtonGroupItem>
          {loading ? (
            <GlassButtonGroupItem aria-label="停止载入" title="停止载入 (Esc)" className="px-0" onClick={props.onStop}>
              <Square className="size-4 fill-current" />
            </GlassButtonGroupItem>
          ) : (
            <GlassButtonGroupItem aria-label="重新载入" title="重新载入 (F5)" className="px-0" disabled={!isWeb} onClick={props.onReload}>
              <RotateCw />
            </GlassButtonGroupItem>
          )}
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem aria-label="主页" title="主页" className="px-0" onClick={props.onHome}>
            <Home />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <AddressBar
          tab={activeTab}
          settings={settings}
          history={props.history}
          bookmarks={props.bookmarks}
          dial={props.dial}
          focusRequest={props.focusRequest}
          onNavigate={props.onNavigate}
          onOpenExternal={props.onOpenExternal}
          /* 窄屏时地址栏独占第二行，导航、收藏、菜单留在第一行 */
          className="order-4 basis-full sm:order-2 sm:basis-auto min-w-0 flex-1"
        />
        <GlassButton
          size="lg"
          aria-label={bookmarked ? '取消收藏' : '收藏此页'}
          title={bookmarked ? '取消收藏 (Ctrl+D)' : '收藏此页 (Ctrl+D)'}
          className="order-2 w-12 shrink-0 !px-0 sm:order-3"
          material={bookmarked ? 'tinted' : 'clear'}
          disabled={!isWeb || !url}
          onClick={() => url && props.onToggleBookmark(url)}
        >
          <Star className={bookmarked ? 'fill-current' : ''} />
        </GlassButton>
        <div className="order-3 shrink-0 sm:order-4">
        <LynneMenu
          tab={activeTab}
          shelfShown={settings.showShelf}
          onNewTab={props.onNewTab}
          onNewWindow={props.onNewWindow}
          onOpen={props.onOpen}
          onHome={props.onHome}
          onOpenExternal={props.onOpenExternal}
          onCopyUrl={props.onCopyUrl}
          onZoom={props.onZoom}
          onToggleShelf={props.onToggleShelf}
        />
        </div>
      </div>

      {/* 第三行：书签栏 */}
      {settings.showShelf && props.bookmarks.length > 0 && (
        <div className="flex items-center gap-2">
          <GlassButtonGroup aria-label="书签栏" size="sm" className="max-w-full overflow-x-auto">
            {props.bookmarks.slice(0, 12).map((b) => (
              <GlassButtonGroupItem key={b.id} title={`${b.title} — ${displayUrl(b.url)}`} className="max-w-[160px] gap-1.5" onClick={() => props.onNavigate(b.url)}>
                <SiteAvatar url={b.url} size={18} rounded="rounded-md" />
                <span className="truncate">{b.title}</span>
                <span
                  role="button"
                  aria-label={`移除书签 ${b.title}`}
                  className="-mr-1 ml-0.5 flex size-5 items-center justify-center rounded-full opacity-50 hover:bg-black/10 hover:opacity-100"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    props.onRemoveBookmark(b.id)
                  }}
                >
                  <X className="size-3.5" />
                </span>
              </GlassButtonGroupItem>
            ))}
          </GlassButtonGroup>
        </div>
      )}
    </header>
  )
}
