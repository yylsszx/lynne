import { useCallback, useEffect, useState } from 'react'
import { load, save } from '@/lib/storage'
import { uid, hostOf } from '@/lib/url'
import { DEFAULT_BOOKMARKS, DEFAULT_DIAL } from '@/lib/hosts'
import { DEFAULT_SETTINGS, type Bookmark, type DialItem, type HistoryItem, type Settings } from '@/lib/types'

const HISTORY_MAX = 1000

function isItem(v: unknown): v is { url: string; title?: string } {
  return !!v && typeof v === 'object' && typeof (v as { url?: unknown }).url === 'string'
}

function loadList<T extends { url: string }>(name: string, fallback: { title: string; url: string }[]): T[] {
  const v = load<unknown>(name, null)
  if (Array.isArray(v)) {
    const items = v.filter(isItem).map((x, i) => ({ id: uid(), title: x.title || hostOf(x.url), url: x.url, at: Date.now() - i }))
    if (items.length > 0) return items as unknown as T[]
    if (v.length === 0) return [] // 用户清空过
  }
  return fallback.map((x) => ({ id: uid(), title: x.title, url: x.url, at: Date.now() })) as unknown as T[]
}

/** 设置、书签、历史、快捷方式：都放在 localStorage，带版本前缀 lynne.v1.* */
export function useLynneData() {
  const [settings, setSettings] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...load<Partial<Settings>>('settings', {}) }))
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => loadList<Bookmark>('bookmarks', DEFAULT_BOOKMARKS))
  const [history, setHistory] = useState<HistoryItem[]>(() => loadList<HistoryItem>('history', []))
  const [dial, setDial] = useState<DialItem[]>(() => loadList<DialItem>('dial', DEFAULT_DIAL))

  useEffect(() => save('settings', settings), [settings])
  useEffect(() => save('bookmarks', bookmarks), [bookmarks])
  useEffect(() => save('history', history), [history])
  useEffect(() => save('dial', dial), [dial])

  const recordVisit = useCallback((url: string) => {
    if (!url || url.startsWith('lynne:')) return
    const item: HistoryItem = { id: uid(), url, title: hostOf(url).replace(/^www\./, ''), at: Date.now() }
    setHistory((h) => [item, ...h.filter((x) => x.url !== url)].slice(0, HISTORY_MAX))
  }, [])
  const removeHistory = useCallback((id: string) => setHistory((h) => h.filter((x) => x.id !== id)), [])
  const clearHistory = useCallback(() => setHistory([]), [])

  const isBookmarked = useCallback((url: string | null | undefined) => !!url && bookmarks.some((b) => b.url === url), [bookmarks])
  const toggleBookmark = useCallback(
    (url: string, title?: string) =>
      setBookmarks((list) => {
        if (list.some((b) => b.url === url)) return list.filter((b) => b.url !== url)
        return [...list, { id: uid(), title: title || hostOf(url).replace(/^www\./, '') || url, url, at: Date.now() }]
      }),
    [],
  )
  const removeBookmark = useCallback((id: string) => setBookmarks((list) => list.filter((b) => b.id !== id)), [])

  const addDial = useCallback((title: string, url: string) => setDial((d) => (d.some((x) => x.url === url) ? d : [...d, { id: uid(), title, url }])), [])
  const removeDial = useCallback((id: string) => setDial((d) => d.filter((x) => x.id !== id)), [])

  const allowHost = useCallback((host: string) => setSettings((s) => (s.allowedHosts.includes(host) ? s : { ...s, allowedHosts: [...s.allowedHosts, host] })), [])
  const blockHost = useCallback((host: string) => setSettings((s) => (s.blockedHosts.includes(host) ? s : { ...s, blockedHosts: [...s.blockedHosts, host] })), [])
  const unblockHost = useCallback((host: string) => setSettings((s) => ({ ...s, blockedHosts: s.blockedHosts.filter((h) => h !== host) })), [])
  const unallowHost = useCallback((host: string) => setSettings((s) => ({ ...s, allowedHosts: s.allowedHosts.filter((h) => h !== host) })), [])

  return {
    settings,
    setSettings,
    bookmarks,
    toggleBookmark,
    removeBookmark,
    history,
    recordVisit,
    removeHistory,
    clearHistory,
    dial,
    addDial,
    removeDial,
    allowHost,
    blockHost,
    unblockHost,
    unallowHost,
    isBookmarked,
  }
}

export type LynneData = ReturnType<typeof useLynneData>
