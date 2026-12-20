import { describe, expect, it } from 'vitest'
import { computeDrag, largestFreeRect } from '@shared/dragMath'

// Mode Bebas 96x64, 1 unit = 16 px; panel lain di 48..96; garis bezel di 48.
const monitor = {
  cols: 96,
  rows: 64,
  bezel: { cols: 1, rows: 1 },
  tiles: [
    { id: 'a', x: 0, y: 0, w: 40, h: 32 },
    { id: 'b', x: 48, y: 0, w: 48, h: 32 }
  ]
}
const base = { tileId: 'a', start: { x: 0, y: 0, w: 40, h: 32 }, monitor, unit: { x: 16, y: 16 }, snapPx: 12 }

describe('computeDrag', () => {
  it('magnet menarik tepi yang masih di dalam 12 px ke garis terdekat (sebelum dibulatkan)', () => {
    // geser 8 px (0,5 unit): tanpa magnet dibulatkan ke 1, dengan magnet kembali ke 0
    expect(computeDrag({ ...base, kind: 'move', snap: false }, 8, 0).rect.x).toBe(1)
    expect(computeDrag({ ...base, kind: 'move', snap: true }, 8, 0).rect.x).toBe(0)
  })

  it('magnet menempelkan tepi kanan ke panel tetangga saat ubah ukuran', () => {
    // tepi kanan 40 -> ditarik 118 px (7,375 unit) = 47,375: 0,625 unit (10 px) dari 48 -> menempel
    const r = computeDrag({ ...base, kind: { right: true }, snap: true }, 118, 0)
    expect(r.rect).toEqual({ x: 0, y: 0, w: 48, h: 32 })
    expect(r.valid).toBe(true)
  })

  it('di luar ambang hanya dibulatkan', () => {
    // 6 unit (96 px) -> tepi kanan 46, jauh dari 48 (32 px)
    expect(computeDrag({ ...base, kind: { right: true }, snap: true }, 96, 0).rect.w).toBe(46)
  })

  it('tumpukan ditandai tidak valid', () => {
    const r = computeDrag({ ...base, kind: { right: true }, snap: false }, 16 * 20, 0)
    expect(r.rect.w).toBe(60)
    expect(r.valid).toBe(false)
  })

  it('tidak pernah keluar dari monitor dan ukuran minimal 1', () => {
    expect(computeDrag({ ...base, kind: 'move', snap: false }, -500, -500).rect).toMatchObject({ x: 0, y: 0 })
    expect(computeDrag({ ...base, kind: { right: true }, snap: false }, -5000, 0).rect.w).toBe(1)
    expect(computeDrag({ ...base, kind: 'move', snap: false }, 0, 5000).rect.y).toBe(32)
  })
})

describe('computeDrag: geser ke slot kosong / tukar panel', () => {
  // Grid 12x8: kiri penuh setinggi monitor (a), kanan atas (b), kanan bawah kosong 6x4.
  const grid = {
    cols: 12,
    rows: 8,
    bezel: { cols: 1, rows: 1 },
    tiles: [
      { id: 'a', x: 0, y: 0, w: 6, h: 8 },
      { id: 'b', x: 6, y: 0, w: 6, h: 4 }
    ]
  }
  const unit = { x: 100, y: 100 }
  const dragA = { tileId: 'a', kind: 'move' as const, start: { x: 0, y: 0, w: 6, h: 8 }, monitor: grid, unit, snap: false, snapPx: 12 }

  it('panel besar yang dilepas di slot kecil menyesuaikan ukuran slot', () => {
    // pegang di (3,6), geser ke sel (9,6): slot kosong kanan bawah 6x4
    const r = computeDrag({ ...dragA, grab: { x: 3.5, y: 6.5 }, fill: false }, 600, 0)
    expect(r).toMatchObject({ mode: 'fit', valid: true, rect: { x: 6, y: 4, w: 6, h: 4 } })
  })

  it('dilepas di atas panel lain = tukar tempat dan ukuran', () => {
    const r = computeDrag({ ...dragA, grab: { x: 3.5, y: 1.5 }, fill: false }, 600, 0)
    expect(r).toMatchObject({ mode: 'swap', valid: true, rect: { x: 6, y: 0, w: 6, h: 4 }, swap: { tileId: 'b', rect: { x: 0, y: 0, w: 6, h: 8 } } })
  })

  it('Mode Grid (fill): panel kecil mengisi penuh slot kosong yang lebih besar', () => {
    const monitor = { ...grid, tiles: [{ id: 's', x: 0, y: 0, w: 3, h: 2 }, { id: 'b', x: 6, y: 0, w: 6, h: 4 }] }
    const base2 = { tileId: 's', kind: 'move' as const, start: { x: 0, y: 0, w: 3, h: 2 }, monitor, unit, snap: false, snapPx: 12, grab: { x: 1.5, y: 1.5 } }
    // ke sel (9,6) -> slot kosong terbesar yang memuatnya, tanpa tempat asal panel
    const filled = computeDrag({ ...base2, fill: true }, 750, 450)
    expect(filled.mode).toBe('fit')
    expect(filled.rect).toEqual({ x: 0, y: 4, w: 12, h: 4 })
    // tanpa fill (Mode Bebas / Shift): ukuran dipertahankan
    const kept = computeDrag({ ...base2, fill: false }, 750, 450)
    expect(kept).toMatchObject({ mode: 'move', valid: true, rect: { x: 8, y: 5, w: 3, h: 2 } })
  })

  it('ukuran tetap: digeser ke posisi terdekat yang muat, tidak pernah bertumpuk', () => {
    const monitor = { ...grid, tiles: [{ id: 's', x: 0, y: 4, w: 3, h: 2 }, { id: 'b', x: 6, y: 0, w: 6, h: 4 }] }
    // pegang tepi kiri panel lalu geser hingga panel menabrak b; kursor masih di area kosong (5,2)
    const r = computeDrag(
      { tileId: 's', kind: 'move', start: { x: 0, y: 4, w: 3, h: 2 }, monitor, unit, snap: false, snapPx: 12, grab: { x: 0.5, y: 4.5 }, fill: false },
      450,
      -200
    )
    expect(r).toMatchObject({ mode: 'move', valid: true, rect: { x: 3, y: 2, w: 3, h: 2 } })
  })
})

describe('largestFreeRect', () => {
  it('memilih slot kosong terbesar yang memuat sel', () => {
    expect(largestFreeRect(12, 8, [{ x: 0, y: 0, w: 6, h: 8 }], 9, 1)).toEqual({ x: 6, y: 0, w: 6, h: 8 })
    expect(largestFreeRect(12, 8, [{ x: 0, y: 0, w: 6, h: 8 }], 2, 2)).toBeNull()
  })
})
