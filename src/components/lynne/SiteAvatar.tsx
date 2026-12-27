import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { avatarColors, faviconUrl } from '@/lib/hosts'
import { hostOf } from '@/lib/url'

/**
 * 站点头像：先显示主机名首字母的复古色块，站点自己的 /favicon.ico 能加载就换成它。
 * 不依赖任何第三方的图标服务。
 */
export function SiteAvatar({ url, size = 28, className = '', rounded = 'rounded-lg' }: { url: string | null; size?: number; className?: string; rounded?: string }) {
  const host = hostOf(url)
  const letter = (host.replace(/^www\./, '')[0] ?? '?').toUpperCase()
  const colors = avatarColors(host || 'lynne')
  const src = faviconUrl(url)
  const [ok, setOk] = useState(false)
  useEffect(() => {
    setOk(false)
    if (!src) return
    let alive = true
    const probe = new Image()
    probe.onload = () => {
      if (alive) setOk(true)
    }
    probe.src = src
    return () => {
      alive = false
    }
  }, [src])
  const style: CSSProperties = { width: size, height: size, background: colors.bg, color: colors.fg, fontSize: Math.round(size * 0.5) }
  return (
    <span className={`inline-flex shrink-0 items-center justify-center font-semibold select-none ${rounded} ${className}`} style={style} aria-hidden="true">
      {ok && src ? <img src={src} alt="" width={Math.round(size * 0.72)} height={Math.round(size * 0.72)} className="pointer-events-none object-contain" /> : letter}
    </span>
  )
}
