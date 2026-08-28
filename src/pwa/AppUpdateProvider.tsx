import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import {
  AppUpdateContext,
  type AppUpdate,
  type CheckState,
} from './useAppUpdate'

// A long-lived PWA session would otherwise never notice a new deploy.
const CHECK_INTERVAL_MS = 60 * 60 * 1000

/**
 * Owns the single service-worker registration and exposes update state to the
 * app via {@link AppUpdateContext}. `vite.config.ts` uses
 * `registerType: 'autoUpdate'`, which would silently reload the page the moment
 * a new build activates — `onNeedReload` intercepts that so the user chooses
 * when to reload (the toast, or the button in Settings).
 */
export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const [updateReady, setUpdateReady] = useState(false)
  const [checkState, setCheckState] = useState<CheckState>('idle')

  useRegisterSW({
    onRegisteredSW: (_swUrl, r) => setRegistration(r),
    onNeedReload: () => setUpdateReady(true),
  })

  useEffect(() => {
    if (!registration) return
    const id = setInterval(() => void registration.update(), CHECK_INTERVAL_MS)
    return () => clearInterval(id)
  }, [registration])

  const checkForUpdate = useCallback(() => {
    if (!registration) {
      setCheckState('error')
      return
    }
    setCheckState('checking')
    registration
      .update()
      .then(() => setCheckState('checked'))
      .catch(() => setCheckState('error'))
  }, [registration])

  const applyUpdate = useCallback(() => window.location.reload(), [])

  const value = useMemo<AppUpdate>(
    () => ({ updateReady, checkState, checkForUpdate, applyUpdate }),
    [updateReady, checkState, checkForUpdate, applyUpdate],
  )

  return (
    <AppUpdateContext.Provider value={value}>
      {children}
    </AppUpdateContext.Provider>
  )
}
