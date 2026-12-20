import { z } from 'zod'
import { addTile, removeTile } from './editor'
import { LAYOUT_FACTOR, MAX_GRID, SourceSchema } from './schema'
import { overlapsAny } from './snap'
import { applyTemplate, TEMPLATE_IDS } from './templates'
import { scaleTileContent } from './contentScale'
import { isNativeSource } from './native'
import type { EditResult, MonitorLayout, Preset, Source, Tile } from './types'

/** Faktor kehalusan Mode Bebas: grid monitor dikali 8. */
export const FREE_FACTOR = LAYOUT_FACTOR.free

export type LayoutMode = MonitorLayout['layoutMode']

const tileId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
const int = z.number().int()

/** Operasi edit dari jendela wall. Monitor TIDAK ada di payload: main mengambilnya dari jendela pengirim. */
export const WallEditSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('setSource'), tileId, input: z.string().max(2048) }),
  /** Sumber lengkap (dari Inspector Operator): jenis dipilih eksplisit, tanpa deteksi URL. */
  z.object({ op: z.literal('setSourceConfig'), tileId, source: SourceSchema }),
  z.object({ op: z.literal('setLabel'), tileId, label: z.string().max(80) }),
  z.object({ op: z.literal('setZoom'), tileId, zoom: z.number().min(0.25).max(5) }),
  z.object({ op: z.literal('setReloadMinutes'), tileId, minutes: int.min(0).max(10080) }),
  z.object({ op: z.literal('setIgnoreCert'), tileId, value: z.boolean() }),
  z.object({ op: z.literal('removeTile'), tileId }),
  /** `near`: panel yang dibelah dua bila monitor penuh (panel aktif / panel asal tab baru). */
  z.object({ op: z.literal('addTile'), near: tileId.optional() }),
  /** `scaleContent`: ukuran isi (zoom web, huruf jam/ticker) ikut diskalakan sebanding perubahan ukuran panel. */
  z.object({ op: z.literal('moveResize'), tileId, x: int.min(0), y: int.min(0), w: int.min(1), h: int.min(1), scaleContent: z.boolean().optional() }),
  /** Tukar tempat dan ukuran dua panel (seret panel ke atas panel lain). */
  z.object({ op: z.literal('swapTiles'), tileId, otherId: tileId, scaleContent: z.boolean().optional() }),
  z.object({ op: z.literal('setLayoutMode'), mode: z.enum(['grid', 'fine', 'free']) }),
  z.object({ op: z.literal('setBezel'), cols: int.min(1).max(8), rows: int.min(1).max(8) }),
  z.object({ op: z.literal('applyTemplate'), template: z.enum(TEMPLATE_IDS) })
])

export type WallEdit = z.infer<typeof WallEditSchema>
/** Operasi yang bisa diterapkan langsung (setSource/setSourceConfig perlu deteksi URL + vault di main dulu). */
export type PanelEdit = Exclude<WallEdit, { op: 'setSource' | 'setSourceConfig' }>

const NOT_FOUND = { ok: false, error: 'Panel tidak ditemukan di monitor ini' } as const

function monitorOf(preset: Preset, slot: number): MonitorLayout | undefined {
  return preset.monitors.find((m) => m.slot === slot)
}

function tileIn(preset: Preset, slot: number, id: string): Tile | undefined {
  return monitorOf(preset, slot)?.tiles.find((t) => t.id === id)
}

function withMonitor(preset: Preset, slot: number, fn: (m: MonitorLayout) => MonitorLayout): Preset {
  return { ...preset, monitors: preset.monitors.map((m) => (m.slot === slot ? fn(m) : m)) }
}

function withTile(preset: Preset, slot: number, id: string, fn: (t: Tile) => Tile): Preset {
  return withMonitor(preset, slot, (m) => ({ ...m, tiles: m.tiles.map((t) => (t.id === id ? fn(t) : t)) }))
}

export function setTileSource(preset: Preset, slot: number, id: string, source: Source): EditResult {
  if (!tileIn(preset, slot, id)) return NOT_FOUND
  // Jenis sumber berganti (mis. web -> jam): acuan Skala isi lama (zoom vs ukuran huruf) tidak berlaku lagi.
  return {
    ok: true,
    preset: withTile(preset, slot, id, ({ scaleBase, ...t }) =>
      scaleBase && t.source.type === source.type ? { ...t, scaleBase, source } : { ...t, source }
    )
  }
}

function placeTile(t: Tile, rect: { x: number; y: number; w: number; h: number }, scale: boolean | undefined, grid: { cols: number; rows: number }): Tile {
  return { ...(scale ? scaleTileContent(t, rect, grid) : t), ...rect }
}

function hasOverlap(tiles: readonly Tile[]): boolean {
  return tiles.some((a, i) => overlapsAny(a, tiles.slice(i + 1)))
}

const MODE_NAME: Record<LayoutMode, string> = { grid: 'Grid', fine: 'Halus', free: 'Bebas' }

function changeLayoutMode(preset: Preset, slot: number, mode: LayoutMode): EditResult {
  const m = monitorOf(preset, slot)
  if (!m) return { ok: false, error: 'Monitor tidak dikenal' }
  if (m.layoutMode === mode) return { ok: true, preset }
  const from = LAYOUT_FACTOR[m.layoutMode]
  const to = LAYOUT_FACTOR[mode]

  if (to > from) {
    // Lebih rapat: kalikan (tanpa kehilangan posisi/ukuran).
    const f = to / from
    if (m.cols * f > MAX_GRID || m.rows * f > MAX_GRID) {
      return { ok: false, error: `Grid terlalu besar untuk Mode ${MODE_NAME[mode]} (maks ${Math.floor(MAX_GRID / f)} kolom/baris)` }
    }
    return {
      ok: true,
      preset: withMonitor(preset, slot, () => ({
        ...m,
        layoutMode: mode,
        cols: m.cols * f,
        rows: m.rows * f,
        tiles: m.tiles.map((t) => ({ ...t, x: t.x * f, y: t.y * f, w: t.w * f, h: t.h * f }))
      }))
    }
  }

  // Lebih kasar: bulatkan TEPI (bukan lebar) supaya panel bersebelahan tetap bersebelahan.
  const f = from / to
  const cols = Math.max(1, Math.round(m.cols / f))
  const rows = Math.max(1, Math.round(m.rows / f))
  const edge = (v: number, max: number): number => Math.min(max, Math.round(v / f))
  const tiles = m.tiles.map((t) => {
    const x = Math.min(edge(t.x, cols), cols - 1)
    const y = Math.min(edge(t.y, rows), rows - 1)
    return { ...t, x, y, w: Math.max(1, edge(t.x + t.w, cols) - x), h: Math.max(1, edge(t.y + t.h, rows) - y) }
  })
  if (hasOverlap(tiles)) {
    return {
      ok: false,
      error: `Tidak bisa pindah ke Mode ${MODE_NAME[mode]}: ada panel yang akan bertumpuk karena terlalu kecil. Rapikan panel dulu.`
    }
  }
  return { ok: true, preset: withMonitor(preset, slot, () => ({ ...m, layoutMode: mode, cols, rows, tiles })) }
}

export function applyWallEdit(preset: Preset, slot: number, edit: PanelEdit): EditResult {
  switch (edit.op) {
    case 'setZoom':
    case 'setReloadMinutes': {
      const tile = tileIn(preset, slot, edit.tileId)
      if (!tile) return NOT_FOUND
      if (tile.source.type !== 'web') return { ok: false, error: 'Zoom dan refresh otomatis hanya untuk halaman web' }
      const src = tile.source
      const next =
        edit.op === 'setZoom' ? { ...src, zoom: Math.round(edit.zoom * 100) / 100 } : { ...src, reloadMinutes: edit.minutes }
      return { ok: true, preset: withTile(preset, slot, edit.tileId, (t) => ({ ...t, source: next })) }
    }
    case 'setIgnoreCert': {
      const tile = tileIn(preset, slot, edit.tileId)
      if (!tile) return NOT_FOUND
      const src = tile.source
      if (src.type === 'empty' || src.type === 'rtsp' || isNativeSource(src)) {
        return { ok: false, error: 'Opsi sertifikat hanya untuk sumber http(s)' }
      }
      const { ignoreCertErrors: _drop, ...rest } = src
      const next = (edit.value ? { ...rest, ignoreCertErrors: true } : rest) as Source
      return { ok: true, preset: withTile(preset, slot, edit.tileId, (t) => ({ ...t, source: next })) }
    }
    case 'setLabel':
      if (!tileIn(preset, slot, edit.tileId)) return NOT_FOUND
      return { ok: true, preset: withTile(preset, slot, edit.tileId, (t) => ({ ...t, label: edit.label.trim() })) }
    case 'removeTile':
      if (!tileIn(preset, slot, edit.tileId)) return NOT_FOUND
      return { ok: true, preset: removeTile(preset, edit.tileId) }
    case 'addTile': {
      if (!monitorOf(preset, slot)) return { ok: false, error: 'Monitor tidak dikenal' }
      const res = addTile(preset, slot, edit.near)
      if (!res.tileId) {
        return { ok: false, error: edit.near ? 'Monitor penuh dan panel ini terlalu kecil untuk dibelah.' : 'Monitor penuh. Klik panel yang mau dibelah dua, atau hapus/perkecil panel lain.' }
      }
      return { ok: true, preset: res.preset, tileId: res.tileId }
    }
    case 'moveResize': {
      const m = monitorOf(preset, slot)
      if (!m || !tileIn(preset, slot, edit.tileId)) return NOT_FOUND
      const rect = { x: edit.x, y: edit.y, w: edit.w, h: edit.h }
      if (rect.x + rect.w > m.cols || rect.y + rect.h > m.rows) return { ok: false, error: 'Panel keluar dari area monitor' }
      if (overlapsAny(rect, m.tiles.filter((t) => t.id !== edit.tileId))) {
        return { ok: false, error: 'Panel bertumpuk dengan panel lain' }
      }
      return { ok: true, preset: withTile(preset, slot, edit.tileId, (t) => placeTile(t, rect, edit.scaleContent, m)) }
    }
    case 'swapTiles': {
      const a = tileIn(preset, slot, edit.tileId)
      const b = tileIn(preset, slot, edit.otherId)
      if (!a || !b) return NOT_FOUND
      if (a.id === b.id) return { ok: true, preset }
      const grid = monitorOf(preset, slot)!
      const ra = { x: a.x, y: a.y, w: a.w, h: a.h }
      const rb = { x: b.x, y: b.y, w: b.w, h: b.h }
      return {
        ok: true,
        preset: withMonitor(preset, slot, (m) => ({
          ...m,
          tiles: m.tiles.map((t) => (t.id === a.id ? placeTile(t, rb, edit.scaleContent, grid) : t.id === b.id ? placeTile(t, ra, edit.scaleContent, grid) : t))
        }))
      }
    }
    case 'setLayoutMode':
      return changeLayoutMode(preset, slot, edit.mode)
    case 'setBezel':
      if (!monitorOf(preset, slot)) return { ok: false, error: 'Monitor tidak dikenal' }
      return { ok: true, preset: withMonitor(preset, slot, (m) => ({ ...m, bezel: { cols: edit.cols, rows: edit.rows } })) }
    case 'applyTemplate':
      return applyTemplate(preset, slot, edit.template)
  }
}
