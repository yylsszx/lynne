import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowRight, Check, History, Pencil, Plus, Search, X } from 'lucide-react'
import { GlassCard, GlassCounter } from '@/components/liquid-glass'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { SEARCH_ENGINES, displayUrl, engineById, hostOf, parseAddressInput, toUrl } from '@/lib/url'
import type { LynneData } from '@/state/useLynneData'
import { SiteAvatar } from '../SiteAvatar'

interface Props {
  data: LynneData
  onNavigate: (input: string) => boolean
  onOpen: (kind: 'start' | 'history' | 'bookmarks' | 'settings' | 'about') => void
  toast: (message: string, opts?: { description?: string }) => unknown
}

function greeting(hour: number): string {
  if (hour < 5) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 13) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="font-display text-xs tracking-[0.3em] text-ink-400 uppercase">{children}</p>
}

/** 开始页：问候、时钟、搜索、快捷方式、最近访问。直接铺在壁纸上，玻璃卡片折到的是壁纸本身。 */
export function StartPage({ data, onNavigate, onOpen, toast }: Props) {
  const { settings, dial, history } = data
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(t)
  }, [])

  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')

  const engine = useMemo(() => engineById(settings.engineId, { name: settings.customEngineName, url: settings.customEngineUrl }), [settings])
  const customEngine = settings.engineId === 'custom' ? engine : null
  const engineList = [...SEARCH_ENGINES, ...(customEngine ? [customEngine] : [])]

  const submit = (raw: string) => {
    if (!raw.trim()) return
    onNavigate(raw)
    setQuery('')
  }

  const dateLine = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 · ${WEEKDAYS[now.getDay()]}`

  const addDial = () => {
    const u = toUrl(url)
    if (!u) {
      toast('网址看起来不对', { description: '填一个类似 example.com 的地址' })
      return
    }
    const title = name.trim() || hostOf(u).replace(/^www\./, '') || displayUrl(u)
    data.addDial(title, u)
    toast(`已添加「${title}」`)
    setName('')
    setUrl('')
    setDialogOpen(false)
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col items-center gap-9 px-5 py-10 sm:py-14">
      <header className="text-center">
        <SectionLabel>{dateLine}</SectionLabel>
        <h1 className="mt-2 font-display text-4xl text-ink-900 sm:text-5xl">{greeting(now.getHours())}，今天想看点什么？</h1>
        <div className="mt-3 flex items-center justify-center font-display text-5xl text-ink-700 tabular-nums sm:text-6xl">
          <GlassCounter value={now.getHours()} format={{ minimumIntegerDigits: 2 }} />
          <span className="mx-1 text-peach-400">:</span>
          <GlassCounter value={now.getMinutes()} format={{ minimumIntegerDigits: 2 }} />
        </div>
      </header>

      <div className="relative z-10 flex w-full max-w-2xl items-center gap-2">
        <GlassInput
          size="lg"
          aria-label="搜索或输入网址"
          className="min-w-0 flex-1"
          value={query}
          onValueChange={(v) => setQuery(v)}
          placeholder={`用${engine.name}搜索，或输入网址`}
          autoComplete="off"
          start={<Search />}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              submit(query)
            }
          }}
        />
        <GlassMenu>
          <GlassMenuTrigger aria-label={`搜索引擎：${engine.name}，点击更换`} className="gap-1.5">
            {engine.name}
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="opacity-60">
              <path d="M1 3 L5 7 L9 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </GlassMenuTrigger>
          <GlassMenuContent align="end">
            {engineList.map((e) => (
              <GlassMenuItem key={e.id} onSelect={() => data.setSettings((s) => ({ ...s, engineId: e.id }))}>
                <span className={`size-4 text-peach-500 ${settings.engineId === e.id ? '' : 'opacity-0'}`}>
                  <Check />
                </span>
                {e.name}
              </GlassMenuItem>
            ))}
            <GlassMenuItem onSelect={() => onOpen('settings')}>自定义搜索引擎…</GlassMenuItem>
          </GlassMenuContent>
        </GlassMenu>
      </div>

      <section className="w-full">
        <div className="mb-3 flex items-center justify-between">
          <SectionLabel>快捷方式</SectionLabel>
          <GlassButton size="sm" className="gap-1.5" onClick={() => setEditing((e) => !e)}>
            {editing ? <Check /> : <Pencil />}
            {editing ? '完成' : '编辑'}
          </GlassButton>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {dial.map((item) => (
            <GlassCard
              key={item.id}
              role="button"
              tabIndex={0}
              aria-label={`打开 ${item.title}`}
              onClick={() => {
                if (!editing) onNavigate(item.url)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onNavigate(item.url)
                }
              }}
              className="cursor-pointer p-4 text-center outline-none focus-visible:ring-2 focus-visible:ring-peach-400"
            >
              <SiteAvatar url={item.url} size={44} rounded="rounded-xl" className="mx-auto" />
              <p className="mt-3 truncate text-sm font-medium text-ink-900">{item.title}</p>
              <p className="truncate text-xs text-ink-400">{hostOf(item.url).replace(/^www\./, '')}</p>
              {editing && (
                <button
                  type="button"
                  aria-label={`移除 ${item.title}`}
                  className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-cream-100 text-ink-500 shadow-md ring-1 ring-black/10 hover:bg-peach-100 hover:text-peach-500"
                  onClick={(e) => {
                    e.stopPropagation()
                    data.removeDial(item.id)
                  }}
                >
                  <X className="size-3.5" />
                </button>
              )}
            </GlassCard>
          ))}
          {editing && (
            <GlassCard className="flex cursor-pointer flex-col items-center justify-center gap-2 p-4 text-ink-400" role="button" tabIndex={0} onClick={() => setDialogOpen(true)}>
              <span className="flex size-11 items-center justify-center rounded-xl border border-dashed border-ink-300">
                <Plus />
              </span>
              <span className="text-sm">添加</span>
            </GlassCard>
          )}
        </div>
      </section>

      {history.length > 0 && (
        <section className="w-full">
          <div className="mb-3 flex items-center justify-between">
            <SectionLabel>最近访问</SectionLabel>
            <button type="button" onClick={() => onOpen('history')} className="flex items-center gap-1 text-xs text-ink-500 hover:text-ink-900">
              <History className="size-3.5" />
              全部历史
              <ArrowRight className="size-3.5" />
            </button>
          </div>
          <ul className="frost-panel grid grid-cols-1 divide-y divide-ink-900/5 rounded-2xl sm:grid-cols-2">
            {history.slice(0, 6).map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => onNavigate(h.url)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/50">
                  <SiteAvatar url={h.url} size={24} />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink-700">{h.title}</span>
                  <span className="truncate font-mono text-xs text-ink-400">{displayUrl(h.url)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <GlassDialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <GlassDialogContent>
          <GlassDialogTitle>添加快捷方式</GlassDialogTitle>
          <GlassDialogDescription>它会出现在开始页的格子里。</GlassDialogDescription>
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-sm text-ink-700">
              名称
              <GlassInput value={name} onValueChange={(v) => setName(v)} placeholder="例如：豆瓣" className="w-full" autoComplete="off" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm text-ink-700">
              网址
              <GlassInput value={url} onValueChange={(v) => setUrl(v)} placeholder="example.com" className="w-full" autoComplete="off" />
            </label>
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassButton material="tinted" className="bg-peach-400 text-white" onClick={addDial}>
              添加
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* 地址栏解析的一个小提示：输入像网址的文字时，提示会直接打开它 */}
      {query.trim() && parseAddressInput(query, engine)?.type === 'url' && (
        <p className="sr-only" aria-live="polite">
          按回车将打开这个网址
        </p>
      )}
    </div>
  )
}
