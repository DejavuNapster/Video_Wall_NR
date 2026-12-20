import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { tickerFitFont, tickerRotated } from '@shared/orientation'
import {
  FrameMeter,
  snapToDevicePx,
  TICKER_FONTS,
  TICKER_WEIGHTS,
  TickerClock,
  tickerBackground,
  tickerTiming,
  tickerMessages,
  tickerOffset,
  tickerPlan,
  tickerTextShadow,
  type TickerSource
} from '@shared/ticker'

/*
 * Tampilan ticker dipakai di wall dan di pratinjau Operator, jadi seluruh gaya ditulis inline (tanpa CSS wall).
 * Gerak digerakkan per frame layar (requestAnimationFrame) dengan langkah piksel yang tetap — lihat TickerClock —
 * sehingga tetap halus pada kecepatan tinggi, dan bisa dijeda di posisinya tanpa mulai ulang.
 */

/** Pengukur refresh rate bersama untuk semua ticker di jendela ini. */
const frameMeter = new FrameMeter()

type Size = { w: number; h: number }

/** Ukuran tata letak elemen (clientWidth tidak terpengaruh transform skala pratinjau). */
function useSize(ref: React.RefObject<HTMLDivElement | null>): Size {
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = (): void => setSize((prev) => (prev.w === el.clientWidth && prev.h === el.clientHeight ? prev : { w: el.clientWidth, h: el.clientHeight }))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

/**
 * Ticker seukuran panel `width` x `height` (px) yang mengikuti orientasi: ukuran huruf dibatasi sisi pendek strip,
 * dan pada orientasi vertikal strip digambar mendatar lalu diputar 90° searah jarum jam (dibaca atas ke bawah,
 * gerak "Kiri" menjadi naik). Dipakai di wall dan di pratinjau Operator.
 */
export function OrientedTicker({ source, width, height }: { source: TickerSource; width: number; height: number }): React.JSX.Element {
  const fontSize = tickerFitFont(source, width, height)
  const fitted = fontSize === source.fontSize ? source : { ...source, fontSize }
  if (!tickerRotated(source, width, height)) return <TickerView source={fitted} />
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: height,
          height: width,
          transformOrigin: '0 0',
          transform: `translateX(${width}px) rotate(90deg)`
        }}
      >
        <TickerView source={fitted} />
      </div>
    </div>
  )
}

export function TickerView({ source }: { source: TickerSource }): React.JSX.Element {
  const laneRef = useRef<HTMLDivElement>(null)
  const lane = useSize(laneRef)
  const messages = tickerMessages(source.text)
  const fade = source.fadeEdges
    ? `linear-gradient(${source.motion === 'up' ? '180deg' : '90deg'}, transparent, #000 6%, #000 94%, transparent)`
    : undefined
  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden', userSelect: 'none', background: tickerBackground(source) }}>
      {source.badge && <Badge source={source} />}
      <div
        ref={laneRef}
        style={{
          position: 'relative',
          flex: 1,
          minWidth: 0,
          height: '100%',
          overflow: 'hidden',
          maskImage: fade,
          WebkitMaskImage: fade,
          color: source.fgColor,
          fontSize: source.fontSize,
          fontFamily: TICKER_FONTS[source.fontFamily].stack,
          fontWeight: TICKER_WEIGHTS[source.fontWeight],
          fontStyle: source.italic ? 'italic' : 'normal',
          textTransform: source.uppercase ? 'uppercase' : 'none',
          letterSpacing: `${source.letterSpacing / 100}em`,
          textShadow: tickerTextShadow(source.effect, source.effectColor, source.effectStrength, source.fontSize),
          lineHeight: 1.3
        }}
      >
        {source.motion === 'static' ? (
          <StaticMessages source={source} messages={messages} lane={lane} />
        ) : (
          <MovingTrack source={source} messages={messages} lane={lane} />
        )}
      </div>
    </div>
  )
}

/** Label tetap di sisi kiri (mis. "BREAKING") dengan ujung miring. */
function Badge({ source }: { source: TickerSource }): React.JSX.Element {
  return (
    <div
      style={{
        position: 'relative',
        zIndex: 1,
        display: 'flex',
        alignItems: 'center',
        flexShrink: 0,
        height: '100%',
        padding: '0 1.3em 0 0.7em',
        background: source.badgeBg,
        color: source.badgeFg,
        fontFamily: TICKER_FONTS[source.fontFamily].stack,
        fontSize: Math.max(10, Math.round(source.fontSize * 0.62)),
        fontWeight: 800,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        clipPath: 'polygon(0 0, 100% 0, calc(100% - 0.7em) 100%, 0 100%)'
      }}
    >
      {source.badge}
    </div>
  )
}

function Separator({ text }: { text: string }): React.JSX.Element {
  if (!text.trim()) return <span style={{ display: 'inline-block', width: '1.5em' }} />
  return <span style={{ padding: '0 0.6em', opacity: 0.75 }}>{text}</span>
}

function MovingTrack({ source, messages, lane }: { source: TickerSource; messages: string[]; lane: Size }): React.JSX.Element {
  const trackRef = useRef<HTMLDivElement>(null)
  const copyRef = useRef<HTMLDivElement>(null)
  const pausedRef = useRef(source.paused)
  pausedRef.current = source.paused
  const [copies, setCopies] = useState(1)
  const vertical = source.motion === 'up'
  const looped = source.continuous && source.motion !== 'bounce'
  const shown = looped ? copies : 1
  // Gerak dibuat ulang bila isi, gaya, atau ukuran berubah; jeda/jalankan tidak memulai ulang dari awal.
  const { paused: _paused, ...rest } = source
  const restKey = JSON.stringify(rest)

  useLayoutEffect(() => {
    const track = trackRef.current
    const copy = copyRef.current
    if (!track || !copy || source.motion === 'static') return
    const plan = tickerPlan({
      motion: source.motion,
      continuous: looped,
      speedSec: source.speedSec,
      laneW: lane.w,
      laneH: lane.h,
      contentW: copy.offsetWidth,
      contentH: copy.offsetHeight
    })
    if (!plan) {
      track.style.transform = ''
      return
    }
    if (plan.copies !== shown) {
      setCopies(plan.copies)
      return
    }
    const dpr = window.devicePixelRatio || 1
    let frameMs = frameMeter.frameMs
    let timing = tickerTiming(plan, 1000 / frameMs, dpr)
    const clock = new TickerClock(timing.frames)
    const place = (progress: number): void => {
      const raw = tickerOffset(plan, progress)
      const v = timing.snap ? snapToDevicePx(raw, dpr) : raw
      track.style.transform = plan.axis === 'x' ? `translate3d(${v}px, 0, 0)` : `translate3d(0, ${v}px, 0)`
    }
    place(clock.progress)
    let last: number | null = null
    let raf = 0
    const step = (now: number): void => {
      if (last !== null) frameMeter.add(now - last)
      last = now
      // Refresh rate terukur berubah (mis. monitor 120/144 Hz): sesuaikan tanpa melompatkan posisi.
      if (Math.abs(frameMeter.frameMs - frameMs) / frameMs > 0.05) {
        frameMs = frameMeter.frameMs
        timing = tickerTiming(plan, 1000 / frameMs, dpr)
        clock.retime(timing.frames)
      }
      const before = clock.progress
      const progress = clock.tick(now, frameMs, pausedRef.current)
      if (progress !== before) place(progress)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // restKey mewakili seluruh opsi selain `paused` (dibaca lewat pausedRef agar jeda tidak memulai ulang).
  }, [restKey, lane.w, lane.h, shown])

  const copyNodes = Array.from({ length: shown }, (_, i) =>
    vertical ? (
      <div key={i} ref={i === 0 ? copyRef : undefined} aria-hidden={i > 0 || undefined} style={{ paddingBottom: looped ? '0.8em' : 0 }}>
        {messages.map((m, j) => (
          <div key={j} style={{ textAlign: 'center', padding: '0.15em 0.5em', overflowWrap: 'anywhere' }}>
            {m}
          </div>
        ))}
      </div>
    ) : (
      <div key={i} ref={i === 0 ? copyRef : undefined} aria-hidden={i > 0 || undefined} style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        {messages.map((m, j) => (
          <Fragment key={j}>
            {j > 0 && <Separator text={source.separator} />}
            <span>{m}</span>
          </Fragment>
        ))}
        {looped && <Separator text={source.separator} />}
      </div>
    )
  )

  return (
    <div
      ref={trackRef}
      style={
        vertical
          ? { position: 'absolute', top: 0, left: 0, width: '100%', willChange: 'transform', backfaceVisibility: 'hidden' }
          : {
              position: 'absolute',
              top: 0,
              left: 0,
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              whiteSpace: 'nowrap',
              willChange: 'transform',
              backfaceVisibility: 'hidden'
            }
      }
    >
      {copyNodes}
    </div>
  )
}

/**
 * Gerak diam: pesan tampil satu per satu di tengah panel dengan transisi memudar. Pesan yang lebih lebar dari
 * panel diperkecil agar tetap satu baris dan terbaca utuh.
 */
function StaticMessages({ source, messages, lane }: { source: TickerSource; messages: string[]; lane: Size }): React.JSX.Element {
  const [index, setIndex] = useState(0)
  const [fits, setFits] = useState<number[]>([])
  const itemRefs = useRef<Array<HTMLSpanElement | null>>([])
  const count = messages.length
  const { paused, ...rest } = source
  const holdSec = source.holdSec
  // Ukuran pesan diukur ulang bila isi, gaya, atau lebar panel berubah.
  const restKey = JSON.stringify(rest)

  useEffect(() => {
    if (count < 2 || paused) return
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), holdSec * 1000)
    return () => window.clearInterval(id)
  }, [count, holdSec, paused])

  useLayoutEffect(() => {
    const room = lane.w * 0.94
    const next = messages.map((_, i) => {
      const w = itemRefs.current[i]?.offsetWidth ?? 0
      return w > room && room > 0 ? room / w : 1
    })
    setFits((prev) => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next))
  }, [restKey, lane.w])

  const current = index % Math.max(1, count)
  return (
    <>
      {messages.map((m, i) => (
        <div
          key={i}
          aria-hidden={i !== current || undefined}
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: i === current ? 1 : 0,
            transform: i === current ? 'none' : 'translateY(0.4em)',
            transition: 'opacity 0.6s ease, transform 0.6s ease'
          }}
        >
          <span
            ref={(el) => {
              itemRefs.current[i] = el
            }}
            style={{ display: 'inline-block', flexShrink: 0, whiteSpace: 'nowrap', transform: `scale(${fits[i] ?? 1})` }}
          >
            {m}
          </span>
        </div>
      ))}
    </>
  )
}
