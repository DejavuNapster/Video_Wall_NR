import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { dateLines, formatDate, formatTime, timeParts } from '@shared/clock'
import { clockLayout } from '@shared/orientation'
import type { TickerSource } from '@shared/ticker'
import type { Rect, Source } from '@shared/types'
import { OrientedTicker } from './TickerView'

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
 * Tata letak mengikuti orientasi panel (lihat clockLayout): sebaris pada strip lebar, tanggal di bawah pada
 * panel biasa, angka bersusun pada panel tegak. Isi diperkecil otomatis bila panel lebih kecil dari ukuran huruf.
 */
export function ClockTile({ source, rect }: { source: ClockSource; rect: Rect }): React.JSX.Element {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const layout = clockLayout(source.orientation, source.showDate, rect.width, rect.height)
  const time = 'font-mono leading-none tabular-nums text-slate-100'
  return (
    <FitBox rect={rect} className="bg-slate-950">
      {layout === 'column' ? (
        <ClockColumn source={source} now={now} timeCls={time} />
      ) : (
        <div className={`flex items-center whitespace-nowrap ${layout === 'row' ? 'flex-row' : 'flex-col'}`} style={{ gap: layout === 'row' ? source.fontSize * 0.35 : 8 }}>
          <div className={time} style={{ fontSize: source.fontSize }}>
            {formatTime(now, source.hour24)}
          </div>
          {source.showDate &&
            (layout === 'row' ? (
              <div className="border-l border-slate-700 text-slate-400" style={{ fontSize: Math.max(14, Math.round(source.fontSize * 0.4)), paddingLeft: source.fontSize * 0.35 }}>
                {formatDate(now)}
              </div>
            ) : (
              <div className="text-slate-400" style={{ fontSize: Math.max(14, Math.round(source.fontSize / 5)) }}>
                {formatDate(now)}
              </div>
            ))}
        </div>
      )}
    </FitBox>
  )
}

/** Jam bersusun untuk panel tegak: jam, menit, detik per baris, lalu tanggal per baris. */
function ClockColumn({ source, now, timeCls }: { source: ClockSource; now: Date; timeCls: string }): React.JSX.Element {
  const { parts, suffix } = timeParts(now, source.hour24)
  const small = Math.max(14, Math.round(source.fontSize / 4))
  return (
    <div className="flex flex-col items-center whitespace-nowrap" style={{ gap: source.fontSize * 0.12 }}>
      {parts.map((p, i) => (
        <div key={i} className={`${timeCls} ${i === 2 ? 'text-slate-300' : ''}`} style={{ fontSize: i === 2 ? Math.round(source.fontSize * 0.7) : source.fontSize }}>
          {p}
        </div>
      ))}
      {suffix && (
        <div className="font-mono text-slate-300" style={{ fontSize: small }}>
          {suffix}
        </div>
      )}
      {source.showDate && (
        <div className="mt-1 flex flex-col items-center border-t border-slate-700 pt-2 text-slate-400" style={{ fontSize: small, lineHeight: 1.25 }}>
          {dateLines(now).map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Tile TICKER — teks berjalan dengan gaya, efek, dan kendali gerak (lihat TickerView, logika di @shared/ticker).
 * Orientasi dan batas ukuran huruf mengikuti ukuran panel (OrientedTicker).
 */
export function TickerTile({ source, rect }: { source: TickerSource; rect: Rect }): React.JSX.Element {
  return (
    <div style={box(rect)}>
      <OrientedTicker source={source} width={rect.width} height={rect.height} />
    </div>
  )
}
