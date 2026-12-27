import { X } from 'lucide-react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { GlassLens } from '@/components/liquid-glass/glass-lens'
import { GlassLayer } from '@/components/liquid-glass/glass-layer'
import { useGlassSurface, type GlassSurface } from '@/components/liquid-glass/glass-surface'
import { titleForUrl } from '@/lib/url'
import { currentUrl, type Tab } from '@/state/browser'
import { SiteAvatar } from './SiteAvatar'

/** The lens takes the light of a press, not the track under it. */
const TRACK = { pointerLight: false }

export const INTERNAL_TITLES: Record<Exclude<Tab['kind'], 'web'>, string> = {
  start: '新标签页',
  history: '历史记录',
  bookmarks: '书签',
  settings: '设置',
  about: '关于 Lynne',
}

export function tabTitle(tab: Tab): string {
  if (tab.kind === 'web') return tab.title?.trim() || titleForUrl(currentUrl(tab))
  return INTERNAL_TITLES[tab.kind]
}

interface Props {
  tabs: Tab[]
  activeId: string | null
  surface?: GlassSurface
  onActivate: (id: string) => void
  onClose: (id: string) => void
}

/**
 * 标签页条：Liquid Glass UI 的 GlassLens 加在自己的标签标记上（官方文档的 "Your own markup" 用法）。
 * 选中的标签下面有一块平的高亮，切换时透镜从旧标签滑过去，途中把经过的文字折弯、放大。
 */
export function TabStrip({ tabs, activeId, surface, onActivate, onClose }: Props) {
  const glass = useGlassSurface(surface)
  const frosted = glass !== 'liquid'
  return (
    <div
      role="tablist"
      aria-label="标签页"
      data-glass-host=""
      className={`relative isolate flex min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-full p-1 ${
        frosted ? 'bg-white/70 backdrop-blur-md' : 'bg-black/[0.05]'
      }`}
    >
      {frosted && <GlassLayer surface={glass} swell={false} optics={TRACK} />}
      <GlassLens value={activeId} />
      {tabs.map((tab) => {
        const selected = tab.id === activeId
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={selected}
            tabIndex={0}
            title={tabTitle(tab)}
            onClick={() => onActivate(tab.id)}
            onKeyDown={(e: ReactKeyboardEvent<HTMLDivElement>) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onActivate(tab.id)
              } else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault()
                onClose(tab.id)
              }
            }}
            className={`group relative flex h-9 min-w-[56px] max-w-[220px] flex-1 cursor-pointer items-center rounded-full px-3 text-sm whitespace-nowrap outline-none transition-colors duration-200 select-none [[data-glass-moving]_&]:transition-none focus-visible:ring-2 focus-visible:ring-peach-400 ${
              selected ? 'text-ink-900 [[data-glass-traveling]_&]:text-ink-500' : 'text-ink-500 hover:text-ink-900'
            }`}
          >
            {selected && (
              <span
                aria-hidden="true"
                data-glass-highlight=""
                className="absolute inset-0 rounded-full bg-peach-200/80 [[data-glass-moving]_&]:opacity-0"
              />
            )}
            <span className="relative z-20 flex min-w-0 items-center gap-2">
              {tab.loading ? (
                <span className="spinner" aria-label="载入中" />
              ) : (
                <SiteAvatar url={tab.kind === 'web' ? currentUrl(tab) : null} size={18} rounded="rounded-md" />
              )}
              <span className="truncate">{tabTitle(tab)}</span>
            </span>
            <button
              type="button"
              aria-label={`关闭 ${tabTitle(tab)}`}
              title="关闭标签页"
              onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                onClose(tab.id)
              }}
              className={`absolute top-1/2 right-1 z-30 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-500 transition-opacity hover:bg-black/10 hover:text-ink-900 ${
                selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
              }`}
            >
              <X className="size-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
