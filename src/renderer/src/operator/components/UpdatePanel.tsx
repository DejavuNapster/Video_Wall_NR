import { formatBytes, type UpdatePhase, type UpdateStatus } from '@shared/update'
import { useOperator } from '../store'
import { btn, Pill, Row, Section, Switch } from './ui'

const PHASE: Record<UpdatePhase, { tone: 'ok' | 'warn' | 'error' | 'info' | 'muted'; text: string }> = {
  idle: { tone: 'muted', text: 'Belum diperiksa' },
  checking: { tone: 'info', text: 'Memeriksa…' },
  'not-available': { tone: 'ok', text: 'Versi terbaru' },
  available: { tone: 'info', text: 'Versi baru tersedia' },
  downloading: { tone: 'info', text: 'Mengunduh…' },
  downloaded: { tone: 'ok', text: 'Siap dipasang' },
  installing: { tone: 'warn', text: 'Memasang…' },
  error: { tone: 'error', text: 'Gagal' }
}

const time = (ms: number): string => new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const date = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('id-ID', { dateStyle: 'medium' })
}

/** Lencana di header Operator saat ada versi baru / siap dipasang (klik -> tab Pengaturan). */
export function UpdateBadge(): React.JSX.Element | null {
  const update = useOperator((s) => s.app?.update)
  const { setTab } = useOperator.getState()
  if (!update || !update.latestVersion) return null
  const ready = update.phase === 'downloaded'
  const show = ready || update.phase === 'available' || update.phase === 'downloading' || update.phase === 'installing'
  if (!show) return null
  const text =
    update.phase === 'downloading'
      ? `Mengunduh v${update.latestVersion} · ${Math.round(update.progress?.percent ?? 0)}%`
      : update.phase === 'installing'
        ? 'Memasang pembaruan…'
        : ready
          ? `Pasang v${update.latestVersion}`
          : `Update v${update.latestVersion} tersedia`
  return (
    <button
      title="Buka Pengaturan → Pembaruan aplikasi"
      onClick={() => setTab('pengaturan')}
      className={`rounded-md px-3 py-1 text-xs font-semibold ${ready ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'bg-sky-600/20 text-sky-200 hover:bg-sky-600/30'}`}
    >
      ⬆ {text}
    </button>
  )
}

/** Bagian "Pembaruan aplikasi" di tab Pengaturan. */
export function UpdateSettings(): React.JSX.Element | null {
  const app = useOperator((s) => s.app)
  const busy = useOperator((s) => s.busy)
  const { run } = useOperator.getState()
  if (!app) return null
  const u = app.update
  const s = app.settings.updates
  const auto = u.mode === 'auto'
  const phase = PHASE[u.phase]
  const update = (patch: object): void => void run((api) => api.updateSettings({ updates: patch }))

  const install = (): void => {
    const ok = window.confirm(
      `Pasang Video Wall NR v${u.latestVersion ?? ''} sekarang?\n\n` +
        'Aplikasi dan semua layar wall akan ditutup sebentar, lalu terbuka kembali otomatis setelah pembaruan terpasang ' +
        '(biasanya kurang dari 1 menit). Preset dan pengaturan tetap tersimpan.' +
        (app.platform.os === 'win32' ? '\n\nWindows akan meminta izin administrator.' : '') +
        (app.platform.os === 'linux' ? '\n\nPaket .deb meminta password administrator.' : '')
    )
    if (ok) void run((api) => api.updateInstall())
  }

  return (
    <Section
      title="Pembaruan aplikasi"
      description="Perbarui Video Wall NR langsung dari aplikasi tanpa memasang ulang. Versi baru tidak pernah dipasang sendiri — selalu menunggu tombol Pasang."
      actions={<Pill tone={phase.tone}>{phase.text}</Pill>}
    >
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-56 flex-1 text-sm">
          <div className="text-slate-200">
            Versi terpasang <span className="font-mono">v{u.currentVersion}</span>
            {u.latestVersion && u.latestVersion !== u.currentVersion && (
              <>
                {' '}
                → terbaru <span className="font-mono text-sky-300">v{u.latestVersion}</span>
                {u.releaseDate && date(u.releaseDate) && <span className="text-xs text-slate-500"> ({date(u.releaseDate)})</span>}
              </>
            )}
          </div>
          <StatusLine u={u} />
        </div>
        <Actions u={u} busy={busy} onInstall={install} />
      </div>

      {u.phase === 'downloading' && u.progress && <Progress p={u.progress} />}

      {u.error && <p className="break-words rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">⚠ {u.error}</p>}
      {u.reason && <p className="rounded-md bg-slate-950 p-2 text-xs text-slate-400">ℹ {u.reason}</p>}

      {u.releaseNotes && u.latestVersion && u.latestVersion !== u.currentVersion && (
        <details className="rounded-md border border-slate-800 bg-slate-950/60" open={u.phase === 'available' || u.phase === 'downloaded'}>
          <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-slate-300">Apa yang baru di v{u.latestVersion}</summary>
          <div className="max-h-56 overflow-auto whitespace-pre-wrap break-words px-3 pb-3 text-xs leading-relaxed text-slate-400">{u.releaseNotes}</div>
        </details>
      )}

      <Row label="Periksa pembaruan otomatis" hint="Saat aplikasi mulai, lalu setiap 6 jam.">
        <Switch label="Periksa pembaruan otomatis" checked={s.autoCheck} onChange={(autoCheck) => update({ autoCheck })} />
      </Row>
      <Row
        label="Unduh otomatis di latar belakang"
        hint={auto ? 'Versi baru langsung diunduh begitu ditemukan; tinggal klik Pasang saat wall boleh berhenti sebentar.' : 'Tidak tersedia untuk instalasi ini.'}
      >
        <Switch label="Unduh otomatis" checked={s.autoDownload && auto} disabled={!auto} onChange={(autoDownload) => update({ autoDownload })} />
      </Row>
    </Section>
  )
}

function StatusLine({ u }: { u: UpdateStatus }): React.JSX.Element | null {
  const text =
    u.phase === 'checking'
      ? 'Memeriksa halaman rilis…'
      : u.phase === 'not-available'
        ? 'Anda sudah memakai versi terbaru.'
        : u.phase === 'available'
          ? u.mode === 'auto'
            ? 'Versi baru siap diunduh.'
            : 'Versi baru tersedia — unduh dari halaman rilis.'
          : u.phase === 'downloaded'
            ? 'Unduhan selesai. Pasang saat wall boleh berhenti sebentar.'
            : u.phase === 'installing'
              ? 'Aplikasi ditutup lalu dibuka kembali otomatis setelah pembaruan terpasang…'
              : null
  return (
    <div className="mt-0.5 text-xs text-slate-500">
      {text}
      {u.lastCheckedAt && u.phase !== 'checking' && <span> Terakhir diperiksa {time(u.lastCheckedAt)}.</span>}
    </div>
  )
}

function Actions({ u, busy, onInstall }: { u: UpdateStatus; busy: boolean; onInstall: () => void }): React.JSX.Element {
  const { run } = useOperator.getState()
  const auto = u.mode === 'auto'
  const check = (
    <button className={btn.secondary} disabled={busy || u.phase === 'checking'} onClick={() => void run((api) => api.updateCheck())}>
      {u.phase === 'error' ? 'Coba lagi' : 'Periksa sekarang'}
    </button>
  )
  const page = (
    <button className={btn.ghost} onClick={() => void run((api) => api.updateOpenPage())} title="Buka halaman rilis di browser">
      Halaman rilis ↗
    </button>
  )
  if (u.phase === 'installing') return <div className="text-xs text-amber-300">Jangan matikan komputer…</div>
  if (u.phase === 'downloaded') {
    return (
      <div className="flex flex-wrap gap-2">
        <button className={`${btn.base} bg-emerald-600 text-white hover:bg-emerald-500`} onClick={onInstall}>
          Pasang &amp; mulai ulang
        </button>
        {page}
      </div>
    )
  }
  if (u.phase === 'available' || u.phase === 'downloading') {
    return (
      <div className="flex flex-wrap gap-2">
        {auto ? (
          <button className={btn.primary} disabled={busy || u.phase === 'downloading'} onClick={() => void run((api) => api.updateDownload())}>
            {u.phase === 'downloading' ? 'Mengunduh…' : 'Unduh pembaruan'}
          </button>
        ) : (
          <button className={btn.primary} onClick={() => void run((api) => api.updateOpenPage())}>
            Buka halaman unduhan ↗
          </button>
        )}
        {auto && page}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {check}
      {page}
    </div>
  )
}

function Progress({ p }: { p: NonNullable<UpdateStatus['progress']> }): React.JSX.Element {
  const pct = Math.max(0, Math.min(100, p.percent))
  return (
    <div className="flex flex-col gap-1">
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div className="h-full rounded-full bg-sky-500 transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <div className="flex justify-between text-[11px] text-slate-500">
        <span>
          {formatBytes(p.transferred)}
          {p.total > 0 && ` dari ${formatBytes(p.total)}`}
        </span>
        <span>
          {Math.round(pct)}%{p.bytesPerSecond > 0 && ` · ${formatBytes(p.bytesPerSecond)}/s`}
        </span>
      </div>
    </div>
  )
}
