import { describe, expect, it } from 'vitest'
import { dateLines, timeParts } from '@shared/clock'
import { scaleTileContent } from '@shared/contentScale'
import { clockLayout, resolveOrientation, tickerFitFont, tickerRotated } from '@shared/orientation'
import { SourceSchema } from '@shared/schema'
import type { Source, Tile } from '@shared/types'

const ticker = (patch: Record<string, unknown> = {}) =>
  SourceSchema.parse({ type: 'ticker', text: 'Halo', fontSize: 48, ...patch }) as Extract<Source, { type: 'ticker' }>

describe('orientasi isi panel', () => {
  it('default "auto" untuk jam dan ticker (preset lama tetap terbaca)', () => {
    expect(SourceSchema.parse({ type: 'clock' })).toMatchObject({ orientation: 'auto' })
    expect(ticker().orientation).toBe('auto')
  })

  it('auto mengikuti bentuk panel; pilihan manual selalu menang', () => {
    expect(resolveOrientation('auto', 1920, 100)).toBe('horizontal')
    expect(resolveOrientation('auto', 200, 1000)).toBe('vertical')
    expect(resolveOrientation('auto', 500, 500)).toBe('horizontal')
    expect(resolveOrientation('vertical', 1920, 100)).toBe('vertical')
    expect(resolveOrientation('horizontal', 200, 1000)).toBe('horizontal')
  })

  it('ticker diputar hanya bila vertikal dan geraknya bukan "Naik"', () => {
    expect(tickerRotated(ticker(), 200, 1000)).toBe(true)
    expect(tickerRotated(ticker({ motion: 'static' }), 200, 1000)).toBe(true)
    expect(tickerRotated(ticker({ motion: 'up' }), 200, 1000)).toBe(false)
    expect(tickerRotated(ticker(), 1920, 100)).toBe(false)
    expect(tickerRotated(ticker({ orientation: 'horizontal' }), 200, 1000)).toBe(false)
  })

  it('huruf ticker dibatasi sisi pendek strip (lebar bila diputar)', () => {
    // strip mendatar 60 px: 60 * 0.9 / 1.3 = 41
    expect(tickerFitFont(ticker(), 1920, 60)).toBe(41)
    // strip tegak 60 px lebar, 1000 px tinggi: dibatasi lebar, bukan tinggi
    expect(tickerFitFont(ticker(), 60, 1000)).toBe(41)
    // muat: tidak diperbesar
    expect(tickerFitFont(ticker(), 1920, 200)).toBe(48)
  })

  it('tata letak jam: sebaris di strip lebar, bersusun di panel tegak', () => {
    expect(clockLayout('auto', true, 1920, 100)).toBe('row')
    expect(clockLayout('auto', true, 640, 360)).toBe('stack')
    expect(clockLayout('auto', false, 1920, 100)).toBe('stack')
    expect(clockLayout('auto', true, 200, 900)).toBe('column')
    expect(clockLayout('vertical', true, 1920, 100)).toBe('column')
    expect(clockLayout('horizontal', true, 200, 900)).toBe('stack')
  })

  it('bagian jam dan tanggal untuk tampilan bersusun', () => {
    const d = new Date(2026, 11, 20, 15, 4, 9)
    expect(timeParts(d, true)).toEqual({ parts: ['15', '04', '09'], suffix: '' })
    expect(timeParts(d, false)).toEqual({ parts: ['3', '04', '09'], suffix: 'PM' })
    expect(timeParts(new Date(2026, 0, 1, 0, 0, 0), false)).toEqual({ parts: ['12', '00', '00'], suffix: 'AM' })
    expect(dateLines(d)).toEqual(['Minggu', '20 Des', '2026'])
  })
})

describe('skala isi ticker mengikuti sisi pendek strip', () => {
  const grid = { cols: 24, rows: 16 }
  const tile = (w: number, h: number, patch: Record<string, unknown> = {}): Pick<Tile, 'w' | 'h' | 'source' | 'scaleBase'> => ({
    w,
    h,
    source: ticker(patch)
  })

  it('strip mendatar: huruf ikut tinggi, bukan panjang', () => {
    const longer = scaleTileContent(tile(12, 2), { w: 24, h: 2 }, grid)
    expect(longer.source).toMatchObject({ fontSize: 48 })
    const thinner = scaleTileContent(tile(12, 2), { w: 12, h: 1 }, grid)
    expect(thinner.source).toMatchObject({ fontSize: 24 })
  })

  it('strip tegak (diputar): huruf ikut lebar, bukan tinggi', () => {
    const taller = scaleTileContent(tile(2, 12), { w: 2, h: 16 }, grid)
    expect(taller.source).toMatchObject({ fontSize: 48 })
    const narrower = scaleTileContent(tile(2, 12), { w: 1, h: 12 }, grid)
    expect(narrower.source).toMatchObject({ fontSize: 24 })
  })

  it('orientasi berubah (mendatar -> tegak): huruf tetap, acuan dimulai ulang dari bentuk baru', () => {
    const flipped = scaleTileContent(tile(12, 2), { w: 2, h: 12 }, grid)
    expect(flipped.source).toMatchObject({ fontSize: 48 })
    expect(flipped.scaleBase).toEqual({ w: 2 / 24, h: 12 / 16, value: 48, applied: 48 })
    // diperkecil lagi setelahnya: kini mengikuti lebar
    const narrower = scaleTileContent(flipped, { w: 1, h: 12 }, grid)
    expect(narrower.source).toMatchObject({ fontSize: 24 })
  })
})
