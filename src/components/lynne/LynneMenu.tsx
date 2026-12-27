import { BookOpen, ExternalLink, FileClock, Globe, Home, Info, Link2, Monitor, Plus, Settings as SettingsIcon, ZoomIn } from 'lucide-react'
import {
  GlassMenu,
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuShortcut,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GlassMenuTrigger,
} from '@/components/liquid-glass/glass-menu'
import { currentUrl, ZOOM_STEPS, type Tab, type TabKind } from '@/state/browser'

interface Props {
  tab: Tab | null
  shelfShown: boolean
  onNewTab: () => void
  onNewWindow: () => void
  onOpen: (kind: Exclude<TabKind, 'web'>) => void
  onHome: () => void
  onOpenExternal: (url: string) => void
  onCopyUrl: (url: string) => void
  onZoom: (zoom: number) => void
  onToggleShelf: () => void
}

const mod = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

/** Lynne 的主菜单：Liquid Glass UI 的 GlassMenu（按钮会"长成"菜单）。 */
export function LynneMenu({ tab, shelfShown, onNewTab, onNewWindow, onOpen, onHome, onOpenExternal, onCopyUrl, onZoom, onToggleShelf }: Props) {
  const url = tab?.kind === 'web' ? currentUrl(tab) : null
  const zoom = tab?.zoom ?? 1
  return (
    <GlassMenu>
      <GlassMenuTrigger aria-label="Lynne 菜单" title="菜单" className="w-12 px-0">
        <span className="flex flex-col items-center gap-1" aria-hidden="true">
          <span className="block h-0.5 w-5 rounded-full bg-current" />
          <span className="block h-0.5 w-5 rounded-full bg-current" />
          <span className="block h-0.5 w-5 rounded-full bg-current" />
        </span>
      </GlassMenuTrigger>
      <GlassMenuContent align="end" className="min-w-60">
        <GlassMenuItem onSelect={onNewTab} shortcut="Alt+T">
          <Plus />
          新标签页
          <GlassMenuShortcut />
        </GlassMenuItem>
        <GlassMenuItem onSelect={onNewWindow}>
          <Monitor />
          新窗口
          <GlassMenuShortcut />
        </GlassMenuItem>
        <GlassMenuSeparator />
        <GlassMenuItem onSelect={() => onOpen('history')} shortcut={`${mod}+H`}>
          <FileClock />
          历史记录
          <GlassMenuShortcut />
        </GlassMenuItem>
        <GlassMenuItem onSelect={() => onOpen('bookmarks')} shortcut={`${mod}+Shift+O`}>
          <BookOpen />
          书签
          <GlassMenuShortcut />
        </GlassMenuItem>
        <GlassMenuCheckboxItem value="shelf" checked={shelfShown} onCheckedChange={onToggleShelf}>
          显示书签栏
          <span className="ml-auto pl-6 font-mono text-xs opacity-60">{mod}+B</span>
        </GlassMenuCheckboxItem>
        <GlassMenuSeparator />
        <GlassMenuItem onSelect={onHome} shortcut={`${mod}+Shift+H`}>
          <Home />
          主页
          <GlassMenuShortcut />
        </GlassMenuItem>
        {url && (
          <>
            <GlassMenuItem onSelect={() => onOpenExternal(url)}>
              <ExternalLink />
              在新窗口打开此页
            </GlassMenuItem>
            <GlassMenuItem onSelect={() => onCopyUrl(url)}>
              <Link2 />
              复制网址
            </GlassMenuItem>
          </>
        )}
        <GlassMenuSub>
          <GlassMenuSubTrigger>
            <ZoomIn />
            缩放
          </GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup value={String(zoom)} onValueChange={(v) => onZoom(Number(v))}>
              {ZOOM_STEPS.map((z) => (
                <GlassMenuRadioItem key={z} value={String(z)}>
                  {Math.round(z * 100)}%
                </GlassMenuRadioItem>
              ))}
            </GlassMenuRadioGroup>
          </GlassMenuSubContent>
        </GlassMenuSub>
        <GlassMenuSeparator />
        <GlassMenuItem onSelect={() => onOpen('settings')}>
          <SettingsIcon />
          设置
        </GlassMenuItem>
        <GlassMenuItem onSelect={() => onOpen('about')}>
          <Info />
          关于 Lynne
        </GlassMenuItem>
        <GlassMenuItem onSelect={() => onOpen('start')}>
          <Globe />
          回到开始页
        </GlassMenuItem>
      </GlassMenuContent>
    </GlassMenu>
  )
}
