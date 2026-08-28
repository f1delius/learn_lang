import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'

export function Settings() {
  const settings = useLiveQuery(() => db.settings.get('singleton'), [])
  const meta = useLiveQuery(() => db.meta.get('singleton'), [])

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-2 text-[var(--text-dim)]">
        Editable settings and JSON backup land in Phase A6. Current values:
      </p>
      <dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
        <dt className="text-[var(--text-dim)]">Device ID</dt>
        <dd>
          <code>{meta?.deviceId ?? '…'}</code>
        </dd>
        <dt className="text-[var(--text-dim)]">Target retention</dt>
        <dd>{settings?.targetRetention ?? '…'}</dd>
        <dt className="text-[var(--text-dim)]">Maximum interval (days)</dt>
        <dd>{settings?.maximumInterval ?? '…'}</dd>
        <dt className="text-[var(--text-dim)]">Mastery stability (days)</dt>
        <dd>{settings?.masteryStabilityDays ?? '…'}</dd>
        <dt className="text-[var(--text-dim)]">Speed: fast / slow (ms)</dt>
        <dd>
          {settings ? `${settings.speedFastMs} / ${settings.speedSlowMs}` : '…'}
        </dd>
        <dt className="text-[var(--text-dim)]">Theme</dt>
        <dd>{settings?.theme ?? '…'}</dd>
      </dl>
    </section>
  )
}
