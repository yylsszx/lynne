import { hostOf } from './url'

/**
 * 已知的、禁止被别的页面嵌入（X-Frame-Options / CSP frame-ancestors）的站点。
 * 浏览器不会告诉父页面"这个 iframe 被拒绝了"，所以只能靠名单提前拦住，
 * 给一张友好的说明页，而不是浏览器那张英文的"拒绝连接"报错。
 * 2026-12-27 用响应头实测（curl -I）得到；很多站点在名单里会随时间变化，设置里可以增删。
 */
export const KNOWN_BLOCKED_HOSTS = [
  'bing.com',
  'zhihu.com',
  'douban.com',
  'jd.com',
  'github.com',
  'developer.mozilla.org',
  'apple.com',
  'weibo.com',
  'toutiao.com',
  'google.com',
  'youtube.com',
  'facebook.com',
  'twitter.com',
  'x.com',
  'instagram.com',
  'linkedin.com',
  'stackoverflow.com',
  'naver.com',
  'ecosia.org',
  'paypal.com',
]

/** 开始页的快捷方式：默认只放允许嵌入、国内也能访问的站点（2026-12-27 实测） */
export const DEFAULT_DIAL = [
  { title: '百度', url: 'https://www.baidu.com/' },
  { title: '哔哩哔哩', url: 'https://www.bilibili.com/' },
  { title: '搜狗', url: 'https://www.sogou.com/' },
  { title: '淘宝', url: 'https://www.taobao.com/' },
  { title: '网易', url: 'https://www.163.com/' },
  { title: '少数派', url: 'https://sspai.com/' },
  { title: 'QQ 邮箱', url: 'https://mail.qq.com/' },
  { title: 'Yandex', url: 'https://yandex.com/' },
  { title: '亚马逊', url: 'https://www.amazon.com/' },
  { title: 'Microsoft', url: 'https://www.microsoft.com/' },
  { title: '360 搜索', url: 'https://www.so.com/' },
  { title: 'Example', url: 'https://example.com/' },
]

export const DEFAULT_BOOKMARKS = [
  { title: '百度', url: 'https://www.baidu.com/' },
  { title: '哔哩哔哩', url: 'https://www.bilibili.com/' },
  { title: '淘宝', url: 'https://www.taobao.com/' },
  { title: '网易', url: 'https://www.163.com/' },
]

/** 复古调色板：站点的字母头像从中取色（按主机名哈希） */
export const AVATAR_PALETTE = [
  { bg: '#fbe7dd', fg: '#b4593b' },
  { bg: '#e8efe2', fg: '#55734a' },
  { bg: '#e1eeec', fg: '#3f6f6a' },
  { bg: '#f3dfb4', fg: '#8a611c' },
  { bg: '#f4dcd6', fg: '#9a4a3c' },
  { bg: '#ece4d6', fg: '#6a5335' },
]

export function avatarColors(seed: string): { bg: string; fg: string } {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length]
}

/** 站点图标：字母。传入 host 时会尝试站点自己的 /favicon.ico，失败就回到字母。 */
export function faviconUrl(url: string | null | undefined): string | null {
  const host = hostOf(url)
  if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return null
  return `https://${host}/favicon.ico`
}
