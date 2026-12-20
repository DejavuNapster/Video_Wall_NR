import { useCallback, useEffect, useRef, useState } from 'react'
import { computeDrag, isNoopDrag, type DragInput, type DragKind, type DragResult } from '@shared/dragMath'
import { gridUnit, stripHeight, wallArea } from '@shared/panelGeometry'
import { useWall } from './store'

export type { DragKind }

/** Ambang magnet dalam piksel layar. */
const SNAP_PX = 12

export interface DragPreview extends DragResult {
  tileId: string
}

interface Session extends DragInput {
  startX: number
  startY: number
  /** Mode Grid: geser ke area kosong = isi penuh slot. Mode Bebas: ukuran dipertahankan selama muat. */
  gridMode: boolean
}

/**
 * Persegi baru (unit grid) dari gerakan mouse.
 * Alt mematikan magnet sementara; Shift membalik perilaku isi-slot (Grid: pertahankan ukuran, Bebas: isi slot).
 */
function compute(s: Session, dx: number, dy: number, altKey: boolean, shiftKey: boolean): DragPreview {
  return { tileId: s.tileId, ...computeDrag({ ...s, snap: s.snap && !altKey, fill: s.gridMode !== shiftKey }, dx, dy) }
}

/**
 * Geser / ubah ukuran panel. Selama sesi, UI wall dinaikkan ke atas tile (overlay) dan hanya kotak
 * bayangan yang bergerak; panel asli baru dipindah saat tombol mouse dilepas.
 */
export function usePanelDrag(size: { width: number; height: number }): {
  preview: DragPreview | null
  begin: (e: React.PointerEvent, tileId: string, kind: DragKind) => void
} {
  const [preview, setPreview] = useState<DragPreview | null>(null)
  const session = useRef<Session | null>(null)
  const latest = useRef<DragPreview | null>(null)
  const lastPointer = useRef<{ x: number; y: number; alt: boolean; shift: boolean } | null>(null)

  const finish = useCallback((commit: boolean) => {
    const s = session.current
    const p = latest.current
    session.current = null
    latest.current = null
    lastPointer.current = null
    setPreview(null)
    const store = useWall.getState()
    store.holdOverlay('drag', false)
    if (!s || !p || !commit || isNoopDrag(s.start, p)) return
    if (!p.valid) {
      store.setNotice({ kind: 'warn', text: 'Panel bertumpuk dengan panel lain — dikembalikan ke posisi semula' })
      return
    }
    const scaleContent = store.state?.wall.autoScale ?? true
    const edit = p.swap
      ? window.wallApi.edit({ op: 'swapTiles', tileId: s.tileId, otherId: p.swap.tileId, scaleContent })
      : window.wallApi.edit({ op: 'moveResize', tileId: s.tileId, ...p.rect, scaleContent })
    void store.run(edit)
  }, [])

  useEffect(() => {
    const update = (x: number, y: number, alt: boolean, shift: boolean): void => {
      const s = session.current
      if (!s) return
      lastPointer.current = { x, y, alt, shift }
      const p = compute(s, x - s.startX, y - s.startY, alt, shift)
      latest.current = p
      setPreview(p)
    }
    const move = (e: PointerEvent): void => update(e.clientX, e.clientY, e.altKey, e.shiftKey)
    const up = (): void => {
      if (session.current) finish(true)
    }
    const cancel = (): void => {
      if (session.current) finish(false)
    }
    // Shift/Alt ditekan atau dilepas tanpa menggerakkan mouse: pratinjau langsung diperbarui.
    const modifier = (e: KeyboardEvent): void => {
      const lp = lastPointer.current
      if (session.current && lp && (e.key === 'Shift' || e.key === 'Alt')) {
        e.preventDefault()
        update(lp.x, lp.y, e.altKey, e.shiftKey)
      }
    }
    const keydown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') cancel()
      else modifier(e)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', modifier)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', modifier)
      window.removeEventListener('blur', cancel)
    }
  }, [finish])

  const begin = useCallback(
    (e: React.PointerEvent, tileId: string, kind: DragKind) => {
      if (e.button !== 0) return
      const state = useWall.getState().state
      const monitor = state?.monitor
      const tile = monitor?.tiles.find((t) => t.id === tileId)
      if (!state || !monitor || !tile) return
      // Banner mode strip: grid snap mengikuti area wall yang bergeser turun setinggi strip.
      const banner = state.banner
      const stripInset = banner && banner.banner.mode === 'strip' ? stripHeight(size) : 0
      e.preventDefault()
      e.stopPropagation()
      ;(e.target as Element).setPointerCapture?.(e.pointerId)
      window.wallApi.setActiveTile(tileId)
      const start = { x: tile.x, y: tile.y, w: tile.w, h: tile.h }
      const area = wallArea(size, true, stripInset)
      const unit = gridUnit(monitor, area)
      // Titik yang dipegang (unit grid). Setengah gap digeser agar celah antarsel terbagi rata ke kedua sisinya.
      const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))
      const grab = {
        x: clamp((e.clientX - area.x - monitor.gap / 2) / unit.x, start.x, start.x + start.w - 0.001),
        y: clamp((e.clientY - area.y - monitor.gap / 2) / unit.y, start.y, start.y + start.h - 0.001)
      }
      session.current = {
        tileId,
        kind,
        startX: e.clientX,
        startY: e.clientY,
        start,
        monitor,
        unit,
        grab,
        gridMode: monitor.layoutMode !== 'free',
        snap: monitor.layoutMode === 'free' && state.wall.snap,
        snapPx: SNAP_PX
      }
      lastPointer.current = { x: e.clientX, y: e.clientY, alt: e.altKey, shift: e.shiftKey }
      const first: DragPreview = { tileId, rect: start, valid: true, mode: kind === 'move' ? 'move' : 'resize' }
      latest.current = first
      setPreview(first)
      useWall.getState().holdOverlay('drag', true)
    },
    [size]
  )

  return { preview, begin }
}
