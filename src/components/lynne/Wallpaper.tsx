import type { CSSProperties } from 'react'

export type WallpaperId = 'sunrise' | 'mint' | 'dusk' | 'rose'

export interface WallpaperTheme {
  label: string
  /** 天空：从上到下的三个色标 */
  sky: [string, string, string]
  /** 太阳的外晕与核心 */
  sunGlow: string
  sunCore: string
  /** 左侧的一团暖色 */
  blush: string
  /** 远山与近山 */
  hillFar: string
  hillNear: string
  /** 细线的颜色（格纸） */
  line: string
  /** 地址栏里选中标签的高亮色 */
  accent: string
}

export const WALLPAPERS: Record<WallpaperId, WallpaperTheme> = {
  sunrise: {
    label: '晨光',
    sky: ['#f9e2cc', '#f7efe1', '#e9efe0'],
    sunGlow: 'rgba(240,169,138,0.55)',
    sunCore: 'rgba(232,143,108,0.9)',
    blush: 'rgba(245,201,184,0.55)',
    hillFar: 'rgba(207,218,197,0.9)',
    hillNear: 'rgba(169,187,156,0.95)',
    line: 'rgba(59,48,41,0.11)',
    accent: '#f5c9b8',
  },
  mint: {
    label: '薄荷',
    sky: ['#e3efe6', '#f3f5ec', '#f7efe1'],
    sunGlow: 'rgba(223,174,85,0.45)',
    sunCore: 'rgba(217,160,70,0.85)',
    blush: 'rgba(195,217,213,0.6)',
    hillFar: 'rgba(195,217,213,0.9)',
    hillNear: 'rgba(111,157,152,0.8)',
    line: 'rgba(59,48,41,0.11)',
    accent: '#c3d9d5',
  },
  dusk: {
    label: '黄昏',
    sky: ['#f3cfb8', '#f8e4d2', '#efe6d6'],
    sunGlow: 'rgba(226,133,106,0.5)',
    sunCore: 'rgba(212,113,79,0.9)',
    blush: 'rgba(243,223,180,0.7)',
    hillFar: 'rgba(226,206,180,0.95)',
    hillNear: 'rgba(180,157,127,0.85)',
    line: 'rgba(59,48,41,0.12)',
    accent: '#f3dfb4',
  },
  rose: {
    label: '蔷薇',
    sky: ['#f8dcd6', '#f9eee6', '#f3e9df'],
    sunGlow: 'rgba(239,164,139,0.45)',
    sunCore: 'rgba(212,113,79,0.85)',
    blush: 'rgba(244,199,195,0.7)',
    hillFar: 'rgba(228,205,196,0.95)',
    hillNear: 'rgba(190,150,140,0.75)',
    line: 'rgba(59,48,41,0.11)',
    accent: '#f4c7c3',
  },
}

/**
 * 壁纸只由玻璃引擎认得的画法组成：纯色、线性/径向渐变、文字和内联 SVG。
 * 不用阴影、伪元素、conic 渐变、旋转、CSS filter —— 这些引擎"看不见"。
 * 格纸线条放在顶部一条带子里，正好衬在工具栏玻璃后面，折身效果靠它显出来。
 */
export function Wallpaper({ id }: { id: WallpaperId }) {
  const t = WALLPAPERS[id]
  const sky: CSSProperties = { background: `linear-gradient(180deg, ${t.sky[0]} 0%, ${t.sky[1]} 48%, ${t.sky[2]} 100%)` }
  return (
    <div className="wallpaper" aria-hidden="true">
      <div className="absolute inset-0" style={sky} />
      {/* 左侧的一团暖色 */}
      <div
        className="wallpaper-blob"
        style={{
          left: '-18vmax',
          top: '-10vmax',
          width: '70vmax',
          height: '70vmax',
          background: `radial-gradient(circle at 50% 50%, ${t.blush} 0%, transparent 68%)`,
        }}
      />
      {/* 太阳：外晕 + 核心 */}
      <div
        className="wallpaper-blob"
        style={{
          right: '6vmax',
          top: '-14vmax',
          width: '52vmax',
          height: '52vmax',
          background: `radial-gradient(circle at 50% 50%, ${t.sunGlow} 0%, transparent 62%)`,
        }}
      />
      <div
        className="wallpaper-blob"
        style={{
          right: '15vmax',
          top: '-2vmax',
          width: '20vmax',
          height: '20vmax',
          background: `radial-gradient(circle at 42% 38%, #fff6ec 0%, ${t.sunCore} 46%, transparent 72%)`,
        }}
      />
      {/* 远山与近山 */}
      <div
        className="wallpaper-blob"
        style={{
          left: '-10vmax',
          bottom: '-34vmax',
          width: '80vmax',
          height: '48vmax',
          background: `radial-gradient(ellipse at 50% 100%, ${t.hillFar} 0%, ${t.hillFar} 55%, transparent 72%)`,
        }}
      />
      <div
        className="wallpaper-blob"
        style={{
          right: '-16vmax',
          bottom: '-30vmax',
          width: '90vmax',
          height: '40vmax',
          background: `radial-gradient(ellipse at 50% 100%, ${t.hillNear} 0%, ${t.hillNear} 50%, transparent 70%)`,
        }}
      />
      <GraphPaper color={t.line} />
    </div>
  )
}

/** 顶部一条格纸：24px 一格，向下渐隐（单渐变 mask 引擎认得）。 */
export function GraphPaper({ color, height = 168 }: { color: string; height?: number }) {
  return (
    <div
      className="absolute inset-x-0 top-0"
      style={{
        height,
        backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`,
        backgroundSize: '24px 24px',
        maskImage: 'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.55) 55%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.55) 55%, transparent 100%)',
      }}
    />
  )
}
