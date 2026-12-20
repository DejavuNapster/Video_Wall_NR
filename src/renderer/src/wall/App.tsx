import { useEffect, useState } from 'react'
import { panelGeometry, stripHeight, TOOLBAR_H, wallArea } from '@shared/panelGeometry'
import type { URect } from '@shared/snap'
import type { MonitorLayout, Rect, Tile } from '@shared/types'
import { scaleTileContent } from '@shared/contentScale'
import { BannerOverlay } from './components/BannerOverlay'
import { Panel } from './components/Panel'
import { Toast } from './components/Toast'
import { Toolbar } from './components/Toolbar'
import { useWall } from './store'
import { usePanelDrag, type DragPreview } from './useDrag'
import { focusUrlInput } from './urlInputs'

function useWindowSize(): { width: number; height: number } {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  useEffect(() => {
    const onResize = (): void => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

/**
 * Lapisan UI satu jendela wall. Posisi bilah/bingkai dihitung dengan fungsi yang sama dengan main
 * (panelGeometry), sehingga selalu sejajar dengan WebContentsView tile di bawah/atasnya.
 */
export function App(): React.JSX.Element | null {
  const state = useWall((s) => s.state)
  const pendingFocus = useWall((s) => s.pendingFocusTile)
  const size = useWindowSize()
  const { preview, begin } = usePanelDrag(size)

  useEffect(() => useWall.getState().init(), [])

  // Fokuskan kolom URL begitu panelnya tampil (setelah + Panel atau Ctrl+L).
  useEffect(() => {
    if (pendingFocus && focusUrlInput(pendingFocus)) useWall.getState().focusUrlLater(null)
  }, [pendingFocus, state])

  if (!state) return null
  const displayMode = state.wall.displayMode
  const edit = !displayMode
  // Banner mode strip: area wall bergeser turun setinggi strip agar panel tak menumpuk di atasnya.
  const stripInset = state.banner && state.banner.banner.mode === 'strip' ? stripHeight(size) : 0
  const fullscreenPanel = state.panelFullscreenTileId !== null
  const bannerEl = state.banner ? (
    <BannerOverlay banner={state.banner} top={edit && !fullscreenPanel ? TOOLBAR_H : 0} playSound={state.slot === 0} />
  ) : null
  // Panel layar penuh menutupi seluruh jendela: tidak ada yang perlu digambar di lapisan UI.
  if (fullscreenPanel) return (
    <>
      <Toast displayMode />
      {bannerEl}
    </>
  )

  const monitor = state.monitor
  const area = wallArea(size, edit, stripInset)

  return (
    <>
      {edit && <Toolbar state={state} />}

      {monitor && edit && state.wall.showBezel && (monitor.bezel.cols > 1 || monitor.bezel.rows > 1) && (
        <>
          {Array.from({ length: monitor.bezel.cols - 1 }, (_, i) => (
            <div
              key={`bc${i}`}
              className="pointer-events-none absolute w-0.5 bg-amber-400/80"
              style={{ left: area.x + (area.width * (i + 1)) / monitor.bezel.cols - 1, top: area.y, height: area.height }}
            />
          ))}
          {Array.from({ length: monitor.bezel.rows - 1 }, (_, i) => (
            <div
              key={`br${i}`}
              className="pointer-events-none absolute h-0.5 bg-amber-400/80"
              style={{ top: area.y + (area.height * (i + 1)) / monitor.bezel.rows - 1, left: area.x, width: area.width }}
            />
          ))}
        </>
      )}

      {monitor?.tiles.map((tile) => (
        <Panel
          key={tile.id}
          tile={tile}
          geo={panelGeometry(tile, monitor, size, edit, stripInset)}
          status={state.tileStatus[tile.id]}
          active={state.activeTileId === tile.id}
          edit={edit}
          onBeginDrag={begin}
        />
      ))}

      {monitor && edit && !monitor.tiles.length && (
        <div
          className="absolute flex flex-col items-center justify-center gap-1 text-center"
          style={{ left: area.x, top: area.y, width: area.width, height: area.height }}
        >
          <span className="text-sm text-sky-300/90">Monitor ini belum punya panel</span>
          <span className="text-xs text-sky-300/70">Klik "+ Panel" atau pilih Layout di toolbar</span>
        </div>
      )}

      {preview && monitor && (
        <DragGhost
          preview={preview}
          monitor={monitor}
          frameOf={(r) => panelGeometry(r, monitor, size, true, stripInset).frame}
          autoScale={state.wall.autoScale}
        />
      )}

      <Toast displayMode={displayMode} />
      {bannerEl}
    </>
  )
}

/** Ringkasan perubahan ukuran isi (zoom / huruf) bila "Skala isi" aktif, mis. "Zoom 100% → 50%". */
function contentScaleHint(tile: Tile, to: URect, grid: { cols: number; rows: number }): string | null {
  const source = tile.source
  const next = scaleTileContent(tile, to, grid).source
  if (next === source) return null
  if (source.type === 'web' && next.type === 'web' && next.zoom !== source.zoom) {
    return `Zoom ${Math.round(source.zoom * 100)}% → ${Math.round(next.zoom * 100)}%`
  }
  if ((source.type === 'clock' || source.type === 'ticker') && next.type === source.type && next.fontSize !== source.fontSize) {
    return `Huruf ${source.fontSize} → ${next.fontSize} px`
  }
  return null
}

const MODE_TEXT: Record<DragPreview['mode'], string> = {
  move: 'Geser',
  fit: 'Isi slot kosong',
  swap: 'Tukar panel',
  resize: 'Ubah ukuran'
}

/** Kotak bayangan saat menggeser / mengubah ukuran panel, plus kotak tujuan panel yang ditukar. */
function DragGhost({
  preview,
  monitor,
  frameOf,
  autoScale
}: {
  preview: DragPreview
  monitor: MonitorLayout
  frameOf: (r: URect) => Rect
  autoScale: boolean
}): React.JSX.Element {
  const f = frameOf(preview.rect)
  const tile = monitor.tiles.find((t) => t.id === preview.tileId)
  const other = preview.swap ? monitor.tiles.find((t) => t.id === preview.swap!.tileId) : undefined
  const tone = !preview.valid
    ? 'border-red-500 bg-red-500/20'
    : preview.mode === 'swap'
      ? 'border-amber-400 bg-amber-400/15'
      : preview.mode === 'fit'
        ? 'border-emerald-400 bg-emerald-400/15'
        : 'border-sky-400 bg-sky-400/15'

  const lines: string[] = []
  if (!preview.valid) lines.push('Bertumpuk — tidak bisa ditaruh di sini')
  else if (preview.mode === 'swap') lines.push(`Tukar dengan ${other?.label || 'panel ini'}`)
  else lines.push(`${MODE_TEXT[preview.mode]} · ${preview.rect.w}×${preview.rect.h}`)
  if (preview.valid && autoScale && tile) {
    const hint = contentScaleHint(tile, preview.rect, monitor)
    if (hint) lines.push(hint)
  }
  if (preview.mode === 'move' || preview.mode === 'fit') {
    lines.push(monitor.layoutMode === 'free' ? 'Shift: isi penuh slot kosong' : 'Shift: pertahankan ukuran')
  }
  const small = f.width < 160 || f.height < 70

  return (
    <>
      {preview.swap && (
        <SwapGhost frame={frameOf(preview.swap.rect)} label={other?.label || 'Panel'} hint={autoScale && other ? contentScaleHint(other, preview.swap.rect, monitor) : null} />
      )}
      <div
        className={`pointer-events-none absolute flex items-center justify-center overflow-hidden rounded-sm border-2 ${tone}`}
        style={{ left: f.x, top: f.y, width: f.width, height: f.height }}
      >
        {!small && (
          <div className="flex max-w-full flex-col items-center gap-0.5 rounded bg-slate-950/85 px-2 py-1 text-center text-xs text-slate-100 shadow">
            {lines.map((l, i) => (
              <span key={i} className={`truncate ${i === 0 ? 'font-medium' : 'text-[11px] text-slate-400'}`}>
                {l}
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function SwapGhost({ frame, label, hint }: { frame: Rect; label: string; hint: string | null }): React.JSX.Element {
  return (
    <div
      className="pointer-events-none absolute flex items-center justify-center overflow-hidden rounded-sm border-2 border-dashed border-amber-400/80 bg-amber-400/10"
      style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}
    >
      {frame.width >= 120 && frame.height >= 50 && (
        <div className="flex max-w-full flex-col items-center rounded bg-slate-950/85 px-2 py-1 text-center text-xs text-amber-200">
          <span className="truncate">{label} pindah ke sini</span>
          {hint && <span className="truncate text-[11px] text-slate-400">{hint}</span>}
        </div>
      )}
    </div>
  )
}
