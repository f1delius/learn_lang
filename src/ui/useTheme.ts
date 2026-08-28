import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type ThemePref } from '../db'

const CYCLE: ThemePref[] = ['system', 'light', 'dark']

/**
 * Reads the persisted theme preference and reflects it onto <html data-theme>.
 * 'system' removes the attribute so the CSS prefers-color-scheme fallback wins.
 */
export function useTheme(): { theme: ThemePref; cycleTheme: () => void } {
  const theme = useLiveQuery(
    () => db.settings.get('singleton').then((s) => s?.theme ?? 'system'),
    [],
    'system' as ThemePref,
  )

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
  }, [theme])

  const cycleTheme = () => {
    const next = CYCLE[(CYCLE.indexOf(theme) + 1) % CYCLE.length]
    void db.settings.update('singleton', { theme: next })
  }

  return { theme, cycleTheme }
}
