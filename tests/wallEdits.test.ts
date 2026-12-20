import { describe, expect, it } from 'vitest'
import { createDefaultPreset } from '@shared/layout'
import type { Preset } from '@shared/types'
import { applyWallEdit, setTileSource, WallEditSchema } from '@shared/wallEdits'
import { scaleTileContent } from '@shared/contentScale'

/** Preset 2 monitor; tiap monitor grid 12x8 berisi 4 tile 6x4 (t1..t4 di slot 0, t5..t8 di slot 1). */
const base = (): Preset => createDefaultPreset(2, 'p', 'P')
const tileOf = (p: Preset, id: string) => p.monitors.flatMap((m) => m.tiles).find((t) => t.id === id)

describe('setTileSource', () => {
  it('mengganti sumber tile di monitor pengirim', () => {
    const res = setTileSource(base(), 0, 't1', { type: 'web', url: 'https://a.test', zoom: 1, reloadMinutes: 0 })
    expect(res.ok).toBe(true)
    if (res.ok) expect(tileOf(res.preset, 't1')?.source).toEqual({ type: 'web', url: 'https://a.test', zoom: 1, reloadMinutes: 0 })
  })

  it('menolak tile dari monitor lain', () => {
    const res = setTileSource(base(), 0, 't5', { type: 'empty' })
    expect(res).toEqual({ ok: false, error: 'Panel tidak ditemukan di monitor ini' })
  })
})

describe('applyWallEdit', () => {
  const withWeb = (): Preset => {
    const r = setTileSource(base(), 0, 't1', { type: 'web', url: 'https://a.test', zoom: 1, reloadMinutes: 0 })
    if (!r.ok) throw new Error(r.error)
    return r.preset
  }

  it('zoom dan refresh hanya untuk panel web', () => {
    const z = applyWallEdit(withWeb(), 0, { op: 'setZoom', tileId: 't1', zoom: 1.234 })
    expect(z.ok && tileOf(z.preset, 't1')?.source).toMatchObject({ zoom: 1.23 })
    const r = applyWallEdit(withWeb(), 0, { op: 'setReloadMinutes', tileId: 't1', minutes: 15 })
    expect(r.ok && tileOf(r.preset, 't1')?.source).toMatchObject({ reloadMinutes: 15 })
    expect(applyWallEdit(base(), 0, { op: 'setZoom', tileId: 't2', zoom: 2 }).ok).toBe(false)
  })

  it('opsi abaikan sertifikat bisa dinyalakan dan dimatikan', () => {
    const on = applyWallEdit(withWeb(), 0, { op: 'setIgnoreCert', tileId: 't1', value: true })
    expect(on.ok && tileOf(on.preset, 't1')?.source).toMatchObject({ ignoreCertErrors: true })
    if (!on.ok) return
    const off = applyWallEdit(on.preset, 0, { op: 'setIgnoreCert', tileId: 't1', value: false })
    expect(off.ok && 'ignoreCertErrors' in (tileOf(off.preset, 't1')?.source ?? {})).toBe(false)
  })

  it('hapus dan tambah panel', () => {
    const removed = applyWallEdit(base(), 0, { op: 'removeTile', tileId: 't2' })
    expect(removed.ok && tileOf(removed.preset, 't2')).toBeUndefined()
    if (!removed.ok) return
    const added = applyWallEdit(removed.preset, 0, { op: 'addTile' })
    expect(added.ok).toBe(true)
    if (added.ok) {
      expect(added.tileId).toBe('t2')
      expect(tileOf(added.preset, 't2')).toMatchObject({ x: 6, y: 0, w: 4, h: 3 })
    }
  })

  it('tambah panel gagal bila monitor penuh', () => {
    expect(applyWallEdit(base(), 0, { op: 'addTile' })).toEqual({ ok: false, error: 'Monitor penuh. Klik panel yang mau dibelah dua, atau hapus/perkecil panel lain.' })
  })

  it('tab baru: tambah panel lalu isi URL-nya (alur openNewTab)', () => {
    // Monitor base penuh — buka satu slot dulu, persis seperti tile yang digantikan tab baru.
    const removed = applyWallEdit(base(), 0, { op: 'removeTile', tileId: 't4' })
    if (!removed.ok) throw new Error(removed.error)
    // Langkah 1 openNewTab: buat tile kosong di slot pertama yang tersedia.
    const added = applyWallEdit(removed.preset, 0, { op: 'addTile' })
    expect(added.ok).toBe(true)
    if (!added.ok) return
    const tileId = added.tileId!
    // Langkah 2 openNewTab: isi URL tab barunya pada tileId yang dikembalikan.
    const src = setTileSource(added.preset, 0, tileId, { type: 'web', url: 'https://tab-b.test', zoom: 1, reloadMinutes: 0 })
    expect(src.ok).toBe(true)
    if (!src.ok) return
    expect(tileOf(src.preset, tileId)).toMatchObject({ source: { type: 'web', url: 'https://tab-b.test' } })
    // Tab baru tidak boleh menumpuk dengan tile lain yang sudah ada.
    const monitor = src.preset.monitors.find((m) => m.slot === 0)!
    const overlapped = monitor.tiles.filter((a, i) =>
      monitor.tiles.slice(i + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
    )
    expect(overlapped).toHaveLength(0)
  })

  it('geser/ubah ukuran: menolak tumpukan dan keluar area', () => {
    const removed = applyWallEdit(base(), 0, { op: 'removeTile', tileId: 't2' })
    if (!removed.ok) throw new Error()
    const moved = applyWallEdit(removed.preset, 0, { op: 'moveResize', tileId: 't1', x: 2, y: 0, w: 10, h: 4 })
    expect(moved.ok && tileOf(moved.preset, 't1')).toMatchObject({ x: 2, y: 0, w: 10, h: 4 })
    expect(applyWallEdit(base(), 0, { op: 'moveResize', tileId: 't1', x: 1, y: 0, w: 6, h: 4 })).toEqual({
      ok: false,
      error: 'Panel bertumpuk dengan panel lain'
    })
    expect(applyWallEdit(removed.preset, 0, { op: 'moveResize', tileId: 't1', x: 8, y: 0, w: 6, h: 4 })).toEqual({
      ok: false,
      error: 'Panel keluar dari area monitor'
    })
  })

  it('Grid -> Bebas mengalikan 8, Bebas -> Grid membulatkan kembali', () => {
    const free = applyWallEdit(base(), 0, { op: 'setLayoutMode', mode: 'free' })
    expect(free.ok).toBe(true)
    if (!free.ok) return
    const m = free.preset.monitors.find((x) => x.slot === 0)!
    expect(m).toMatchObject({ layoutMode: 'free', cols: 96, rows: 64 })
    expect(tileOf(free.preset, 't2')).toMatchObject({ x: 48, y: 0, w: 48, h: 32 })
    // monitor lain tidak tersentuh
    expect(free.preset.monitors.find((x) => x.slot === 1)).toMatchObject({ layoutMode: 'grid', cols: 12 })

    const nudged = applyWallEdit(free.preset, 0, { op: 'moveResize', tileId: 't1', x: 0, y: 0, w: 45, h: 30 })
    if (!nudged.ok) throw new Error(nudged.error)
    const grid = applyWallEdit(nudged.preset, 0, { op: 'setLayoutMode', mode: 'grid' })
    expect(grid.ok).toBe(true)
    if (grid.ok) {
      expect(grid.preset.monitors.find((x) => x.slot === 0)).toMatchObject({ layoutMode: 'grid', cols: 12, rows: 8 })
      expect(tileOf(grid.preset, 't1')).toMatchObject({ x: 0, y: 0, w: 6, h: 4 })
    }
  })

  it('Mode Halus: grid 24x16 sehingga banner bisa setengah baris, lalu kembali ke Grid/Bebas', () => {
    const fine = applyWallEdit(base(), 0, { op: 'setLayoutMode', mode: 'fine' })
    if (!fine.ok) throw new Error(fine.error)
    expect(fine.preset.monitors.find((x) => x.slot === 0)).toMatchObject({ layoutMode: 'fine', cols: 24, rows: 16 })
    expect(tileOf(fine.preset, 't2')).toMatchObject({ x: 12, y: 0, w: 12, h: 8 })

    // banner setinggi 1 sel halus = 1/16 tinggi layar (Grid biasa paling kecil 1/8)
    const strip = applyWallEdit(fine.preset, 0, { op: 'moveResize', tileId: 't1', x: 0, y: 0, w: 12, h: 1 })
    if (!strip.ok) throw new Error(strip.error)
    expect(tileOf(strip.preset, 't1')).toMatchObject({ h: 1 })

    // Halus -> Bebas: dikali 4 (bukan 8), ukuran di layar sama persis
    const free = applyWallEdit(strip.preset, 0, { op: 'setLayoutMode', mode: 'free' })
    if (!free.ok) throw new Error(free.error)
    expect(free.preset.monitors.find((x) => x.slot === 0)).toMatchObject({ layoutMode: 'free', cols: 96, rows: 64 })
    expect(tileOf(free.preset, 't1')).toMatchObject({ x: 0, y: 0, w: 48, h: 4 })

    // Bebas -> Halus kembali tanpa kehilangan
    const back = applyWallEdit(free.preset, 0, { op: 'setLayoutMode', mode: 'fine' })
    if (!back.ok) throw new Error(back.error)
    expect(tileOf(back.preset, 't1')).toMatchObject({ x: 0, y: 0, w: 12, h: 1 })

    // Halus -> Grid: banner setengah baris dibulatkan ke 1 baris
    const grid = applyWallEdit(back.preset, 0, { op: 'setLayoutMode', mode: 'grid' })
    if (!grid.ok) throw new Error(grid.error)
    expect(grid.preset.monitors.find((x) => x.slot === 0)).toMatchObject({ layoutMode: 'grid', cols: 12, rows: 8 })
    expect(tileOf(grid.preset, 't1')).toMatchObject({ x: 0, y: 0, w: 6, h: 1 })
  })

  it('Halus -> Grid ditolak bila tiga panel setengah baris akan bertumpuk', () => {
    let p = applyWallEdit(base(), 0, { op: 'setLayoutMode', mode: 'fine' })
    if (!p.ok) throw new Error(p.error)
    p = applyWallEdit(p.preset, 0, { op: 'moveResize', tileId: 't1', x: 0, y: 0, w: 12, h: 1 })
    if (!p.ok) throw new Error(p.error)
    // tiga strip setinggi 1 sel halus (baris 0, 1, 2) tidak muat di 1,5 baris Grid
    for (const y of [1, 2]) {
      const added = applyWallEdit(p.preset, 0, { op: 'addTile' })
      if (!added.ok) throw new Error(added.error)
      p = applyWallEdit(added.preset, 0, { op: 'moveResize', tileId: added.tileId!, x: 0, y, w: 12, h: 1 })
      if (!p.ok) throw new Error(p.error)
    }
    const grid = applyWallEdit(p.preset, 0, { op: 'setLayoutMode', mode: 'grid' })
    expect(grid.ok).toBe(false)
    if (!grid.ok) expect(grid.error).toContain('Mode Grid')
  })

  it('tambah panel di Mode Halus memakai ukuran setara (8x6 sel halus)', () => {
    let p = applyWallEdit(base(), 0, { op: 'removeTile', tileId: 't2' })
    if (!p.ok) throw new Error()
    p = applyWallEdit(p.preset, 0, { op: 'setLayoutMode', mode: 'fine' })
    if (!p.ok) throw new Error(p.error)
    const added = applyWallEdit(p.preset, 0, { op: 'addTile' })
    if (!added.ok) throw new Error(added.error)
    expect(tileOf(added.preset, added.tileId!)).toMatchObject({ x: 12, y: 0, w: 8, h: 6 })
  })

  it('Bebas -> Grid ditolak bila pembulatan membuat panel bertumpuk', () => {
    let p = applyWallEdit(base(), 0, { op: 'setLayoutMode', mode: 'free' })
    if (!p.ok) throw new Error()
    p = applyWallEdit(p.preset, 0, { op: 'removeTile', tileId: 't2' })
    if (!p.ok) throw new Error()
    // Panel A sangat sempit (49..51 = 0,25 sel): setelah dibulatkan lebarnya dipaksa 1 sel dan menabrak panel B.
    p = applyWallEdit(p.preset, 0, { op: 'moveResize', tileId: 't1', x: 0, y: 0, w: 49, h: 32 })
    if (!p.ok) throw new Error(p.error)
    const a = applyWallEdit(p.preset, 0, { op: 'addTile' })
    if (!a.ok) throw new Error(a.error)
    const aPlaced = applyWallEdit(a.preset, 0, { op: 'moveResize', tileId: a.tileId!, x: 49, y: 0, w: 2, h: 32 })
    if (!aPlaced.ok) throw new Error(aPlaced.error)
    const b = applyWallEdit(aPlaced.preset, 0, { op: 'addTile' })
    if (!b.ok) throw new Error(b.error)
    const bPlaced = applyWallEdit(b.preset, 0, { op: 'moveResize', tileId: b.tileId!, x: 51, y: 0, w: 45, h: 32 })
    if (!bPlaced.ok) throw new Error(bPlaced.error)
    const grid = applyWallEdit(bPlaced.preset, 0, { op: 'setLayoutMode', mode: 'grid' })
    expect(grid).toEqual({
      ok: false,
      error: 'Tidak bisa pindah ke Mode Grid: ada panel yang akan bertumpuk karena terlalu kecil. Rapikan panel dulu.'
    })
  })

  it('garis bezel per monitor', () => {
    const res = applyWallEdit(base(), 1, { op: 'setBezel', cols: 2, rows: 2 })
    expect(res.ok && res.preset.monitors.find((m) => m.slot === 1)?.bezel).toEqual({ cols: 2, rows: 2 })
  })
})

describe('WallEditSchema', () => {
  it('menolak payload tidak dikenal atau tidak valid', () => {
    expect(WallEditSchema.safeParse({ op: 'hapusSemua' }).success).toBe(false)
    expect(WallEditSchema.safeParse({ op: 'setZoom', tileId: 't1', zoom: 99 }).success).toBe(false)
    expect(WallEditSchema.safeParse({ op: 'setSource', tileId: '../x', input: 'a' }).success).toBe(false)
    expect(WallEditSchema.safeParse({ op: 'setSource', tileId: 't1', input: 'https://a.test' }).success).toBe(true)
  })
})

describe('swapTiles & skala isi', () => {
  it('tukar dua panel: posisi dan ukuran ditukar, zoom web ikut diskalakan', () => {
    const p0 = base()
    const t2 = tileOf(p0, 't2')!
    const withWeb = setTileSource(p0, 0, 't1', { type: 'web', url: 'https://a.test', zoom: 1, reloadMinutes: 0 })
    if (!withWeb.ok) throw new Error(withWeb.error)
    // perkecil t2 dulu supaya ukurannya berbeda: t2 jadi 3x4
    const shrunk = applyWallEdit(withWeb.preset, 0, { op: 'moveResize', tileId: 't2', x: t2.x, y: t2.y, w: 3, h: t2.h })
    if (!shrunk.ok) throw new Error(shrunk.error)
    const res = applyWallEdit(shrunk.preset, 0, { op: 'swapTiles', tileId: 't1', otherId: 't2', scaleContent: true })
    if (!res.ok) throw new Error(res.error)
    expect(tileOf(res.preset, 't1')).toMatchObject({ x: t2.x, y: t2.y, w: 3, h: t2.h, source: { zoom: 0.5 } })
    expect(tileOf(res.preset, 't2')).toMatchObject({ x: 0, y: 0, w: 6, h: 4 })
  })

  it('moveResize tanpa scaleContent tidak mengubah isi', () => {
    const removed = applyWallEdit(base(), 0, { op: 'removeTile', tileId: 't2' })
    if (!removed.ok) throw new Error()
    const web = setTileSource(removed.preset, 0, 't1', { type: 'web', url: 'https://a.test', zoom: 1, reloadMinutes: 0 })
    if (!web.ok) throw new Error()
    const a = applyWallEdit(web.preset, 0, { op: 'moveResize', tileId: 't1', x: 0, y: 0, w: 12, h: 4 })
    expect(a.ok && tileOf(a.preset, 't1')?.source).toMatchObject({ zoom: 1 })
    const b = applyWallEdit(web.preset, 0, { op: 'moveResize', tileId: 't1', x: 0, y: 0, w: 12, h: 8, scaleContent: false })
    expect(b.ok).toBe(false) // t3/t4 masih di bawah -> bertumpuk
  })
})

describe('scaleTileContent', () => {
  const grid = { cols: 12, rows: 8 }
  const web = { type: 'web' as const, url: 'https://a.test', zoom: 1, reloadMinutes: 0 }

  it('web: rasio terkecil; ticker: rasio tinggi; video tidak diubah', () => {
    expect(scaleTileContent({ w: 6, h: 4, source: web }, { w: 12, h: 4 }, grid).source).toBe(web)
    expect(scaleTileContent({ w: 6, h: 4, source: web }, { w: 12, h: 8 }, grid).source).toMatchObject({ zoom: 2 })
    const clock = { type: 'clock' as const, hour24: true, showDate: true, fontSize: 96 }
    expect(scaleTileContent({ w: 4, h: 4, source: clock }, { w: 2, h: 4 }, grid).source).toMatchObject({ fontSize: 48 })
    const rtsp = { type: 'rtsp' as const, url: 'rtsp://cam', transport: 'auto' as const }
    const cam = { w: 4, h: 4, source: rtsp }
    expect(scaleTileContent(cam, { w: 2, h: 2 }, grid)).toBe(cam)
  })

  it('dikecilkan lalu dibesarkan kembali = isi semula (juga setelah kena batas minimum)', () => {
    let t: Parameters<typeof scaleTileContent>[0] = { w: 6, h: 4, source: web }
    // kecilkan lebar saja, lalu lebarkan lagi (dulu: min(2, 1) = 1 -> zoom tertinggal 50%)
    t = { ...scaleTileContent(t, { w: 3, h: 4 }, grid), w: 3, h: 4 }
    expect(t.source).toMatchObject({ zoom: 0.5 })
    t = { ...scaleTileContent(t, { w: 6, h: 4 }, grid), w: 6, h: 4 }
    expect(t.source).toMatchObject({ zoom: 1 })
    // kecil sekali (zoom terpotong di 25%) lalu kembali besar
    t = { ...scaleTileContent(t, { w: 1, h: 1 }, grid), w: 1, h: 1 }
    expect(t.source).toMatchObject({ zoom: 0.25 })
    t = { ...scaleTileContent(t, { w: 6, h: 4 }, grid), w: 6, h: 4 }
    expect(t.source).toMatchObject({ zoom: 1 })
  })

  it('zoom diubah manual -> acuan baru dari ukuran saat itu', () => {
    let t: Parameters<typeof scaleTileContent>[0] = { w: 6, h: 4, source: web }
    t = { ...scaleTileContent(t, { w: 3, h: 2 }, grid), w: 3, h: 2 } // zoom 0.5
    t = { ...t, source: { ...web, zoom: 0.8 } } // pengguna menekan + di bilah panel
    t = scaleTileContent(t, { w: 6, h: 4 }, grid)
    expect(t.source).toMatchObject({ zoom: 1.6 })
  })

  it('acuan memakai pecahan monitor: tetap benar setelah Grid -> Bebas (x8)', () => {
    let t: Parameters<typeof scaleTileContent>[0] = { w: 6, h: 4, source: web }
    t = { ...scaleTileContent(t, { w: 3, h: 4 }, grid), w: 3, h: 4 }
    // Mode Bebas: grid & panel dikali 8, acuan pecahan tidak berubah
    t = scaleTileContent({ ...t, w: 24, h: 32 }, { w: 48, h: 32 }, { cols: 96, rows: 64 })
    expect(t.source).toMatchObject({ zoom: 1 })
  })
})
