import { describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { RegisterSWOptions } from 'virtual:pwa-register/react'

// Capture the options the provider passes so the test can drive the SW callbacks.
let swOptions: RegisterSWOptions | undefined
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (opts: RegisterSWOptions) => {
    swOptions = opts
    return {
      needRefresh: [false, vi.fn()],
      offlineReady: [false, vi.fn()],
      updateServiceWorker: vi.fn(),
    }
  },
}))

const { AppUpdateProvider } = await import('./AppUpdateProvider')
const { useAppUpdate } = await import('./useAppUpdate')
const { UpdatePrompt } = await import('./UpdatePrompt')

function Probe() {
  const { checkState, checkForUpdate } = useAppUpdate()
  return (
    <>
      <span data-testid="state">{checkState}</span>
      <button type="button" onClick={checkForUpdate}>
        run check
      </button>
    </>
  )
}

function renderProvider() {
  return render(
    <AppUpdateProvider>
      <UpdatePrompt />
      <Probe />
    </AppUpdateProvider>,
  )
}

describe('AppUpdateProvider', () => {
  it('shows the reload toast only once the SW reports an update ready', () => {
    renderProvider()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    act(() => swOptions?.onNeedReload?.())

    expect(screen.getByRole('status')).toHaveTextContent('A new version is available')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
  })

  it('checkForUpdate asks the registration to re-fetch the worker', async () => {
    const update = vi.fn().mockResolvedValue(undefined)
    renderProvider()
    act(() =>
      swOptions?.onRegisteredSW?.('/sw.js', {
        update,
      } as unknown as ServiceWorkerRegistration),
    )

    await userEvent.click(screen.getByRole('button', { name: 'run check' }))

    expect(update).toHaveBeenCalledOnce()
    expect(await screen.findByTestId('state')).toHaveTextContent('checked')
  })

  it('reports an error when there is no registration to check', async () => {
    renderProvider()
    await userEvent.click(screen.getByRole('button', { name: 'run check' }))
    expect(screen.getByTestId('state')).toHaveTextContent('error')
  })
})
