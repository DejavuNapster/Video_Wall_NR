import { gridAspectSize, tickerRotated } from './orientation'
import type { Source, Tile } from './types'

const clampNum = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

type Size = { w: number; h: number }
type Grid = { cols: number; rows: number }

/** Nilai isi yang ikut diskalakan: zoom web, huruf jam/ticker. Video menyesuaikan sendiri (object-fit: contain). */
export function contentValue(source: Source): number | null {
  if (source.type === 'web') return source.zoom
  if (source.type === 'clock' || source.type === 'ticker') return source.fontSize
  return null
}

function withValue(source: Source, raw: number): Source {
  switch (source.type) {
    case 'web': {
      const zoom = clampNum(Math.round(raw * 100) / 100, 0.25, 5)
      return zoom === source.zoom ? source : { ...source, zoom }
    }
    case 'clock': {
      const fontSize = clampNum(Math.round(raw), 16, 288)
      return fontSize === source.fontSize ? source : { ...source, fontSize }
    }
    case 'ticker': {
      const fontSize = clampNum(Math.round(raw), 12, 288)
      return fontSize === source.fontSize ? source : { ...source, fontSize }
    }
    default:
      return source
  }
}

/**
 * Pindahkan/ubah ukuran panel ke `rect` dan skalakan isinya terhadap ACUAN panel (lihat `scaleBase` di skema):
 * - web   : zoom acuan × rasio terkecil lebar/tinggi (seperti object-fit: contain)
 * - jam   : huruf acuan × rasio terkecil lebar/tinggi
 * - ticker: huruf acuan × rasio sisi pendek strip (tinggi; lebar bila ticker vertikal/diputar). Bila orientasi
 *           berubah (mis. Otomatis dan panel jadi tegak), acuan dimulai ulang dari ukuran huruf sekarang.
 * Karena selalu dihitung dari acuan (bukan dikalikan bertahap), panel yang dikecilkan lalu dibesarkan kembali
 * mendapat isi semula, dan batas minimum/maksimum zoom tidak membuat isi "tertinggal" kecil.
 */
export function scaleTileContent<T extends Pick<Tile, 'w' | 'h' | 'source' | 'scaleBase'>>(tile: T, rect: Size, grid: Grid): T {
  const cur = contentValue(tile.source)
  if (cur === null) return tile
  const fw = (v: number): number => Math.min(1, v / grid.cols)
  const fh = (v: number): number => Math.min(1, v / grid.rows)
  const base = tile.scaleBase && tile.scaleBase.applied === cur ? tile.scaleBase : { w: fw(tile.w), h: fh(tile.h), value: cur, applied: cur }
  const kw = fw(rect.w) / base.w
  const kh = fh(rect.h) / base.h
  let k = Math.min(kw, kh)
  if (tile.source.type === 'ticker') {
    const rotated = (w: number, h: number): boolean => {
      const px = gridAspectSize(w, h, { cols: 1, rows: 1 })
      return tickerRotated(tile.source as Extract<Source, { type: 'ticker' }>, px.width, px.height)
    }
    const now = rotated(fw(rect.w), fh(rect.h))
    if (now !== rotated(base.w, base.h)) {
      return { ...tile, scaleBase: { w: fw(rect.w), h: fh(rect.h), value: cur, applied: cur } }
    }
    k = now ? kw : kh
  }
  const source = withValue(tile.source, base.value * k)
  const applied = contentValue(source) ?? cur
  return { ...tile, source, scaleBase: { ...base, applied } }
}
