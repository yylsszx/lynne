import { useEffect, useRef } from 'react'
import { ExternalLink, RotateCw, ShieldAlert, ShieldOff } from 'lucide-react'
import { GlassButton } from '@/components/liquid-glass'
import { displayUrl, hostOf } from '@/lib/url'
import { currentUrl, type Tab } from '@/state/browser'
import { AboutPage } from './pages/AboutPage'
import { BookmarksPage } from './pages/BookmarksPage'
import { HistoryPage } from './pages/HistoryPage'
import { SettingsPage } from './pages/SettingsPage'
import { StartPage } from './pages/StartPage'
import type { LynneData } from '@/state/useLynneData'

/** 网页都在沙箱里：可以跑脚本、用表单、开弹窗，但不能把顶层的 Lynne 带走（没有 allow-top-navigation） */
const SANDBOX = [
  'allow-forms',
  'allow-modals',
  'allow-popups',
  'allow-popups-to-escape-sandbox',
  'allow-pointer-lock',
  'allow-presentation',
  'allow-same-origin',
  'allow-scripts',
  'allow-downloads',
  'allow-storage-access-by-user-activation',
].join(' ')
const ALLOW = 'fullscreen; clipboard-read; clipboard-write; autoplay'

interface Props {
  tabs: Tab[]
  activeTab: Tab | null
  data: LynneData
  registerFrame: (id: string, el: HTMLIFrameElement | null) => void
  onFrameLoad: (id: string) => void
  onNavigate: (input: string) => boolean
  onOpenExternal: (url: string) => void
  onCopyUrl: (url: string) => void
  onForceEmbed: () => void
  onReload: () => void
  onHome: () => void
  onOpen: (kind: 'start' | 'history' | 'bookmarks' | 'settings' | 'about') => void
  onAllowHost: (host: string) => void
  onNewTab: (url?: string) => void
  toast: (message: string, opts?: { description?: string; action?: { label: string; onAction?: () => void } }) => unknown
}

function WebFrame({ tab, active, register, onLoad }: { tab: Tab; active: boolean; register: Props['registerFrame']; onLoad: Props['onFrameLoad'] }) {
  const ref = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    register(tab.id, ref.current)
    return () => register(tab.id, null)
  }, [tab.id, tab.frameKey, register])
  const zoom = tab.zoom
  return (
    <div className="absolute inset-0 overflow-hidden bg-white" hidden={!active || tab.blocked || tab.stopped}>
      <iframe
        ref={ref}
        key={tab.frameKey}
        src={tab.initialUrl ?? undefined}
        sandbox={SANDBOX}
        allow={ALLOW}
        referrerPolicy="no-referrer"
        title={hostOf(currentUrl(tab)) || '网页'}
        onLoad={() => onLoad(tab.id)}
        className="block border-0 bg-white"
        style={{
          width: `${100 / zoom}%`,
          height: `${100 / zoom}%`,
          transform: zoom !== 1 ? `scale(${zoom})` : undefined,
          transformOrigin: '0 0',
        }}
      />
    </div>
  )
}

export function PageArea(props: Props) {
  const { tabs, activeTab, data } = props
  const kind = activeTab?.kind ?? 'start'
  const showPaper = kind === 'web'
  const url = activeTab ? currentUrl(activeTab) : null

  return (
    <main className={`relative z-10 min-h-0 flex-1 pt-2 pr-3 pb-3 sm:pr-5 sm:pb-5 ${showPaper ? '' : 'pl-3 sm:pl-5'}`}>
      <div className={`relative h-full w-full overflow-hidden ${showPaper ? 'page-frame rounded-2xl' : ''}`}>
        {tabs
          .filter((t) => t.kind === 'web')
          .map((t) => (
            <WebFrame key={t.id} tab={t} active={t.id === activeTab?.id} register={props.registerFrame} onLoad={props.onFrameLoad} />
          ))}

        {activeTab?.blocked && url && (
          <div className="absolute inset-0 flex items-center justify-center bg-cream-50 p-6">
            <div className="frost-panel max-w-md rounded-3xl p-8 text-center">
              <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-peach-100 text-peach-500">
                <ShieldAlert className="size-8" />
              </div>
              <h2 className="mt-5 font-display text-2xl text-ink-900 italic">这个网站不愿意被嵌在别的页面里</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-500">
                <span className="font-mono text-ink-700">{hostOf(url)}</span> 通过响应头禁止了被嵌入显示（X-Frame-Options / frame-ancestors），
                这是网站自己的选择。Lynne 的内置代理可以绕开这个限制（在设置里确认它开着）；
                也可以在一个新的窗口里打开，或者告诉 Lynne 以后不要再提醒。
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <GlassButton size="lg" material="tinted" className="bg-peach-400 text-white" icon={<ExternalLink />} onClick={() => props.onOpenExternal(url)}>
                  在新窗口打开
                </GlassButton>
                <GlassButton size="lg" onClick={props.onForceEmbed}>用内置代理打开</GlassButton>
                <GlassButton size="lg" onClick={() => props.onCopyUrl(url)}>复制网址</GlassButton>
              </div>
              <button
                type="button"
                className="mt-5 text-xs text-ink-400 underline decoration-dotted underline-offset-4 hover:text-ink-700"
                onClick={() => props.onAllowHost(hostOf(url))}
              >
                不再提醒 {hostOf(url)}
              </button>
            </div>
          </div>
        )}

        {activeTab?.stopped && (
          <div className="absolute inset-0 flex items-center justify-center bg-cream-50 p-6">
            <div className="flex flex-col items-center gap-3 text-center">
              <ShieldOff className="size-8 text-ink-400" />
              <p className="font-display text-xl text-ink-700 italic">已停止载入</p>
              <p className="text-sm text-ink-500">{url ? displayUrl(url) : ''}</p>
              <GlassButton size="lg" icon={<RotateCw />} onClick={props.onReload}>
                重新载入
              </GlassButton>
            </div>
          </div>
        )}

        {activeTab?.loading && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden" aria-hidden="true">
            <div className="loading-bar h-full w-1/3 rounded-full bg-peach-400" />
          </div>
        )}

        {kind !== 'web' && (
          <div className="absolute inset-0 overflow-y-auto">
            {kind === 'start' && (
              <StartPage
                data={data}
                onNavigate={(input) => {
                  if (activeTab) return props.onNavigate(input)
                  props.onNewTab(input)
                  return false
                }}
                onOpen={(k) => props.onOpen(k)}
                toast={props.toast}
              />
            )}
            {kind === 'history' && (
              <HistoryPage
                data={data}
                onOpenUrl={(u) => {
                  if (activeTab) return props.onNavigate(u)
                  props.onNewTab(u)
                  return false
                }}
                onNewTab={(u) => {
                  props.onNewTab(u)
                }}
              />
            )}
            {kind === 'bookmarks' && <BookmarksPage
                data={data}
                onOpenUrl={(u) => {
                  if (activeTab) return props.onNavigate(u)
                  props.onNewTab(u)
                  return false
                }}
              />}
            {kind === 'settings' && <SettingsPage data={data} toast={props.toast} onHome={props.onHome} />}
            {kind === 'about' && <AboutPage onOpen={props.onOpen} />}
          </div>
        )}
      </div>
    </main>
  )
}
