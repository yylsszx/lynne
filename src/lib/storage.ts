const PREFIX = 'lynne.v1.'

function key(name: string): string {
  return PREFIX + name
}

/** 读一份持久化数据；损坏、不可用或校验不过时返回默认值。 */
export function load<T>(name: string, fallback: T, valid?: (value: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(key(name))
    if (raw === null) return fallback
    const parsed: unknown = JSON.parse(raw)
    if (valid && !valid(parsed)) return fallback
    return parsed as T
  } catch {
    return fallback
  }
}

export function save(name: string, value: unknown): void {
  try {
    localStorage.setItem(key(name), JSON.stringify(value))
  } catch {
    /* 隐私模式或空间满了： quietly 放弃，界面照常可用 */
  }
}

export function remove(name: string): void {
  try {
    localStorage.removeItem(key(name))
  } catch {
    /* ignore */
  }
}

export function clearAll(): void {
  try {
    const doomed: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith(PREFIX)) doomed.push(k)
    }
    doomed.forEach((k) => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}
