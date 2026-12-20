/**
 * Orientasi isi panel jam & teks berjalan — logika murni, bisa diuji di node.
 * `auto` mengikuti bentuk panel: lebih tinggi daripada lebar = vertikal.
 */
import type { CONTENT_ORIENTATIONS } from './schema'
import type { Source } from './types'

export type ContentOrientation = (typeof CONTENT_ORIENTATIONS)[number]
export type Axis = 'horizontal' | 'vertical'

type TickerLike = Pick<Extract<Source, { type: 'ticker' }>, 'orientation' | 'motion'>

export function resolveOrientation(o: ContentOrientation | undefined, width: number, height: number): Axis {
  if (o === 'horizontal' || o === 'vertical') return o
  return height > width ? 'vertical' : 'horizontal'
}

/**
 * Ticker vertikal digambar sebagai strip mendatar yang diputar 90° searah jarum jam: teks dibaca dari atas ke
 * bawah dan gerak "Kiri" menjadi naik. Gerak "Naik" sudah mengalir vertikal (pesan bersusun), jadi tidak diputar.
 */
export function tickerRotated(s: TickerLike, width: number, height: number): boolean {
  return s.motion !== 'up' && resolveOrientation(s.orientation, width, height) === 'vertical'
}

/** Tinggi baris teks ticker relatif ke ukuran huruf (lineHeight di TickerView). */
export const TICKER_LINE = 1.3

/**
 * Ukuran huruf ticker yang muat di panel: dibatasi sisi pendek strip (tinggi panel, atau lebarnya bila diputar)
 * supaya teks tidak terpotong saat panel diperkecil.
 */
export function tickerFitFont(s: TickerLike & { fontSize: number }, width: number, height: number): number {
  const across = tickerRotated(s, width, height) ? width : height
  const max = Math.max(8, Math.floor((across * 0.9) / TICKER_LINE))
  return Math.min(s.fontSize, max)
}

/**
 * Tata letak jam:
 * - `row`    : jam dan tanggal sebaris (strip lebar dan pendek)
 * - `stack`  : tanggal di bawah jam (bentuk biasa)
 * - `column` : jam, menit, detik bersusun ke bawah, lalu tanggal per baris (panel tegak)
 */
export type ClockLayout = 'row' | 'stack' | 'column'

/** Strip selebar ini (lebar ÷ tinggi) atau lebih menaruh tanggal di samping jam. */
export const CLOCK_ROW_RATIO = 3.5

export function clockLayout(o: ContentOrientation | undefined, showDate: boolean, width: number, height: number): ClockLayout {
  if (resolveOrientation(o, width, height) === 'vertical') return 'column'
  return showDate && height > 0 && width / height >= CLOCK_ROW_RATIO ? 'row' : 'stack'
}

/**
 * Perkiraan bentuk panel dalam piksel dari ukuran grid, untuk keputusan orientasi di luar layar wall
 * (mis. skala isi di proses main). Monitor dianggap 16:9.
 */
export function gridAspectSize(w: number, h: number, grid: { cols: number; rows: number }): { width: number; height: number } {
  return { width: (w / grid.cols) * 16, height: (h / grid.rows) * 9 }
}
