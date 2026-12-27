import { ExternalLink, Star, X } from 'lucide-react'
import { displayUrl } from '@/lib/url'
import type { LynneData } from '@/state/useLynneData'
import { PageHeading } from '../LynneLogo'
import { SiteAvatar } from '../SiteAvatar'

interface Props {
  data: LynneData
  onOpenUrl: (url: string) => boolean
}

export function BookmarksPage({ data, onOpenUrl }: Props) {
  const { bookmarks } = data
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8">
      <PageHeading eyebrow="Lynne" title="书签">
        <span className="text-sm text-ink-400">{bookmarks.length} 个书签</span>
      </PageHeading>
      <p className="mb-4 text-sm text-ink-500">
        打开一个网页后，点地址栏右边的 <Star className="inline size-3.5 fill-current text-peach-400" />（或按 Ctrl+D）就能把它收进来。书签会显示在工具栏下方的书签栏里。
      </p>
      <div className="frost-panel rounded-2xl p-2">
        {bookmarks.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-400">还没有书签</p>}
        <ul>
          {bookmarks.map((b) => (
            <li key={b.id}>
              <div className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-white/50">
                <SiteAvatar url={b.url} size={28} />
                <button type="button" onClick={() => onOpenUrl(b.url)} className="min-w-0 flex-1 text-left" title={b.url}>
                  <span className="block truncate text-sm text-ink-900">{b.title}</span>
                  <span className="block truncate font-mono text-xs text-ink-400">{displayUrl(b.url)}</span>
                </button>
                <button type="button" aria-label="在新窗口打开" title="在新窗口打开" className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-400 opacity-60 hover:bg-black/5 hover:text-ink-900" onClick={() => window.open(b.url, '_blank', 'noopener,noreferrer')}>
                  <ExternalLink className="size-4" />
                </button>
                <button type="button" aria-label={`移除书签 ${b.title}`} title="移除书签" className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-400 opacity-60 hover:bg-peach-100 hover:text-peach-500" onClick={() => data.removeBookmark(b.id)}>
                  <X className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
