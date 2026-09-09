import { useEffect } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { syncManager } from '../sync/manager'
import { useTheme } from './useTheme'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    'px-3 py-1.5 rounded-md text-sm font-medium',
    isActive ? 'bg-[var(--accent)] text-[var(--accent-contrast)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]',
  ].join(' ')

const THEME_LABEL = { system: 'System', light: 'Light', dark: 'Dark' } as const

export function Layout() {
  const { theme, cycleTheme } = useTheme()

  // Join the paired sync room (if any) so two open apps converge on their own.
  useEffect(() => {
    void syncManager.init()
  }, [])

  return (
    <div className="min-h-full flex flex-col">
      <header className="border-b border-[var(--border)]">
        <nav className="mx-auto max-w-3xl flex items-center gap-1 px-4 py-3">
          <span className="mr-3 font-semibold tracking-tight">learn_lang</span>
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/import" className={linkClass}>
            Import
          </NavLink>
          <NavLink to="/starter" className={linkClass}>
            Starter
          </NavLink>
          <NavLink to="/dict" className={linkClass}>
            Dict
          </NavLink>
          <NavLink to="/learn" className={linkClass}>
            Learn
          </NavLink>
          <NavLink to="/stats" className={linkClass}>
            Stats
          </NavLink>
          <NavLink to="/sync" className={linkClass}>
            Sync
          </NavLink>
          <NavLink to="/settings" className={linkClass}>
            Settings
          </NavLink>
          <button
            type="button"
            onClick={cycleTheme}
            className="ml-auto px-3 py-1.5 rounded-md text-sm border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)]"
          >
            {THEME_LABEL[theme]}
          </button>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
