import { overlapsAny, snapLines, snapRect, type SnapEdges, type URect } from './snap'
import type { MonitorLayout } from './types'

export type DragKind = 'move' | { left?: boolean; right?: boolean; top?: boolean; bottom?: boolean }

/**
 * Cara panel ditempatkan saat dilepas:
 * - `move`  : digeser dengan ukuran tetap
 * - `fit`   : ukuran menyesuaikan slot kosong di bawah kursor
 * - `swap`  : bertukar tempat (dan ukuran) dengan panel di bawah kursor
 * - `resize`: diubah ukurannya lewat pegangan tepi/sudut
 */
export type DragMode = 'move' | 'fit' | 'swap' | 'resize'

export interface DragInput {
  tileId: string
  kind: DragKind
  /** Posisi panel saat mulai ditarik (unit grid). */
  start: URect
  monitor: Pick<MonitorLayout, 'cols' | 'rows' | 'bezel'> & { tiles: ReadonlyArray<URect & { id: string }> }
  /** Ukuran satu unit grid dalam piksel. */
  unit: { x: number; y: number }
  snap: boolean
  /** Ambang magnet dalam piksel layar. */
  snapPx: number
  /** Titik yang dipegang kursor saat mulai menarik (unit grid, pecahan). Tanpa ini: tengah panel. */
  grab?: { x: number; y: number }
  /**
   * true = saat digeser ke area kosong, panel selalu mengisi penuh slot kosong di bawah kursor.
   * false = ukuran dipertahankan selama muat; baru menyesuaikan slot bila tidak muat.
   */
  fill?: boolean
}

export interface DragResult {
  rect: URect
  valid: boolean
  mode: DragMode
  /** Diisi pada mode `swap`: panel lain dan tempat barunya (posisi awal panel yang ditarik). */
  swap?: { tileId: string; rect: URect }
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

const contains = (r: URect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h

const sameRect = (a: URect, b: URect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h

/**
 * Telusuri persegi kosong (tidak menabrak `obstacles`) yang memuat sel (cx, cy): untuk setiap rentang baris
 * yang memuat sel itu, dipanggil sekali dengan persegi selebar mungkin. Kompleksitas O(rows² + cols·rows),
 * cukup ringan untuk dihitung setiap gerakan mouse bahkan di grid 384×384.
 */
export function forEachFreeRect(
  cols: number,
  rows: number,
  obstacles: readonly URect[],
  cx: number,
  cy: number,
  visit: (r: URect) => void
): void {
  if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return
  const occ = new Uint8Array(cols * rows)
  for (const o of obstacles) {
    const x0 = Math.max(0, o.x)
    const y0 = Math.max(0, o.y)
    const x1 = Math.min(cols, o.x + o.w)
    const y1 = Math.min(rows, o.y + o.h)
    for (let y = y0; y < y1; y++) occ.fill(1, y * cols + x0, y * cols + x1)
  }
  const free = (x: number, y: number): boolean => occ[y * cols + x] === 0
  if (!free(cx, cy)) return

  // Untuk tiap baris: batas kiri (inklusif) dan kanan (eksklusif) potongan kosong yang memuat kolom cx.
  const lo = new Int32Array(rows)
  const hi = new Int32Array(rows)
  for (let y = 0; y < rows; y++) {
    if (!free(cx, y)) continue
    let l = cx
    while (l > 0 && free(l - 1, y)) l--
    let r = cx + 1
    while (r < cols && free(r, y)) r++
    lo[y] = l
    hi[y] = r
  }

  let topL = 0
  let topR = cols
  for (let t = cy; t >= 0 && free(cx, t); t--) {
    topL = Math.max(topL, lo[t]!)
    topR = Math.min(topR, hi[t]!)
    let l = topL
    let r = topR
    // Baris t..cy-1 sudah tercakup di topL/topR; perpanjang ke bawah mulai dari cy.
    for (let b = cy; b < rows && free(cx, b); b++) {
      if (b > t) {
        l = Math.max(l, lo[b]!)
        r = Math.min(r, hi[b]!)
      }
      visit({ x: l, y: t, w: r - l, h: b - t + 1 })
    }
  }
}

/** Slot kosong terbesar yang memuat sel (cx, cy); seri dipecah dengan rasio yang paling mirip `prefer`. */
export function largestFreeRect(
  cols: number,
  rows: number,
  obstacles: readonly URect[],
  cx: number,
  cy: number,
  prefer?: { w: number; h: number }
): URect | null {
  let best: URect | null = null
  let bestArea = 0
  let bestAspect = Infinity
  const target = prefer ? prefer.w / prefer.h : 1
  forEachFreeRect(cols, rows, obstacles, cx, cy, (r) => {
    const area = r.w * r.h
    const aspect = Math.abs(Math.log(r.w / r.h / target))
    if (area > bestArea || (area === bestArea && aspect < bestAspect)) {
      best = r
      bestArea = area
      bestAspect = aspect
    }
  })
  return best
}

/**
 * Tempat terdekat dari `desired` (ukurannya tetap) di dalam area kosong yang memuat sel (cx, cy).
 * null bila tidak ada area kosong yang cukup besar untuk ukuran panel.
 */
function nearestFit(cols: number, rows: number, obstacles: readonly URect[], cx: number, cy: number, desired: URect): URect | null {
  let best: URect | null = null
  let bestDist = Infinity
  forEachFreeRect(cols, rows, obstacles, cx, cy, (g) => {
    if (g.w < desired.w || g.h < desired.h) return
    const x = clamp(desired.x, g.x, g.x + g.w - desired.w)
    const y = clamp(desired.y, g.y, g.y + g.h - desired.h)
    const dist = Math.abs(x - desired.x) + Math.abs(y - desired.y)
    if (dist < bestDist) {
      best = { x, y, w: desired.w, h: desired.h }
      bestDist = dist
    }
  })
  return best
}

/**
 * Posisi baru panel dari gerakan mouse (dx, dy piksel). Magnet dihitung pada posisi PECAHAN sebelum
 * dibulatkan; bila dibulatkan dulu, jarak ke garis selalu >= 1 unit dan magnet tidak pernah aktif.
 *
 * Saat digeser (`move`), sel di bawah kursor menentukan hasilnya:
 * - di atas panel lain  -> kedua panel bertukar tempat dan ukuran;
 * - di area kosong      -> ukuran tetap bila muat (digeser ke posisi terdekat yang muat),
 *                          selain itu (atau bila `fill`) panel mengisi slot kosong di bawah kursor.
 */
export function computeDrag(d: DragInput, dx: number, dy: number): DragResult {
  const { cols, rows } = d.monitor
  const fx = dx / d.unit.x
  const fy = dy / d.unit.y
  const others = d.monitor.tiles.filter((t) => t.id !== d.tileId)

  if (d.kind === 'move') {
    const grab = d.grab ?? { x: d.start.x + d.start.w / 2, y: d.start.y + d.start.h / 2 }
    const cx = clamp(Math.floor(grab.x + fx), 0, cols - 1)
    const cy = clamp(Math.floor(grab.y + fy), 0, rows - 1)

    const target = others.find((o) => contains(o, cx, cy))
    if (target) {
      const rect = { x: target.x, y: target.y, w: target.w, h: target.h }
      return { rect, valid: true, mode: 'swap', swap: { tileId: target.id, rect: { ...d.start } } }
    }

    const desired = moveRect(d, fx, fy, others)
    const inOwnSlot = contains(d.start, cx, cy)
    if (!d.fill || inOwnSlot) {
      if (!overlapsAny(desired, others)) return { rect: desired, valid: true, mode: 'move' }
      const near = nearestFit(cols, rows, others, cx, cy, desired)
      if (near) return { rect: near, valid: true, mode: 'move' }
      if (inOwnSlot) return { rect: { ...d.start }, valid: true, mode: 'move' }
    }

    // Slot kosong di bawah kursor. Tempat asal panel dihitung terisi supaya slot tujuan tidak "melebar"
    // menyatu dengan tempat yang sedang ditinggalkan.
    const blockers = inOwnSlot ? others : [...others, d.start]
    const slot = largestFreeRect(cols, rows, blockers, cx, cy, d.start)
    if (!slot) return { rect: desired, valid: false, mode: 'move' }
    const sameSize = slot.w === d.start.w && slot.h === d.start.h
    return { rect: slot, valid: true, mode: sameSize ? 'move' : 'fit' }
  }

  let l = d.start.x
  let rt = d.start.x + d.start.w
  let t = d.start.y
  let b = d.start.y + d.start.h
  if (d.kind.left) l = clamp(l + fx, 0, rt - 1)
  if (d.kind.right) rt = clamp(rt + fx, l + 1, cols)
  if (d.kind.top) t = clamp(t + fy, 0, b - 1)
  if (d.kind.bottom) b = clamp(b + fy, t + 1, rows)
  let r: URect = { x: l, y: t, w: rt - l, h: b - t }
  if (d.snap) r = snapRect(r, snapLines(d.monitor, others), { x: d.snapPx / d.unit.x, y: d.snapPx / d.unit.y }, d.kind)

  // Bulatkan TEPI supaya tepi yang menempel tetap tepat di garis, lalu jaga di dalam monitor.
  const x = clamp(Math.round(r.x), 0, cols - 1)
  const y = clamp(Math.round(r.y), 0, rows - 1)
  const right = clamp(Math.round(r.x + r.w), x + 1, cols)
  const bottom = clamp(Math.round(r.y + r.h), y + 1, rows)
  const rect = { x, y, w: right - x, h: bottom - y }
  return { rect, valid: !overlapsAny(rect, others), mode: 'resize' }
}

/** Geser dengan ukuran tetap: magnet (bila aktif), pembulatan tepi, lalu dijaga di dalam monitor. */
function moveRect(d: DragInput, fx: number, fy: number, others: readonly URect[]): URect {
  const { cols, rows } = d.monitor
  let r: URect = { ...d.start, x: clamp(d.start.x + fx, 0, cols - d.start.w), y: clamp(d.start.y + fy, 0, rows - d.start.h) }
  if (d.snap) {
    const edges: SnapEdges = 'move'
    r = snapRect(r, snapLines(d.monitor, others), { x: d.snapPx / d.unit.x, y: d.snapPx / d.unit.y }, edges)
  }
  const x = clamp(Math.round(r.x), 0, cols - d.start.w)
  const y = clamp(Math.round(r.y), 0, rows - d.start.h)
  return { x, y, w: d.start.w, h: d.start.h }
}

/** true bila hasil seret tidak mengubah apa pun. */
export function isNoopDrag(start: URect, res: DragResult): boolean {
  return res.mode !== 'swap' && sameRect(start, res.rect)
}
