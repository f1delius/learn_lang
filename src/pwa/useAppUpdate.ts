import { createContext, useContext } from 'react'

/** Where a manual "check for updates" got to. */
export type CheckState = 'idle' | 'checking' | 'checked' | 'error'

export interface AppUpdate {
  /** A newer build is installed and a reload will switch to it. */
  updateReady: boolean
  checkState: CheckState
  /** Re-fetch the service worker now (the app also checks on open + hourly). */
  checkForUpdate: () => void
  /** Reload the page so the waiting build takes over. */
  applyUpdate: () => void
}

const noop = () => {}

/** Used when no provider is mounted (e.g. component tests). */
export const DEFAULT_APP_UPDATE: AppUpdate = {
  updateReady: false,
  checkState: 'idle',
  checkForUpdate: noop,
  applyUpdate: noop,
}

export const AppUpdateContext = createContext<AppUpdate>(DEFAULT_APP_UPDATE)

export function useAppUpdate(): AppUpdate {
  return useContext(AppUpdateContext)
}
