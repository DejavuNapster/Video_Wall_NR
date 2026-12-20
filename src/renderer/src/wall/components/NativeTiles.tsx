import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { formatDate, formatTime } from '@shared/clock'
import type { TickerSource } from '@shared/ticker'
import type { Rect, Source } from '@shared/types'
import { TickerView } from './TickerView'

export type ClockSource = Extract<Source, { type: 'clock' }>

const box = (r: Rect): React.CSSProperties => ({ position: 'absolute', left: r.x, top: r.y, width: r.width, height: r.height })

/**
 * Perkecil isi (transform: scale) bila ukuran aslinya lebih besar dari kotak, supaya tidak pernah terpotong
 * berapa pun ukuran panel. Ukuran asli diukur ulang setiap isi / kotak berubah.
 */
function FitBox({ rect, children, className }: { rect: Rect; children: React.ReactNode; className?: string }): React.JSX.Element {
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    const update = (): void => {
      const w = el.offsetWidth
      const h = el.offsetHeight
      const pad = 0.92
      const next = w && h ? Math.min(1, (rect.width * pad) / w, (rect.height * pad) / h) : 1
      setScale((prev) => (Math.abs(prev - next) < 0.005 ? prev : next))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [rect.width, rect.height])
  return (
    <div style={box(rect)} className={`flex items-center justify-center overflow-hidden ${className ?? ''}`}>
      <div ref={inner} className="shrink-0" style={{ transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'center' }}>
        {children}
      </div>
    </div>
  )
}

/**
 * Tile JAM — jam & tanggal live, diperbarui tiap detik lewat state React.
 * DOM murni di jendela wall: tanpa WebContentsView, tanpa proses main.
 * Isi diperkecil otomatis bila panel lebih kecil dari ukuran huruf yang diatur.
 */
export function ClockTile({ source, rect }: { source: ClockSource; rect: Rect }): React.JSX.Element {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <FitBox rect={rect} className="bg-slate-950">
      <div className="flex flex-col items-center gap-2 whitespace-nowrap">
        <div className="font-mono leading-none tabular-nums text-slate-100" style={{ fontSize: source.fontSize }}>
          {formatTime(now, source.hour24)}
        </div>
        {source.showDate && (
          <div className="text-slate-400" style={{ fontSize: Math.max(14, Math.round(source.fontSize / 5)) }}>
            {formatDate(now)}
          </div>
        )}
      </div>
    </FitBox>
  )
}

/** Tinggi baris teks ticker relatif ke ukuran huruf (lihat lineHeight di TickerView). */
const TICKER_LINE = 1.3

/**
 * Tile TICKER — teks berjalan dengan gaya, efek, dan kendali gerak (lihat TickerView, logika di @shared/ticker).
 * Ukuran huruf dibatasi tinggi panel supaya teks tidak terpotong saat panel diperkecil.
 */
export function TickerTile({ source, rect }: { source: TickerSource; rect: Rect }): React.JSX.Element {
  const maxFont = Math.max(8, Math.floor((rect.height * 0.9) / TICKER_LINE))
  const fitted = source.fontSize > maxFont ? { ...source, fontSize: maxFont } : source
  return (
    <div style={box(rect)}>
      <TickerView source={fitted} />
    </div>
  )
}
