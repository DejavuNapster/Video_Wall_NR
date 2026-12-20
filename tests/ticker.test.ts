import { describe, expect, it } from 'vitest'
import { defaultSource } from '@shared/editor'
import { SourceSchema } from '@shared/schema'
import {
  applyTickerPatch,
  TICKER_STYLES,
  tickerBackground,
  tickerMessages,
  tickerName,
  TickerPatchSchema,
  tickerPlan,
  tickerOffset,
  tickerFrameCount,
  tickerTiming,
  TickerClock,
  FrameMeter,
  snapToDevicePx,
  tickerTextShadow,
  type TickerPlan,
  type TickerSource
} from '@shared/ticker'

const base = { continuous: false, speedSec: 10, laneW: 1000, laneH: 100, contentW: 400, contentH: 60 }

describe('skema ticker', () => {
  it('ticker lama (hanya 6 kolom) tetap valid dengan nilai bawaan untuk opsi baru', () => {
    const res = SourceSchema.safeParse({ type: 'ticker', text: 'Halo', speedSec: 20, bgColor: '#0f172a', fgColor: '#f8fafc', fontSize: 48 })
    expect(res.success).toBe(true)
    if (!res.success || res.data.type !== 'ticker') return
    expect(res.data).toMatchObject({ motion: 'left', continuous: false, paused: false, effect: 'none', fontWeight: 'normal', badge: '', bgColor2: '' })
  })

  it('menolak warna dan pilihan yang tidak dikenal', () => {
    expect(SourceSchema.safeParse({ type: 'ticker', text: 'a', effectColor: 'merah' }).success).toBe(false)
    expect(SourceSchema.safeParse({ type: 'ticker', text: 'a', motion: 'zigzag' }).success).toBe(false)
    expect(SourceSchema.safeParse({ type: 'ticker', text: 'a', bgColor2: '#12345' }).success).toBe(false)
  })

  it('ticker baru dari Inspector bersambung dan semua gaya siap pakai valid', () => {
    const src = defaultSource('ticker')
    expect(src).toMatchObject({ type: 'ticker', continuous: true, fadeEdges: true })
    for (const st of TICKER_STYLES) expect(SourceSchema.safeParse({ ...src, ...st.style }).success, st.name).toBe(true)
  })
})

describe('tickerMessages & tickerName', () => {
  it('satu pesan per baris, baris kosong diabaikan', () => {
    expect(tickerMessages(' Satu \r\n\n  Dua\n ')).toEqual(['Satu', 'Dua'])
  })

  it('nama panel = pesan pertama, dipotong', () => {
    expect(tickerName('\nSelamat datang\nRapat')).toBe('Selamat datang')
    expect(tickerName('x'.repeat(100), 10)).toBe(`${'x'.repeat(9)}…`)
  })
})

describe('perubahan dari kendali jarak jauh & Telegram', () => {
  const src = defaultSource('ticker') as TickerSource

  it('hanya kunci yang dikirim yang berubah; gaya siap pakai mengganti tampilan saja', () => {
    const paused = applyTickerPatch(src, { paused: true })
    expect(paused).toMatchObject({ ok: true, source: { ...src, paused: true } })
    const neon = applyTickerPatch(src, { style: 'neon', text: 'Halo' })
    expect(neon.ok && neon.source).toMatchObject({ text: 'Halo', effect: 'glow', speedSec: src.speedSec, motion: src.motion })
  })

  it('skema menolak kunci asing, gaya tak dikenal, dan teks kosong', () => {
    expect(TickerPatchSchema.safeParse({ fontSize: 99 }).success).toBe(false)
    expect(TickerPatchSchema.safeParse({ style: 'pelangi' }).success).toBe(false)
    expect(TickerPatchSchema.safeParse({ text: '   ' }).success).toBe(false)
    expect(TickerPatchSchema.safeParse({}).success).toBe(true)
  })
})

describe('tickerPlan', () => {
  it('kiri: masuk dari tepi kanan sampai keluar penuh di kiri, kecepatan = lebar lane / speedSec', () => {
    const plan = tickerPlan({ ...base, motion: 'left' })
    expect(plan?.copies).toBe(1)
    expect(plan?.frames.map((f) => f.value)).toEqual([1000, -400])
    expect(plan?.durationMs).toBe(14_000) // 1400 px pada 100 px/detik
  })

  it('kanan adalah kebalikan dari kiri', () => {
    expect(tickerPlan({ ...base, motion: 'right' })?.frames.map((f) => f.value)).toEqual([-400, 1000])
  })

  it('bersambung: cukup salinan untuk menutup lane dan bergeser tepat satu salinan', () => {
    const plan = tickerPlan({ ...base, motion: 'left', continuous: true })
    expect(plan?.copies).toBe(4) // ceil(1000/400) + 1
    expect(plan?.frames.map((f) => f.value)).toEqual([0, -400])
    expect(plan?.durationMs).toBe(4000)
  })

  it('naik memakai sumbu y dan tinggi lane', () => {
    const plan = tickerPlan({ ...base, motion: 'up' })
    expect(plan?.axis).toBe('y')
    expect(plan?.frames.map((f) => f.value)).toEqual([100, -60])
  })

  it('bolak-balik bergerak antara kedua ujung dan berhenti sejenak di setiap ujung', () => {
    const plan = tickerPlan({ ...base, motion: 'bounce', continuous: true })
    expect(plan?.copies).toBe(1)
    expect(plan?.frames.map((f) => f.value)).toEqual([0, 0, 600, 600, 0])
    // Teks lebih lebar dari lane bergeser ke kiri untuk memperlihatkan ujungnya.
    expect(tickerPlan({ ...base, motion: 'bounce', contentW: 1300 })?.frames[2]?.value).toBe(-300)
    expect(tickerPlan({ ...base, motion: 'bounce', contentW: 1000 })).toBeNull()
  })

  it('null bila belum terukur', () => {
    expect(tickerPlan({ ...base, motion: 'left', laneW: 0 })).toBeNull()
  })
})

describe('efek & latar', () => {
  it('tanpa efek = none; 3D menumpuk lapisan sesuai ukuran huruf', () => {
    expect(tickerTextShadow('none', '#000000', 5, 48)).toBe('none')
    const small = tickerTextShadow('3d', '#000000', 5, 48).split(', ').length
    const big = tickerTextShadow('3d', '#000000', 5, 96).split(', ').length
    expect(big).toBeGreaterThan(small)
  })

  it('setiap efek menghasilkan text-shadow yang memakai warnanya', () => {
    for (const effect of ['shadow', '3d', 'outline', 'glow'] as const) {
      expect(tickerTextShadow(effect, '#ff0000', 5, 48)).toContain('#ff0000')
    }
  })

  it('latar polos atau gradasi', () => {
    expect(tickerBackground({ bgColor: '#111111', bgColor2: '' })).toBe('#111111')
    expect(tickerBackground({ bgColor: '#111111', bgColor2: '#222222' })).toBe('linear-gradient(180deg, #111111, #222222)')
  })
})

describe('gerak halus per frame', () => {
  const plan = (o: Partial<Parameters<typeof tickerPlan>[0]> = {}) =>
    tickerPlan({ motion: 'left', continuous: false, speedSec: 6, laneW: 1920, laneH: 80, contentW: 2500, contentH: 60, ...o })!

  /** Langkah piksel perangkat dari frame ke frame selama satu putaran (tanpa titik balik putaran). */
  const steps = (p: TickerPlan, fps: number, dpr = 1): number[] => {
    const total = tickerFrameCount(p, fps, dpr)
    const clock = new TickerClock(total)
    const frameMs = 1000 / fps
    let prev = snapToDevicePx(tickerOffset(p, clock.tick(0, frameMs, false)), dpr)
    const out: number[] = []
    for (let i = 1; i < total; i++) {
      const v = snapToDevicePx(tickerOffset(p, clock.tick(i * frameMs, frameMs, false)), dpr)
      out.push(Math.round((v - prev) * dpr))
      prev = v
    }
    return out
  }

  it('"Cepat": setiap frame bergeser jumlah piksel bulat yang sama (60 Hz dan 144 Hz)', () => {
    for (const fps of [60, 144]) {
      const s = steps(plan(), fps)
      const uniq = new Set(s)
      // paling banyak satu langkah berbeda 1 px (sisa pembulatan jarak per putaran)
      expect(uniq.size).toBeLessThanOrEqual(2)
      const counts = [...uniq].map((u) => s.filter((x) => x === u).length).sort((a, b) => a - b)
      if (counts.length === 2) expect(counts[0]).toBe(1)
      expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1)
    }
  })

  it('bersambung dan layar HiDPI juga seragam', () => {
    const p = plan({ continuous: true, contentW: 1234 })
    for (const s of [steps(p, 60), steps(p, 60, 1.5), steps(plan({ motion: 'right' }), 60, 2)]) {
      expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1)
    }
  })

  it('kecepatan nyata berbeda paling banyak setengah piksel per frame dari pengaturan', () => {
    for (const fps of [60, 75, 144]) {
      const p = plan()
      const distance = 1920 + 2500
      const nominal = distance / ((p.durationMs / 1000) * fps) // 1920/6 px/dtk = 5,33 px/frame di 60 Hz
      const actual = distance / tickerFrameCount(p, fps)
      expect(Math.abs(actual - nominal)).toBeLessThanOrEqual(0.5 + 1e-9)
    }
  })

  it('pelan (< 2 px/frame) dan bolak-balik tidak dipaksa bulat dan tidak dibulatkan ke piksel', () => {
    const p = plan({ speedSec: 60, contentW: 100 })
    expect(tickerTiming(p, 60)).toEqual({ frames: Math.round((p.durationMs / 1000) * 60), snap: false })
    // panel 533 px "Cepat" di layar 125%: 1,85 px/frame -> sub-piksel (pembulatan akan memberi langkah 1-2-1-2)
    expect(tickerTiming(plan({ laneW: 533 }), 60, 1.25).snap).toBe(false)
    const bounce = tickerPlan({ motion: 'bounce', continuous: false, speedSec: 6, laneW: 1920, laneH: 80, contentW: 400, contentH: 60 })!
    expect(tickerTiming(bounce, 60).snap).toBe(false)
    expect(tickerTiming(plan(), 60).snap).toBe(true)
  })

  it('frame terlewat dikejar tanpa memperlambat; jeda menahan posisi', () => {
    const clock = new TickerClock(100)
    clock.tick(0, 10, false)
    expect(clock.tick(10, 10, false)).toBeCloseTo(0.01)
    expect(clock.tick(40, 10, false)).toBeCloseTo(0.04) // 3 frame sekaligus
    expect(clock.tick(500, 10, true)).toBeCloseTo(0.04) // dijeda
    expect(clock.tick(510, 10, false)).toBeCloseTo(0.05) // lanjut tanpa melompat
    clock.retime(200)
    expect(clock.progress).toBeCloseTo(0.05)
  })

  it('posisi bolak-balik mengikuti rencana dan titik ujungnya', () => {
    const p = tickerPlan({ motion: 'bounce', continuous: false, speedSec: 6, laneW: 1000, laneH: 50, contentW: 400, contentH: 40 })!
    expect(tickerOffset(p, 0)).toBe(0)
    expect(tickerOffset(p, 0.05)).toBe(0)
    expect(tickerOffset(p, 0.5)).toBeCloseTo(600)
    expect(tickerOffset(p, 0.55)).toBeCloseTo(600)
    expect(tickerOffset(p, 1)).toBeCloseTo(0)
    const mid = tickerOffset(p, 0.3)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(600)
  })

  it('pengukur refresh rate memakai median dan mengabaikan jeda tak wajar', () => {
    const m = new FrameMeter()
    for (const dt of [6.9, 7, 7, 6.95, 7.05, 14, 7, 500]) m.add(dt)
    expect(m.frameMs).toBeCloseTo(7, 0)
  })
})
