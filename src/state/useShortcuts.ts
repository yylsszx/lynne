import { useEffect, useRef } from 'react'

/** 在 window 上挂一个 keydown 处理器；总是调用最新的一份（不用每次渲染都重新绑定）。 */
export function useShortcuts(handler: (event: KeyboardEvent) => void) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    const listener = (event: KeyboardEvent) => ref.current(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

/** 快捷键说明（关于页和菜单共用）。浏览器保留的键（Ctrl+T/W/N、Ctrl+Tab、Ctrl+1…9）页面收不到，所以另配了 Alt 开头的。 */
export const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: 'Alt + T', label: '新标签页' },
  { keys: 'Alt + W', label: '关闭当前标签页' },
  { keys: 'Alt + 1…8 / Alt + 9', label: '切到第 n 个 / 最后一个标签页' },
  { keys: 'Ctrl + L / Alt + D / F6', label: '跳到地址栏' },
  { keys: 'Ctrl + D', label: '收藏当前页' },
  { keys: 'Ctrl + H', label: '历史记录' },
  { keys: 'Ctrl + Shift + O', label: '书签' },
  { keys: 'Ctrl + B', label: '显示或隐藏书签栏' },
  { keys: 'Ctrl + Shift + H', label: '主页' },
  { keys: 'F5 / Ctrl + R', label: '重新载入' },
  { keys: 'Esc', label: '停止载入' },
  { keys: 'Alt + ← / →', label: '后退 / 前进' },
  { keys: 'Ctrl + + / − / 0', label: '放大 / 缩小 / 复位' },
]
