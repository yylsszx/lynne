import type { SearchEngine } from './types'

/** 内部页面的网址前缀：lynne:start / lynne:history / lynne:bookmarks / lynne:settings / lynne:about */
export const INTERNAL_SCHEME = 'lynne:'

/**
 * 地址栏里可以用的搜索引擎。默认的几个结果页都允许被嵌入（2026-12 用响应头实测），
 * 必应的结果页禁止嵌入，所以它标记为 embeddable=false，搜索时会在新窗口打开。
 */
export const SEARCH_ENGINES: SearchEngine[] = [
  { id: 'baidu', name: '百度', search: 'https://www.baidu.com/s?wd=%s', home: 'https://www.baidu.com/', embeddable: true },
  { id: 'sogou', name: '搜狗', search: 'https://www.sogou.com/web?query=%s', home: 'https://www.sogou.com/', embeddable: true },
  { id: 'so360', name: '360 搜索', search: 'https://www.so.com/s?q=%s', home: 'https://www.so.com/', embeddable: true },
  { id: 'yandex', name: 'Yandex', search: 'https://yandex.com/search/?text=%s', home: 'https://yandex.com/', embeddable: true },
  { id: 'bing', name: '必应（新窗口打开）', search: 'https://cn.bing.com/search?q=%s', home: 'https://cn.bing.com/', embeddable: false },
]

export function engineById(id: string, custom?: { name: string; url: string }): SearchEngine {
  if (id === 'custom' && custom && custom.url.includes('%s')) {
    return { id: 'custom', name: custom.name.trim() || '自定义', search: custom.url.trim(), home: '', embeddable: true }
  }
  return SEARCH_ENGINES.find((e) => e.id === id) ?? SEARCH_ENGINES[0]
}

export function searchUrl(engine: SearchEngine, query: string): string {
  return engine.search.replace('%s', encodeURIComponent(query))
}

export type AddressInput =
  | { type: 'url'; url: string }
  | { type: 'search'; url: string; query: string; engine: SearchEngine }

const IP_V4 = /^(\d{1,3}\.){3}\d{1,3}(:\d{1,5})?(\/.*)?$/
const LOCAL = /^localhost(:\d{1,5})?(\/.*)?$/i
/** host.name.tld，顶层域至少两个字母（"3.14" 不会被当成网址） */
const DOMAIN = /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d{1,5})?(\/.*)?$/i

/** 判断一段文字是网址还是搜索词。空字符串返回 null。 */
export function parseAddressInput(raw: string, engine: SearchEngine): AddressInput | null {
  const text = raw.trim()
  if (!text) return null

  if (/^lynne:/i.test(text)) {
    return { type: 'url', url: text }
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) {
    try {
      const u = new URL(text)
      if (u.protocol === 'http:' || u.protocol === 'https:') return { type: 'url', url: u.href }
    } catch {
      /* 带协议但不是合法网址：当搜索词处理 */
    }
  }

  const bare = text.replace(/^https?:\/\//i, '')
  if (!/\s/.test(bare) && (IP_V4.test(bare) || LOCAL.test(bare) || DOMAIN.test(bare))) {
    try {
      // 本机地址和 IP 多半是本地开发服务器，用 http（浏览器允许 https 页面嵌入 http://localhost 与 IP）
      const local = IP_V4.test(bare) || LOCAL.test(bare)
      const u = new URL((local ? 'http://' : 'https://') + bare)
      return { type: 'url', url: u.href }
    } catch {
      /* fallthrough */
    }
  }

  return { type: 'search', url: searchUrl(engine, text), query: text, engine }
}

/** 文字看起来像一个网址（建议列表里显示"打开"一行） */
export function looksLikeUrl(raw: string): boolean {
  const text = raw.trim()
  return /^https?:\/\//i.test(text) || (!/\s/.test(text) && (IP_V4.test(text) || LOCAL.test(text) || DOMAIN.test(text)))
}

export function toUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  if (/^lynne:/i.test(text)) return text
  try {
    if (/^https?:\/\//i.test(text)) return new URL(text).href
  } catch {
    return null
  }
  if (!/\s/.test(text) && (IP_V4.test(text) || LOCAL.test(text) || DOMAIN.test(text))) {
    try {
      const local = IP_V4.test(text) || LOCAL.test(text)
      return new URL((local ? 'http://' : 'https://') + text).href
    } catch {
      return null
    }
  }
  return null
}

export function hostOf(url: string | null | undefined): string {
  if (!url) return ''
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

export function isInternalUrl(url: string | null | undefined): boolean {
  return !!url && url.startsWith(INTERNAL_SCHEME)
}

/** 地址栏里显示的网址：去掉协议和末尾的斜杠 */
export function displayUrl(url: string | null | undefined): string {
  if (!url) return ''
  if (isInternalUrl(url)) return ''
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

export function isSecure(url: string | null | undefined): boolean {
  return !!url && /^https:\/\//i.test(url)
}

/** 网页标题：能拿到主机名就用主机名，拿不到就给个占位 */
export function titleForUrl(url: string | null | undefined): string {
  const host = hostOf(url)
  if (host) return host.replace(/^www\./, '')
  return url ? displayUrl(url) : '新标签页'
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

export function isBlockedHost(
  host: string,
  blockedHosts: string[],
  allowedHosts: string[],
  known: string[],
): boolean {
  const h = host.toLowerCase()
  if (!h) return false
  const matches = (list: string[]) =>
    list.some((entry) => {
      const e = entry.trim().toLowerCase().replace(/^\*\./, '')
      if (!e) return false
      return h === e || h.endsWith('.' + e)
    })
  if (matches(allowedHosts)) return false
  return matches(blockedHosts) || matches(known)
}
