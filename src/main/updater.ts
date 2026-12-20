import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, net, shell } from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import type { Result } from '@shared/types'
import {
  compareVersions,
  pickUpdateMode,
  releaseNotesText,
  RELEASES_URL,
  UPDATE_REPO,
  type UpdateEnv,
  type UpdateStatus
} from '@shared/update'
import { createLogger } from './logger'

const log = createLogger('update')

/** Pemeriksaan pertama setelah aplikasi mulai (beri waktu wall & kamera menyala dulu). */
const FIRST_CHECK_MS = 45_000
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000
/** Bila installer tidak jalan / aplikasi tidak tertutup dalam waktu ini setelah "Pasang", aplikasi dihidupkan lagi. */
const INSTALL_WATCHDOG_MS = 60_000

export interface UpdateServiceDeps {
  settings: () => { autoCheck: boolean; autoDownload: boolean }
  onChange: () => void
  /** Matikan aplikasi dengan rapi (simpan preset, hentikan MediaMTX, tutup wall) sebelum installer berjalan. */
  prepareQuit: () => Promise<void>
  /** Pemasangan gagal setelah aplikasi dimatikan: jalankan ulang aplikasi supaya wall kembali tampil. */
  relaunch: () => void
}

function detectEnv(): UpdateEnv {
  let packageType: string | null = null
  try {
    const file = join(process.resourcesPath, 'package-type')
    if (existsSync(file)) packageType = readFileSync(file, 'utf8').trim() || null
  } catch {
    /* tidak ada = bukan paket deb/rpm */
  }
  return {
    platform: process.platform,
    isPackaged: app.isPackaged,
    portable: !!process.env['PORTABLE_EXECUTABLE_DIR'],
    appImage: !!process.env['APPIMAGE'],
    packageType
  }
}

/** Pesan error yang bisa dipahami operator. */
function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (/latest(-linux|-mac)?\.yml|404|Cannot find/i.test(msg)) {
    return 'Rilis terbaru belum menyediakan file pembaruan otomatis. Unduh manual dari halaman rilis.'
  }
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK|net::/i.test(msg)) {
    return 'Tidak bisa terhubung ke GitHub. Periksa koneksi internet komputer ini.'
  }
  if (/403|rate limit/i.test(msg)) return 'Batas permintaan ke GitHub tercapai. Coba lagi beberapa saat lagi.'
  if (/sha512|checksum/i.test(msg)) return 'File unduhan rusak (checksum tidak cocok). Coba unduh ulang.'
  return msg.split('\n')[0]!.slice(0, 300)
}

/**
 * Pembaruan aplikasi dari halaman Releases GitHub.
 * - Mode `auto` (installer Windows, AppImage, .deb): electron-updater memeriksa, mengunduh di latar belakang,
 *   dan memasang saat operator menekan "Pasang & mulai ulang" — tidak pernah memasang/me-restart sendiri,
 *   karena wall berjalan 24/7.
 * - Mode `manual` (portable, macOS tanpa tanda tangan, mode dev): hanya membandingkan versi lewat API GitHub
 *   dan membuka halaman unduhan.
 */
export class UpdateService {
  private status: UpdateStatus
  private firstTimer: NodeJS.Timeout | null = null
  private interval: NodeJS.Timeout | null = null
  private checking: Promise<Result> | null = null
  private downloading: Promise<Result> | null = null

  constructor(private readonly deps: UpdateServiceDeps) {
    const { mode, reason } = pickUpdateMode(detectEnv())
    this.status = { mode, ...(reason ? { reason } : {}), phase: 'idle', currentVersion: app.getVersion() }
    if (mode === 'auto') this.wireAutoUpdater()
  }

  get(): UpdateStatus {
    return this.status
  }

  private set(patch: Partial<UpdateStatus>, drop: Array<keyof UpdateStatus> = []): void {
    const next = { ...this.status, ...patch }
    for (const k of drop) delete next[k]
    this.status = next
    this.deps.onChange()
  }

  private wireAutoUpdater(): void {
    autoUpdater.logger = {
      info: (m: unknown) => log.info(String(m)),
      warn: (m: unknown) => log.warn(String(m)),
      error: (m: unknown) => log.error(String(m)),
      debug: () => undefined
    }
    // Unduh dan pasang dikendalikan sendiri (pengaturan + tombol operator).
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.allowDowngrade = false
    autoUpdater.on('download-progress', (p: ProgressInfo) => {
      this.set({
        phase: 'downloading',
        progress: { percent: p.percent, transferred: p.transferred, total: p.total, bytesPerSecond: p.bytesPerSecond }
      })
    })
    autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
      log.info(`versi ${info.version} selesai diunduh`)
      this.set({ phase: 'downloaded', ...this.infoFields(info) }, ['progress', 'error'])
    })
    autoUpdater.on('error', (err: Error) => {
      log.error('electron-updater', err)
      if (this.status.phase === 'installing') {
        // Aplikasi sudah dimatikan untuk dipasang tetapi installer gagal: hidupkan lagi supaya wall kembali tampil.
        this.deps.relaunch()
      }
    })
  }

  private infoFields(info: UpdateInfo): Partial<UpdateStatus> {
    const notes = releaseNotesText(info.releaseNotes)
    return {
      latestVersion: info.version,
      releaseUrl: `${RELEASES_URL}/tag/v${info.version}`,
      ...(notes ? { releaseNotes: notes } : {}),
      ...(info.releaseDate ? { releaseDate: info.releaseDate } : {})
    }
  }

  /** Jadwal pemeriksaan otomatis: sekali setelah mulai, lalu tiap 6 jam (selama "Periksa otomatis" aktif). */
  start(): void {
    this.firstTimer = setTimeout(() => {
      this.firstTimer = null
      if (this.deps.settings().autoCheck) void this.check()
    }, FIRST_CHECK_MS)
    this.interval = setInterval(() => {
      if (this.deps.settings().autoCheck) void this.check()
    }, CHECK_EVERY_MS)
  }

  stop(): void {
    if (this.firstTimer) clearTimeout(this.firstTimer)
    if (this.interval) clearInterval(this.interval)
    this.firstTimer = null
    this.interval = null
  }

  /** Pengaturan berubah: "Unduh otomatis" baru dinyalakan saat ada versi baru -> langsung unduh. */
  settingsChanged(): void {
    const s = this.deps.settings()
    if (s.autoDownload && this.status.mode === 'auto' && this.status.phase === 'available' && !this.status.error) void this.download()
  }

  check(): Promise<Result> {
    const busy = ['downloading', 'downloaded', 'installing'] as const
    if ((busy as readonly string[]).includes(this.status.phase)) return Promise.resolve({ ok: true })
    if (!this.checking) {
      this.checking = this.runCheck().finally(() => {
        this.checking = null
      })
    }
    return this.checking
  }

  private async runCheck(): Promise<Result> {
    this.set({ phase: 'checking' }, ['error'])
    try {
      const found = this.status.mode === 'auto' ? await this.checkAuto() : await this.checkManual()
      this.set({ lastCheckedAt: Date.now() })
      if (found && this.status.mode === 'auto' && this.deps.settings().autoDownload) void this.download()
      return { ok: true }
    } catch (err) {
      log.error('pemeriksaan pembaruan gagal', err)
      const error = friendlyError(err)
      this.set({ phase: 'error', error, lastCheckedAt: Date.now() })
      return { ok: false, error }
    }
  }

  /** true bila ada versi baru. */
  private async checkAuto(): Promise<boolean> {
    const res = await autoUpdater.checkForUpdates()
    const info = res?.updateInfo
    if (!res || !info || !res.isUpdateAvailable || compareVersions(info.version, this.status.currentVersion) <= 0) {
      this.set({ phase: 'not-available', ...(info ? this.infoFields(info) : {}) })
      return false
    }
    log.info(`versi baru tersedia: ${info.version}`)
    this.set({ phase: 'available', ...this.infoFields(info) })
    return true
  }

  private async checkManual(): Promise<boolean> {
    const url = `https://api.github.com/repos/${UPDATE_REPO.owner}/${UPDATE_REPO.repo}/releases/latest`
    const res = await net.fetch(url, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Video-Wall-NR-Updater' }
    })
    if (!res.ok) throw new Error(`GitHub API ${res.status}`)
    const rel = (await res.json()) as { tag_name?: unknown; body?: unknown; html_url?: unknown; published_at?: unknown }
    const version = typeof rel.tag_name === 'string' ? rel.tag_name.replace(/^v/i, '') : ''
    if (!version) throw new Error('Rilis terbaru tidak punya nomor versi')
    const notes = releaseNotesText(rel.body)
    const fields: Partial<UpdateStatus> = {
      latestVersion: version,
      releaseUrl: typeof rel.html_url === 'string' && rel.html_url.startsWith('https://github.com/') ? rel.html_url : RELEASES_URL,
      ...(notes ? { releaseNotes: notes } : {}),
      ...(typeof rel.published_at === 'string' ? { releaseDate: rel.published_at } : {})
    }
    const newer = compareVersions(version, this.status.currentVersion) > 0
    this.set({ phase: newer ? 'available' : 'not-available', ...fields })
    return newer
  }

  download(): Promise<Result> {
    if (this.status.mode !== 'auto') return Promise.resolve({ ok: false, error: 'Instalasi ini tidak bisa mengunduh pembaruan sendiri. Buka halaman unduhan.' })
    if (this.status.phase === 'downloaded') return Promise.resolve({ ok: true })
    if (this.status.phase !== 'available' && this.status.phase !== 'downloading') {
      return Promise.resolve({ ok: false, error: 'Belum ada versi baru. Periksa pembaruan dulu.' })
    }
    if (!this.downloading) {
      this.downloading = this.runDownload().finally(() => {
        this.downloading = null
      })
    }
    return this.downloading
  }

  private async runDownload(): Promise<Result> {
    this.set({ phase: 'downloading', progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 } }, ['error'])
    try {
      await autoUpdater.downloadUpdate()
      // 'update-downloaded' sudah mengubah status; jaga-jaga bila event datang terlambat.
      if (this.status.phase === 'downloading') this.set({ phase: 'downloaded' }, ['progress'])
      return { ok: true }
    } catch (err) {
      log.error('unduh pembaruan gagal', err)
      const error = friendlyError(err)
      // Tetap "tersedia" supaya tombol Unduh bisa dicoba lagi.
      this.set({ phase: 'available', error }, ['progress'])
      return { ok: false, error }
    }
  }

  /**
   * Pasang versi yang sudah diunduh lalu jalankan ulang aplikasi. Aplikasi dimatikan dengan rapi DULU
   * (preset disimpan, MediaMTX dihentikan) supaya installer tidak memutus penyimpanan atau mengunci file sidecar.
   */
  async install(): Promise<Result> {
    if (this.status.mode !== 'auto') return { ok: false, error: 'Instalasi ini tidak bisa memasang pembaruan sendiri.' }
    if (this.status.phase !== 'downloaded') return { ok: false, error: 'Versi baru belum selesai diunduh.' }
    this.set({ phase: 'installing' }, ['error'])
    log.info(`memasang versi ${this.status.latestVersion ?? '?'} — aplikasi ditutup lalu dijalankan ulang`)
    // Beri UI kesempatan menampilkan "Memasang…" sebelum jendela ditutup.
    setTimeout(() => {
      void this.deps
        .prepareQuit()
        .catch((err) => log.error('persiapan tutup sebelum update gagal', err))
        .then(() => {
          const watchdog = setTimeout(() => {
            log.error('installer tidak berjalan — aplikasi dijalankan ulang')
            this.deps.relaunch()
          }, INSTALL_WATCHDOG_MS)
          watchdog.unref()
          // isSilent: installer tanpa dialog (Windows tetap meminta izin administrator); isForceRunAfter: buka lagi setelahnya.
          autoUpdater.quitAndInstall(true, true)
        })
    }, 400)
    return { ok: true }
  }

  /** Buka halaman unduhan versi terbaru di browser. */
  async openReleasePage(): Promise<Result> {
    const url = this.status.releaseUrl ?? RELEASES_URL
    if (!url.startsWith('https://github.com/')) return { ok: false, error: 'Alamat rilis tidak valid' }
    await shell.openExternal(url)
    return { ok: true }
  }
}
