/** Lynne 的标志：一个从山后升起的太阳。 */
export function LynneLogo({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#fbf7ef" />
      <circle cx="32" cy="33" r="14" fill="#e2856a" />
      <circle cx="27" cy="28" r="4" fill="#fbe7dd" opacity="0.7" />
      <path d="M6 46 C18 36, 30 40, 36 44 C44 49, 52 44, 58 40 L58 64 L6 64 Z" fill="#8fa883" />
      <path d="M6 52 C20 46, 36 54, 58 48 L58 64 L6 64 Z" fill="#a9bb9c" />
    </svg>
  )
}

/** 内部页面用的标题行 */
export function PageHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="font-display text-xs tracking-[0.3em] text-ink-400 uppercase">{eyebrow}</p>
        <h1 className="mt-1 font-display text-3xl text-ink-900 italic">{title}</h1>
      </div>
      {children}
    </div>
  )
}
