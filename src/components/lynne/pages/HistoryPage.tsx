import { useMemo, useState } from 'react'
import { ExternalLink, Search, Trash2, X } from 'lucide-react'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { displayUrl, titleForUrl } from '@/lib/url'
import type { HistoryItem } from '@/lib/types'
import type { LynneData } from '@/state/useLynneData'
import { PageHeading } from '../LynneLogo'
import { SiteAvatar } from '../SiteAvatar'

interface Props {
  data: LynneData
  onOpenUrl: (url: string) => boolean
  onNewTab: (url: string) => void
}

function dayLabel(at: number, now: Date): string {
  const d = new Date(at)
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000)
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1} 月 ${d.getDate()} 日`
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`
}

const timeLabel = (at: number) => new Date(at).toTimeString().slice(0, 5)

export function HistoryPage({ data, onOpenUrl, onNewTab }: Props) {
  const { history } = data
  const [q, setQ] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  const groups = useMemo(() => {
    const lower = q.trim().toLowerCase()
    const now = new Date()
    const out: { label: string; items: HistoryItem[] }[] = []
    for (const h of history) {
      if (lower && !h.url.toLowerCase().includes(lower) && !h.title.toLowerCase().includes(lower)) continue
      const label = dayLabel(h.at, now)
      const last = out[out.length - 1]
      if (last && last.label === label) last.items.push(h)
      else out.push({ label, items: [h] })
    }
    return out
  }, [history, q])

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8">
      <PageHeading eyebrow="Lynne" title="历史记录">
        <GlassButton size="sm" material="tinted" className="bg-cream-100 text-ink-700" icon={<Trash2 />} disabled={history.length === 0} onClick={() => setConfirmClear(true)}>
          清空历史记录
        </GlassButton>
      </PageHeading>

      <GlassInput size="lg" aria-label="搜索历史记录" className="w-full" value={q} onValueChange={(v) => setQ(v)} placeholder="搜索历史记录" autoComplete="off" start={<Search />} />

      <div className="frost-panel mt-4 rounded-2xl p-2">
        {groups.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-400">{q ? '没有匹配的记录' : '还没有历史记录'}</p>}
        {groups.map((g) => (
          <section key={g.label}>
            <h2 className="px-3 pt-3 pb-1 font-display text-xs tracking-[0.3em] text-ink-400 uppercase">{g.label}</h2>
            <ul>
              {g.items.map((h) => (
                <li key={h.id}>
                  <div className="group flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-white/50">
                    <SiteAvatar url={h.url} size={24} />
                    <button type="button" onClick={() => onOpenUrl(h.url)} className="min-w-0 flex-1 text-left" title={h.url}>
                      <span className="block truncate text-sm text-ink-900">{titleForUrl(h.url)}</span>
                      <span className="block truncate font-mono text-xs text-ink-400">{displayUrl(h.url)}</span>
                    </button>
                    <span className="shrink-0 font-mono text-xs text-ink-400">{timeLabel(h.at)}</span>
                    <button type="button" aria-label="在新标签页打开" title="在新标签页打开" className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-400 opacity-60 hover:bg-black/5 hover:text-ink-900" onClick={() => onNewTab(h.url)}>
                      <ExternalLink className="size-4" />
                    </button>
                    <button type="button" aria-label="删除这条记录" title="删除" className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-400 opacity-60 hover:bg-peach-100 hover:text-peach-500" onClick={() => data.removeHistory(h.id)}>
                      <X className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <GlassDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <GlassDialogContent>
          <GlassDialogTitle>清空全部历史记录？</GlassDialogTitle>
          <GlassDialogDescription>共 {history.length} 条记录会被删除，这个操作不能撤销。</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose
              variant="destructive"
              onClick={() => {
                data.clearHistory()
              }}
            >
              清空
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}
