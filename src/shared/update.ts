/**
 * Logika murni fitur pembaruan aplikasi (tanpa Electron) supaya bisa dites:
 * pemilihan mode, perbandingan versi, dan pembersihan catatan rilis.
 */

/** Repositori GitHub tempat rilis diterbitkan (sama dengan `publish` di electron-builder.yml). */
export const UPDATE_REPO = { owner: 'DejavuNapster', repo: 'Video_Wall_NR' } as const
export const RELEASES_URL = `https://github.com/${UPDATE_REPO.owner}/${UPDATE_REPO.repo}/releases`

export type UpdatePhase = 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'installing' | 'error'

/**
 * - `auto`  : unduh dan pasang langsung dari aplikasi (installer Windows, AppImage, .deb)
 * - `manual`: hanya memberi tahu ada versi baru dan membuka halaman unduhan (portable, macOS, mode dev)
 */
export type UpdateMode = 'auto' | 'manual'

export interface UpdateProgress {
  percent: number
  transferred: number
  total: number
  bytesPerSecond: number
}

export interface UpdateStatus {
  mode: UpdateMode
  /** Alasan mode manual (ditampilkan di Pengaturan). */
  reason?: string
  phase: UpdatePhase
  currentVersion: string
  latestVersion?: string
  /** Catatan rilis versi terbaru, teks polos. */
  releaseNotes?: string
  releaseDate?: string
  /** Halaman rilis versi terbaru (untuk unduh manual). */
  releaseUrl?: string
  progress?: UpdateProgress
  error?: string
  /** Waktu (ms) pemeriksaan terakhir selesai. */
  lastCheckedAt?: number
}

export interface UpdateEnv {
  platform: string
  isPackaged: boolean
  /** Windows portable (electron-builder mengisi env PORTABLE_EXECUTABLE_DIR). */
  portable: boolean
  /** Linux AppImage (env APPIMAGE). */
  appImage: boolean
  /** Isi resources/package-type (deb/rpm/pacman) bila ada. */
  packageType: string | null
}

/** Mode pembaruan yang mungkin di instalasi ini. */
export function pickUpdateMode(env: UpdateEnv): { mode: UpdateMode; reason?: string } {
  if (!env.isPackaged) {
    return { mode: 'manual', reason: 'Mode pengembangan: pembaruan hanya diperiksa, tidak dipasang.' }
  }
  if (env.platform === 'win32' && env.portable) {
    return {
      mode: 'manual',
      reason: 'Versi portable tidak bisa memperbarui dirinya sendiri. Unduh file portable baru, atau pakai versi installer (Setup) agar bisa update langsung dari aplikasi.'
    }
  }
  if (env.platform === 'darwin') {
    return { mode: 'manual', reason: 'macOS: aplikasi belum ditandatangani Apple, jadi versi baru dipasang manual dari file .dmg.' }
  }
  if (env.platform === 'linux' && !env.appImage && !env.packageType) {
    return { mode: 'manual', reason: 'Jenis instalasi Linux ini tidak dikenali (bukan AppImage atau .deb).' }
  }
  return { mode: 'auto' }
}

/** Bagian angka versi (mis. "v0.2.13-beta.1" -> [0, 2, 13] + prerelease "beta.1"). */
function parseVersion(v: string): { nums: number[]; pre: string } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(v.trim())
  if (!m) return null
  return { nums: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ?? '' }
}

/** >0 bila a lebih baru dari b, <0 bila lebih lama, 0 bila sama / tidak bisa dibaca. Versi rilis > prerelease. */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a)
  const pb = parseVersion(b)
  if (!pa || !pb) return 0
  for (let i = 0; i < 3; i++) {
    const d = pa.nums[i]! - pb.nums[i]!
    if (d !== 0) return d
  }
  if (pa.pre === pb.pre) return 0
  if (!pa.pre) return 1
  if (!pb.pre) return -1
  return pa.pre < pb.pre ? -1 : 1
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' }

/**
 * Catatan rilis dari electron-updater (HTML dari GitHub, atau array per versi) / API GitHub (Markdown)
 * menjadi teks polos yang aman ditampilkan, maksimal `max` karakter.
 */
export function releaseNotesText(notes: unknown, max = 4000): string | undefined {
  let raw = ''
  if (typeof notes === 'string') raw = notes
  else if (Array.isArray(notes)) {
    raw = notes
      .map((n) => (n && typeof n === 'object' && typeof (n as { note?: unknown }).note === 'string' ? (n as { note: string }).note : ''))
      .filter(Boolean)
      .join('\n\n')
  }
  if (!raw.trim()) return undefined
  const text = raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\/\s*li\s*>/gi, '')
    .replace(/<\/\s*(p|div|h[1-6]|ul|ol)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#39|[a-z]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    // Markdown ringan: judul dan penekanan tidak perlu simbolnya.
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text
}

/** "12,3 MB" */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const v = n / 1024 ** i
  return `${v.toLocaleString('id-ID', { maximumFractionDigits: i === 0 ? 0 : 1 })} ${units[i]}`
}
