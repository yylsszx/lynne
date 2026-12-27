/**
 * Ultraviolet 代理引擎的接线（应用这一侧）：
 *
 *   /sw.js             UV 的官方 Service Worker（原样引入），拦截 /service/<编码后的网址>
 *                      并把 HTML/CSS/JS 里的所有地址改写成代理地址，同时剥掉目标站点的
 *                      x-frame-options / CSP / COOP 等头——这就是"禁止嵌入"被解除的地方。
 *   /bare-mux/…        bare-mux（MIT）：传输层选择器，状态放在 SharedWorker 里。
 *   /bare3/…           bare-as-module3（LGPL-3.0）：TompHTTP Bare v3 客户端传输。
 *   /bare/v3/*         我们自己的 Cloudflare Pages Function（见 functions/），真正去取网页。
 *
 * 所以"用 Lynne 打开 github.com"实际发生的事：
 *   iframe 载入 /service/<xor(https://github.com)> → SW 截下 → 经 SharedWorker/bare3
 *   → /bare/v3/ → Cloudflare 的服务器去取 github.com → 字节流回来，UV 改写后返回给 iframe。
 *   网页内容跑在 Lynne 自己的源（/service/…）上，所以 Lynne 还能读到它的真实地址和标题。
 */

const PREFIX = '/service/'

export function bareServerUrl(): string {
  return new URL('/bare/', location.href).toString()
}

let scriptsReady: Promise<boolean> | null = null

/** 把官方的 uv.bundle.js + uv.config.js 挂进应用页（拿到 xor 编码器）。 */
function loadScripts(): Promise<boolean> {
  if (scriptsReady) return scriptsReady
  scriptsReady = (async () => {
    try {
      await new Promise<void>((resolve, reject) => {
        const s = document.createElement('script')
        s.src = '/uv.bundle.js'
        s.async = false
        s.onload = () => resolve()
        s.onerror = () => reject(new Error('uv.bundle.js 加载失败'))
        document.head.appendChild(s)
      })
      await new Promise<void>((resolve, reject) => {
        const s = document.createElement('script')
        s.src = '/uv.config.js'
        s.async = false
        s.onload = () => resolve()
        s.onerror = () => reject(new Error('uv.config.js 加载失败'))
        document.head.appendChild(s)
      })
      return !!window.__uv$config
    } catch {
      return false
    }
  })()
  return scriptsReady
}

let enginePromise: Promise<boolean> | null = null

/** 注册 SW、设置传输。首次调用真正生效，之后返回缓存的结果。 */
export function ensureProxyEngine(): Promise<boolean> {
  if (enginePromise) return enginePromise
  enginePromise = (async () => {
    try {
      if (!('serviceWorker' in navigator) || !window.isSecureContext) return false
      if (!(await loadScripts())) return false
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
      await navigator.serviceWorker.ready
      // 把传输层指到我们的 bare 端点；SharedWorker 会让 SW 与页面共用这一配置
      const mod = await import('@/vendor/bare-mux')
      const conn = new mod.BareMuxConnection('/bare-mux/worker.js')
      await conn.setTransport('/bare3/index.mjs', [bareServerUrl()])
      window.__lynneProxyReady = true
      return !!registration
    } catch {
      return false
    }
  })()
  return enginePromise
}

export function engineReady(): boolean {
  return !!enginePromise
}

/** 真网址 → /service/<xor> */
export function serviceUrlFor(url: string): string | null {
  const config = window.__uv$config
  if (!config || typeof config.encodeUrl !== 'function') return null
  return PREFIX + config.encodeUrl(url)
}

/** iframe 的 location.pathname → 真网址；不是 /service/ 路径时返回 null */
export function realUrlFromLocation(win: Window): string | null {
  try {
    const path = win.location.pathname
    if (!path.startsWith(PREFIX)) return null
    const config = window.__uv$config
    if (!config || typeof config.decodeUrl !== 'function') return null
    return config.decodeUrl(path.slice(PREFIX.length))
  } catch {
    return null
  }
}

/** 从（同源的）代理 iframe 里读标题 */
export function titleFromWindow(win: Window): string | null {
  try {
    return win.document.title || null
  } catch {
    return null
  }
}

declare global {
  interface Window {
    /** 测试与导航用的就绪标记：内置代理引擎已注册完成 */
    __lynneProxyReady?: boolean
    __uv$config?: {
      prefix: string
      encodeUrl: (url: string) => string
      decodeUrl: (code: string) => string
    }
  }
}
