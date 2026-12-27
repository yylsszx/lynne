import { LynneLogo } from '../LynneLogo'

import { SHORTCUTS as ALL_SHORTCUTS } from '@/state/useShortcuts'

export function AboutPage({ onOpen }: { onOpen: (kind: 'start' | 'history' | 'bookmarks' | 'settings' | 'about') => void }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8">
      <div className="flex items-center gap-4">
        <LynneLogo size={64} />
        <div>
          <p className="font-display text-xs tracking-[0.3em] text-ink-400 uppercase">关于</p>
          <h1 className="font-display text-4xl text-ink-900 italic">Lynne</h1>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-4">
        <section className="frost-panel rounded-3xl p-6">
          <p className="leading-relaxed text-ink-700">
            Lynne 是一个住在网页里的浏览器：标签页、地址栏、书签、历史记录都在，网页显示在它的页面框里。
            界面由 <strong className="text-ink-900">Liquid Glass UI</strong> 绘制——按钮、输入框、菜单都是 WebGL2 画出来的玻璃，会折到身后的壁纸。
          </p>
          <p className="mt-3 leading-relaxed text-ink-700">
            它的配色是奶油纸、陶土橘和鼠尾草绿，像一本放在窗边的旧笔记本。
          </p>
        </section>

        <section className="frost-panel rounded-3xl p-6">
          <h2 className="font-display text-xs tracking-[0.3em] text-ink-400 uppercase">它能做什么</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-700">
            <li>多标签页，每个网页的状态在切换时保留；启动时可以恢复上次的标签页。</li>
            <li>地址栏自动分辨网址和搜索词，带历史记录与书签建议。</li>
            <li>书签栏、书签管理、历史记录搜索、开始页的快捷方式和时钟。</li>
            <li>页面缩放 50%–200%，四张壁纸，三种玻璃质感。</li>
            <li>网页在沙箱里载入：可以正常使用，但无法把 Lynne 顶层页面带走。</li>
            <li><strong>内置代理</strong>：知乎、GitHub、必应这些禁止被嵌入的网站，经 Lynne 自带的 Ultraviolet + Cloudflare 代理正常显示，地址栏、标题、后退/前进都和真浏览器一样。</li>
          </ul>
        </section>

        <section className="frost-panel rounded-3xl p-6">
          <h2 className="font-display text-xs tracking-[0.3em] text-ink-400 uppercase">它做不到什么（以及为什么）</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            网页是显示在 iframe 里的，浏览器出于安全考虑不允许外层页面读取另一个站点的内容。所以：
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-700">
            <li>有些网站（知乎、GitHub、必应、谷歌等）声明了不允许被嵌入，Lynne 只能显示一张说明页，并提供"在新窗口打开"。</li>
            <li>在网页里点链接跳转之后，地址栏读不到新地址，会显示为跳转前已知的地址。</li>
            <li>读不到网页的标题和图标，标签页上显示的是网站的主机名。</li>
            <li>网页里的"在新标签页打开"链接，会打开浏览器自己的新标签页，而不是 Lynne 的。</li>
            <li>快捷键只在焦点落在 Lynne 自己的界面上时生效；点进网页后，快捷键由浏览器处理。</li>
            <li>登录状态取决于浏览器对第三方 Cookie 的设置，某些网站在 iframe 里可能保持不了登录。</li>
          </ul>
        </section>

        <section className="frost-panel rounded-3xl p-6">
          <h2 className="font-display text-xs tracking-[0.3em] text-ink-400 uppercase">快捷键</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {ALL_SHORTCUTS.map(({ keys: k, label: v }) => (
              <span key={k} className="contents">
                <dt className="font-mono text-xs text-ink-500">{k}</dt>
                <dd className="text-ink-700">{v}</dd>
              </span>
            ))}
          </dl>
        </section>

        <section className="frost-panel rounded-3xl p-6">
          <h2 className="font-display text-xs tracking-[0.3em] text-ink-400 uppercase">制作</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-700">
            React 19 · Tailwind CSS 4 · Vite · Liquid Glass UI（MIT）· UI SDK · Lucide 图标。
            内置代理：Ultraviolet（AGPL-3.0，源文件原样引入）+ bare-as-module3（LGPL-3.0）+ bare-mux（MIT）。
          </p>
          <button type="button" onClick={() => onOpen('settings')} className="mt-3 text-sm text-peach-500 underline decoration-dotted underline-offset-4 hover:text-peach-400">
            去设置里换一张壁纸
          </button>
        </section>
      </div>
    </div>
  )
}
