import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { createInputController } from '@ui-sdk/react/input'
import { Bookmark, Globe, History, Lock, LockOpen, Search, ExternalLink, Plus } from 'lucide-react'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { engineById, displayUrl, looksLikeUrl, parseAddressInput, titleForUrl } from '@/lib/url'
import type { Bookmark as BookmarkT, DialItem, HistoryItem, Settings } from '@/lib/types'
import { currentUrl, type Tab } from '@/state/browser'
import { SiteAvatar } from './SiteAvatar'

export interface Suggestion {
  key: string
  kind: 'search' | 'url' | 'history' | 'bookmark' | 'dial'
  label: string
  detail?: string
  url: string
  icon: ReactNode
  avatarUrl?: string | null
}

interface Props {
  tab: Tab | null
  settings: Settings
  history: HistoryItem[]
  bookmarks: BookmarkT[]
  dial: DialItem[]
  /** 改变这个数字会让地址栏获得焦点并全选 */
  focusRequest: number
  onNavigate: (input: string) => boolean
  onOpenExternal: (url: string) => void
  className?: string
}

const MAX_ROWS = 9

/** 地址栏：Liquid Glass UI 的 GlassInput，加一份磨砂的建议列表。 */
export function AddressBar({ tab, settings, history, bookmarks, dial, focusRequest, onNavigate, onOpenExternal, className = '' }: Props) {
  const controller = useMemo(() => createInputController(), [])
  const wrapRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState(0)
  const url = tab ? currentUrl(tab) : null
  const isWeb = tab?.kind === 'web'
  const editing = draft !== null
  const engine = engineById(settings.engineId, { name: settings.customEngineName, url: settings.customEngineUrl })

  const shown = editing ? draft : isWeb ? displayUrl(url) : ''

  useEffect(() => {
    if (!focusRequest) return
    controller.focus()
    requestAnimationFrame(() => {
      const input = wrapRef.current?.querySelector('input')
      input?.select()
    })
  }, [focusRequest, controller])

  const suggestions = useMemo<Suggestion[]>(() => {
    const q = (draft ?? '').trim()
    const lower = q.toLowerCase()
    const seen = new Set<string>()
    const push = (s: Suggestion) => {
      if (seen.has(s.url) || out.length >= MAX_ROWS) return
      seen.add(s.url)
      out.push(s)
    }
    const out: Suggestion[] = []
    if (q) {
      const parsed = parseAddressInput(q, engine)
      if (parsed?.type === 'search') {
        push({ key: 'search', kind: 'search', label: `用${engine.name}搜索`, detail: q, url: parsed.url, icon: <Search className="size-4" /> })
      }
      if (looksLikeUrl(q)) {
        const u = parseAddressInput(q, engine)
        if (u?.type === 'url') push({ key: 'url', kind: 'url', label: q, detail: '打开网址', url: u.url, icon: <Globe className="size-4" /> })
      }
      history.filter((h) => h.url.includes(lower) || h.title.toLowerCase().includes(lower)).slice(0, 6).forEach((h) =>
        push({ key: 'h' + h.id, kind: 'history', label: titleForUrl(h.url), detail: displayUrl(h.url), url: h.url, icon: <History className="size-4" />, avatarUrl: h.url }),
      )
      bookmarks.filter((b) => b.title.toLowerCase().includes(lower) || b.url.includes(lower)).slice(0, 4).forEach((b) =>
        push({ key: 'b' + b.id, kind: 'bookmark', label: b.title, detail: displayUrl(b.url), url: b.url, icon: <Bookmark className="size-4" />, avatarUrl: b.url }),
      )
      dial.filter((d) => d.title.toLowerCase().includes(lower) || d.url.includes(lower)).slice(0, 4).forEach((d) =>
        push({ key: 'd' + d.id, kind: 'dial', label: d.title, detail: displayUrl(d.url), url: d.url, icon: <Plus className="size-4" />, avatarUrl: d.url }),
      )
    } else {
      history.slice(0, 6).forEach((h) =>
        push({ key: 'h' + h.id, kind: 'history', label: titleForUrl(h.url), detail: displayUrl(h.url), url: h.url, icon: <History className="size-4" />, avatarUrl: h.url }),
      )
      dial.slice(0, 4).forEach((d) => push({ key: 'd' + d.id, kind: 'dial', label: d.title, detail: displayUrl(d.url), url: d.url, icon: <Plus className="size-4" />, avatarUrl: d.url }))
    }
    return out
  }, [draft, engine, history, bookmarks, dial])

  useEffect(() => setSel(0), [draft])

  const commit = (input: string) => {
    setOpen(false)
    setDraft(null)
    ;(wrapRef.current?.querySelector('input') as HTMLInputElement | null)?.blur()
    onNavigate(input)
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && suggestions.length) {
      e.preventDefault()
      setOpen(true)
      setSel((s) => (s + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp' && suggestions.length) {
      e.preventDefault()
      setOpen(true)
      setSel((s) => (s - 1 + suggestions.length) % suggestions.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const picked = open ? suggestions[sel] : undefined
      if (picked) commit(picked.url)
      else commit(draft ?? '')
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      setDraft(null)
      ;(e.target as HTMLInputElement).blur()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  const secure = url?.startsWith('https://')
  const start = isWeb && !editing ? (
    secure ? <Lock className="size-4" aria-label="安全连接" /> : <LockOpen className="size-4" aria-label="未加密的连接" />
  ) : (
    <Search className="size-4" />
  )

  return (
    <div ref={wrapRef} className={`relative min-w-0 ${className}`}>
      <GlassInput
        size="lg"
        aria-label="地址栏"
        title="搜索或输入网址"
        controller={controller}
        value={shown}
        placeholder={`用${engine.name}搜索，或输入网址`}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        inputClassName="font-mono text-[15px] text-ink-900 placeholder:font-sans placeholder:text-ink-400"
        className="w-full"
        start={start}
        end={
          isWeb && url ? (
            <button
              type="button"
              aria-label="在新窗口打开"
              title="在新窗口打开"
              onClick={() => onOpenExternal(url)}
              className="flex size-7 items-center justify-center rounded-full text-ink-500 hover:bg-black/5 hover:text-ink-900"
            >
              <ExternalLink className="size-4" />
            </button>
          ) : undefined
        }
        onFocus={() => {
          setDraft(isWeb ? url ?? '' : '')
          setOpen(true)
          requestAnimationFrame(() => wrapRef.current?.querySelector('input')?.select())
        }}
        onBlur={() =>
          window.setTimeout(() => {
            setOpen(false)
            setDraft(null)
          }, 120)
        }
        onValueChange={(v) => {
          setDraft(v)
          setOpen(true)
        }}
        onKeyDown={onKeyDown}
      />
      {open && suggestions.length > 0 && (
        <ul role="listbox" aria-label="建议" className="frost-panel absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl p-2">
          {suggestions.map((s, i) => (
            <li key={s.key} role="option" aria-selected={i === sel}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setSel(i)}
                onClick={() => commit(s.url)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${i === sel ? 'bg-peach-100 text-ink-900' : 'text-ink-700'}`}
              >
                {s.avatarUrl ? <SiteAvatar url={s.avatarUrl} size={22} /> : <span className="flex size-6 items-center justify-center text-ink-400">{s.icon}</span>}
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                {s.detail && <span className="shrink-0 truncate font-mono text-xs text-ink-400">{s.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
