import { useState } from 'react'
import type { ReactNode } from 'react'
import { Eraser, Plus, RotateCcw, X } from 'lucide-react'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { SEARCH_ENGINES } from '@/lib/url'
import { WALLPAPERS } from '../Wallpaper'
import type { LynneData } from '@/state/useLynneData'
import { PageHeading } from '../LynneLogo'

interface Props {
  data: LynneData
  toast: (message: string, opts?: { description?: string }) => unknown
  onHome: () => void
}

function Row({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 rounded-2xl px-4 py-3 hover:bg-white/40">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink-900">{label}</p>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-ink-400">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="frost-panel rounded-3xl p-2">
      <h2 className="px-4 pt-3 pb-2 font-display text-xs tracking-[0.3em] text-ink-400 uppercase">{title}</h2>
      <div className="dashed-rule" />
      {children}
    </section>
  )
}

const SWATCHES = {
  sunrise: ['#f9e2cc', '#e2856a', '#a9bb9c'],
  mint: ['#e3efe6', '#dfae55', '#6f9d98'],
  dusk: ['#f3cfb8', '#d4714f', '#b49d7f'],
  rose: ['#f8dcd6', '#d4714f', '#be968c'],
} as const

export function SettingsPage({ data, toast, onHome }: Props) {
  const { settings, setSettings } = data
  const [confirm, setConfirm] = useState<'history' | 'reset' | 'all' | null>(null)
  const [newHost, setNewHost] = useState('')
  const set = (patch: Partial<typeof settings>) => setSettings((s) => ({ ...s, ...patch }))

  const confirmAction = () => {
    if (confirm === 'history') {
      data.clearHistory()
      toast('历史记录已清空')
    } else if (confirm === 'reset') {
      setSettings((s) => ({ ...s, engineId: 'baidu', customEngineName: '', customEngineUrl: '', wallpaper: 'sunrise', surface: 'hybrid', tempo: 'default', showShelf: true, restoreSession: true, blockKnown: true, useProxy: true, allowedHosts: [], blockedHosts: [], hintSeen: false }))
      toast('设置已恢复默认')
    } else if (confirm === 'all') {
      data.clearHistory()
      setSettings((s) => ({ ...s, engineId: 'baidu', customEngineName: '', customEngineUrl: '', wallpaper: 'sunrise', surface: 'hybrid', tempo: 'default', showShelf: true, restoreSession: true, blockKnown: true, useProxy: true, allowedHosts: [], blockedHosts: [], hintSeen: false }))
      localStorage.removeItem('lynne.v1.session')
      toast('全部数据已清除', { description: '书签和快捷方式保留，其它数据已回到初始状态。' })
    }
    setConfirm(null)
    onHome()
  }

  const engineOptions = [...SEARCH_ENGINES.map((e) => ({ value: e.id, label: e.name })), { value: 'custom', label: '自定义' }]

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8">
      <PageHeading eyebrow="Lynne" title="设置" />

      <div className="flex flex-col gap-4">
        <Group title="搜索">
          <Row label="搜索引擎" description="地址栏里输入的文字会被交给它搜索；不像网址的文字才算搜索词。">
            <GlassTabs
              aria-label="搜索引擎"
              value={settings.engineId}
              onValueChange={(v) => set({ engineId: v })}
              options={engineOptions}
              className="max-w-full"
            />
          </Row>
          {settings.engineId === 'custom' && (
            <div className="flex flex-col gap-3 px-4 pt-1 pb-3">
              <GlassInput aria-label="搜索引擎名称" className="w-full" value={settings.customEngineName} onValueChange={(v) => set({ customEngineName: v })} placeholder="名称，例如：DuckDuckGo" />
              <GlassInput
                aria-label="搜索网址模板"
                className="w-full"
                value={settings.customEngineUrl}
                onValueChange={(v) => set({ customEngineUrl: v })}
                placeholder="网址模板，用 %s 代表关键词，例如 https://duckduckgo.com/?q=%s"
              />
            </div>
          )}
        </Group>

        <Group title="外观">
          <Row label="壁纸" description="玻璃会折到它后面的壁纸，换一张看看。">
            <GlassTabs
              aria-label="壁纸"
              value={settings.wallpaper}
              onValueChange={(v) => set({ wallpaper: v as typeof settings.wallpaper })}
              options={(Object.keys(WALLPAPERS) as (keyof typeof WALLPAPERS)[]).map((id) => ({
                value: id,
                label: WALLPAPERS[id].label,
                icon: (
                  <span className="flex gap-0.5" aria-hidden="true">
                    {SWATCHES[id].map((c) => (
                      <span key={c} className="size-2.5 rounded-full ring-1 ring-black/10" style={{ background: c }} />
                    ))}
                  </span>
                ),
              }))}
            />
          </Row>
          <Row label="玻璃质感" description="混合：磨砂加亮边；清透：透明、边缘折身；磨砂：更奶白、更安静。">
            <GlassTabs aria-label="玻璃质感" value={settings.surface} onValueChange={(v) => set({ surface: v as typeof settings.surface })} options={[{ value: 'hybrid', label: '混合' }, { value: 'liquid', label: '清透' }, { value: 'frosted', label: '磨砂' }]} />
          </Row>
          <Row label="动效速度" description="玻璃动作的快慢。">
            <GlassTabs aria-label="动效速度" value={settings.tempo} onValueChange={(v) => set({ tempo: v as typeof settings.tempo })} options={[{ value: 'default', label: '舒缓' }, { value: 'quick', label: '轻快' }]} />
          </Row>
          <Row label="显示书签栏" description="工具栏下面的一条玻璃书签架。">
            <Switch label="" checked={settings.showShelf} onChange={(v) => set({ showShelf: v })} color="#e2856a" />
          </Row>
        </Group>

        <Group title="标签页">
          <Row label="启动时恢复上次的标签页" description="关闭时记住打开的网页，下次启动时重新载入。">
            <Switch label="" checked={settings.restoreSession} onChange={(v) => set({ restoreSession: v })} color="#e2856a" />
          </Row>
        </Group>

        <Group title="嵌入与代理">
          <Row label="用内置代理打开禁止嵌入的网站" description="知乎、GitHub、必应这类网站用响应头禁止被嵌入。开启后它们会经 Lynne 自带的代理（跑在你的 Cloudflare 账号里）转一道，正常显示在页面框里，地址和标题也能读到。">
            <Switch label="" checked={settings.useProxy} onChange={(v) => set({ useProxy: v })} color="#e2856a" />
          </Row>
          <Row label="拦住已知禁止嵌入的网站" description="代理关闭时生效：这些网站会显示一张说明页，而不是浏览器那张「拒绝连接」报错。">
            <Switch label="" checked={settings.blockKnown} onChange={(v) => set({ blockKnown: v })} color="#e2856a" />
          </Row>
          <div className="px-4 pt-2 pb-3">
            <p className="text-sm font-medium text-ink-900">我补充的、禁止嵌入的站点</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-400">遇到显示「拒绝了连接请求」的网站时，把它的主机名加进来。</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {settings.blockedHosts.length === 0 && <span className="text-xs text-ink-400">暂无</span>}
              {settings.blockedHosts.map((h) => (
                <span key={h} className="inline-flex items-center gap-1 rounded-full bg-peach-100 px-2.5 py-1 font-mono text-xs text-peach-500">
                  {h}
                  <button type="button" aria-label={`移除 ${h}`} className="hover:text-ink-900" onClick={() => data.unblockHost(h)}>
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <GlassInput aria-label="要拦截的主机名" className="w-72 max-w-full" size="md" value={newHost} onValueChange={(v) => setNewHost(v)} placeholder="例如 example.com" autoComplete="off" />
              <GlassButton
                size="md"
                aria-label="添加拦截站点"
                className="w-10 !px-0"
                onClick={() => {
                  const h = newHost.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
                  if (!h || !h.includes('.')) {
                    toast('请输入主机名', { description: '例如 example.com' })
                    return
                  }
                  data.blockHost(h)
                  setNewHost('')
                }}
              >
                <Plus />
              </GlassButton>
            </div>
          </div>
          {settings.allowedHosts.length > 0 && (
            <div className="px-4 pt-2 pb-3">
              <p className="text-sm font-medium text-ink-900">不再提醒的站点</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {settings.allowedHosts.map((h) => (
                  <span key={h} className="inline-flex items-center gap-1 rounded-full bg-sage-100 px-2.5 py-1 font-mono text-xs text-sage-500">
                    {h}
                    <button type="button" aria-label={`恢复提醒 ${h}`} className="hover:text-ink-900" onClick={() => data.unallowHost(h)}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </Group>

        <Group title="数据">
          <Row label="清除历史记录" description="删除全部浏览记录，不影响书签和设置。">
            <GlassButton size="md" material="tinted" className="bg-cream-100 text-ink-700" icon={<Eraser />} disabled={data.history.length === 0} onClick={() => setConfirm('history')}>
              清除
            </GlassButton>
          </Row>
          <Row label="恢复默认设置" description="设置回到初始状态（内置代理默认开启），书签和快捷方式保留。">
            <GlassButton size="md" material="tinted" className="bg-cream-100 text-ink-700" icon={<RotateCcw />} onClick={() => setConfirm('reset')}>
              恢复
            </GlassButton>
          </Row>
          <Row label="清除全部数据" description="历史、设置、会话都会清掉；书签和快捷方式保留。">
            <GlassButton size="md" material="tinted" className="bg-rose-100 text-rose-700" icon={<Eraser />} onClick={() => setConfirm('all')}>
              清除
            </GlassButton>
          </Row>
        </Group>
      </div>

      <GlassDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <GlassDialogContent>
          <GlassDialogTitle>{confirm === 'history' ? '清除历史记录？' : confirm === 'reset' ? '恢复默认设置？' : '清除全部数据？'}</GlassDialogTitle>
          <GlassDialogDescription>{confirm === 'history' ? '这个操作不能撤销。' : confirm === 'reset' ? '设置会回到初始状态，书签和快捷方式保留。' : '历史、设置和会话都会清掉，书签和快捷方式保留。这个操作不能撤销。'}</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose variant="destructive" onClick={confirmAction}>
              确定
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}
