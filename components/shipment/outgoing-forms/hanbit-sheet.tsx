'use client'

import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { hanbitCells } from '@/lib/hanbit-cells'
import type { HanbitBorder, HanbitLayoutCell } from '@/lib/hanbit-layout'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { JSON_HEADERS } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import type { Report } from './sheet-parts'
import { reloadHanbitLayout, useHanbitLayout } from './use-hanbit-layout'

/*
 * 한빛티앤아이 검사 성적서: 고객 엑셀 양식(품명 mm 규격 시트)을 그대로 그린다.
 * 칸 크기·글자·테두리·병합·그림은 양식 파일에서 읽고, 바뀌는 칸만 성적서 값으로 채운다 (엑셀 출력과 같은 규칙).
 * 보기 전용이다. 측정값은 왼쪽 '측정값 입력' 창에서 적는다.
 * 엑셀 인쇄 설정(A4 한 장에 맞춤, 여백)대로 놓아서 화면 인쇄도 엑셀 인쇄와 같은 자리에 나온다.
 */

const PX_PER_MM = 96 / 25.4
/** 제목 'Inspection Report' 글자색 (엑셀 출력 lib/hanbit-excel.ts 와 같게) */
const TITLE_BLUE = '#0070C0'
/** 출하성적서 종이(article)의 안쪽 여백. 엑셀 여백에서 이만큼 빼고 놓는다. */
const SHEET_PADDING = { left: 4, top: 3 }

const BORDER_WIDTH: Record<HanbitBorder, number> = { hair: 1, thin: 1, dotted: 1, dashed: 1, medium: 2, thick: 3, double: 3 }

type Line = { key: string; horizontal: boolean; x: number; y: number; length: number; style: HanbitBorder }

/** 칸 테두리를 격자선 위의 선으로 모은다. 붙은 두 칸이 같은 선을 그리면 하나만 남긴다. */
function gridLines(cells: HanbitLayoutCell[], colX: number[], rowY: number[]) {
  const lines = new Map<string, Line>()
  const add = (horizontal: boolean, x: number, y: number, length: number, style: HanbitBorder | undefined) => {
    if (!style || length <= 0) return
    const key = `${horizontal ? 'h' : 'v'}:${x.toFixed(1)}:${y.toFixed(1)}:${length.toFixed(1)}`
    const current = lines.get(key)
    if (!current || BORDER_WIDTH[style] > BORDER_WIDTH[current.style]) lines.set(key, { key, horizontal, x, y, length, style })
  }
  for (const cell of cells) {
    const left = colX[cell.col]
    const right = colX[cell.col + cell.colSpan]
    const top = rowY[cell.row]
    const bottom = rowY[cell.row + cell.rowSpan]
    add(true, left, top, right - left, cell.border.top)
    add(true, left, bottom, right - left, cell.border.bottom)
    add(false, left, top, bottom - top, cell.border.left)
    add(false, right, top, bottom - top, cell.border.right)
  }
  return [...lines.values()]
}

function lineStyle(line: Line, unit: number): CSSProperties {
  const width = BORDER_WIDTH[line.style] * unit
  const base: CSSProperties = line.horizontal
    ? { left: line.x, top: line.y - width / 2, width: line.length, height: width }
    : { left: line.x - width / 2, top: line.y, width, height: line.length }
  const side = line.horizontal ? 'borderTop' : 'borderLeft'
  if (line.style === 'double') {
    return { ...base, [side]: `${unit}px solid #000`, [line.horizontal ? 'borderBottom' : 'borderRight']: `${unit}px solid #000` }
  }
  const dash = line.style === 'dotted' ? 'dotted' : line.style === 'dashed' ? 'dashed' : 'solid'
  return { ...base, [side]: `${width}px ${dash} #000` }
}

const JUSTIFY: Record<string, string> = { left: 'flex-start', center: 'center', centerContinuous: 'center', distributed: 'center', right: 'flex-end', justify: 'flex-start', fill: 'flex-start' }
const ALIGN: Record<string, string> = { top: 'flex-start', middle: 'center', distributed: 'center', justify: 'center', bottom: 'flex-end' }

function textStyle(cell: HanbitLayoutCell): CSSProperties {
  return {
    fontFamily: `'${cell.font.name}', 굴림, Gulim, 'Malgun Gothic', sans-serif`,
    fontSize: `${(cell.font.size * 96) / 72}px`,
    fontWeight: cell.font.bold ? 700 : 400,
    fontStyle: cell.font.italic ? 'italic' : undefined,
    textDecoration: cell.font.underline ? 'underline' : undefined,
    color: cell.font.color,
    lineHeight: 1.2,
    textAlign: cell.align.horizontal === 'center' || cell.align.horizontal === 'centerContinuous' ? 'center' : cell.align.horizontal === 'right' ? 'right' : 'left',
  }
}

export function HanbitSheet({ report, writerName, canUpload }: { report: Report; writerName: string; canUpload: boolean }) {
  const product = report.product || report.spec
  const { layout, error, text } = useHanbitLayout(product)
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function deleteDrawing() {
    setBusy(true)
    try {
      const response = await fetch('/api/outgoing-reports/hanbit-drawing', { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ product }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '도면을 지우지 못했습니다.')
      reloadHanbitLayout(product)
      setConfirmDelete(false)
      toast.success('도면을 지웠습니다.')
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : '도면을 지우지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  async function uploadDrawing(file: File) {
    setBusy(true)
    try {
      const body = new FormData()
      body.set('product', product)
      body.set('file', file)
      const response = await fetch('/api/outgoing-reports/hanbit-drawing', { method: 'POST', body })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '도면을 넣지 못했습니다.')
      reloadHanbitLayout(product)
      toast.success('도면을 넣었습니다. 같은 폭의 다음 성적서에도 나옵니다.')
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : '도면을 넣지 못했습니다.')
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }
  const geometry = useMemo(() => {
    if (!layout) return null
    const colX = layout.cols.reduce<number[]>((acc, width) => [...acc, acc[acc.length - 1] + width], [0])
    const rowY = layout.rows.reduce<number[]>((acc, height) => [...acc, acc[acc.length - 1] + height], [0])
    const width = colX[colX.length - 1]
    const height = rowY[rowY.length - 1]
    // 엑셀 인쇄 설정: A4 한 장에 맞춤. 여백 안쪽에 들어가도록 줄인다.
    const printableWidth = (210 - layout.margins.left - layout.margins.right) * PX_PER_MM
    const printableHeight = (297 - layout.margins.top - layout.margins.bottom) * PX_PER_MM
    const scale = Math.min(printableWidth / width, printableHeight / height, 1)
    return { colX, rowY, width, height, scale }
  }, [layout])
  const lines = useMemo(() => (layout && geometry ? gridLines(layout.cells, geometry.colX, geometry.rowY) : []), [layout, geometry])

  if (!layout || !geometry) {
    return (
      <div className="flex min-h-[120mm] items-center justify-center px-6 text-center text-[13px] text-slate-500">
        {error || '한빛 양식을 불러오는 중…'}
      </div>
    )
  }

  const { colX, rowY, width, height, scale } = geometry
  const filled = hanbitCells(report, writerName, text)
  const unit = 1 / scale

  return (
    <div
      className="shrink-0"
      style={{
        marginLeft: `${layout.margins.left - SHEET_PADDING.left}mm`,
        marginTop: `${layout.margins.top - SHEET_PADDING.top}mm`,
        width: width * scale,
        height: height * scale,
      }}
    >
      <div className="relative bg-white text-black" style={{ width, height, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
        {layout.cells.map((cell) => {
          const value = cell.address in filled ? filled[cell.address] : cell.text
          const box: CSSProperties = {
            left: colX[cell.col],
            top: rowY[cell.row],
            width: colX[cell.col + cell.colSpan] - colX[cell.col],
            height: rowY[cell.row + cell.rowSpan] - rowY[cell.row],
          }
          if (!value) return null
          const style = textStyle(cell)
          return (
            <div
              key={cell.address}
              className={cn('absolute flex px-[2px]', cell.align.wrap ? 'overflow-hidden' : 'overflow-visible')}
              style={{ ...box, justifyContent: JUSTIFY[cell.align.horizontal] ?? 'flex-start', alignItems: ALIGN[cell.align.vertical] ?? 'flex-end' }}
            >
              <span style={{ ...style, whiteSpace: cell.align.wrap ? 'pre-wrap' : 'pre', wordBreak: 'keep-all' }}>
                {cell.address === 'H1' && value.includes('\n') ? (
                  // 제목: 'Inspection Report' 줄만 파란 글씨 (엑셀 출력과 같게)
                  <>
                    {value.slice(0, value.indexOf('\n') + 1)}
                    <span style={{ color: TITLE_BLUE }}>{value.slice(value.indexOf('\n') + 1)}</span>
                  </>
                ) : value}
              </span>
            </div>
          )
        })}
        {layout.images.map((image, index) => {
          const fullWidth = image.width / Math.max(0.01, 1 - image.crop.l - image.crop.r)
          const fullHeight = image.height / Math.max(0.01, 1 - image.crop.t - image.crop.b)
          return (
            <div key={index} className="pointer-events-none absolute overflow-hidden" style={{ left: image.x, top: image.y, width: image.width, height: image.height }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.src} alt="" style={{ position: 'absolute', maxWidth: 'none', width: fullWidth, height: fullHeight, left: -image.crop.l * fullWidth, top: -image.crop.t * fullHeight }} />
            </div>
          )
        })}
        {lines.map((line) => <div key={line.key} className="pointer-events-none absolute" style={lineStyle(line, unit)} />)}
        {/* 도면 자리: 도면이 없으면 넣는 버튼, 있으면 마우스를 올렸을 때 바꾸는 버튼 (인쇄에는 안 나온다) */}
        {canUpload && product && (layout.hasDrawing ? (
          // 도면이 있으면 마우스를 올렸을 때 바꾸기 · 삭제 (인쇄에는 안 나온다)
          <div
            className="no-print group absolute flex items-center justify-center gap-2 rounded-md transition hover:bg-slate-900/5 print:hidden"
            style={{ left: layout.drawingArea.x, top: layout.drawingArea.y, width: layout.drawingArea.width, height: layout.drawingArea.height }}
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-2 text-[15px] font-semibold text-slate-700 opacity-0 shadow-md ring-1 ring-slate-200 transition group-hover:opacity-100 hover:bg-white"
            >
              <RefreshCw className="size-4" /> {busy ? '처리 중…' : '도면 바꾸기'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-2 text-[15px] font-semibold text-red-600 opacity-0 shadow-md ring-1 ring-red-200 transition group-hover:opacity-100 hover:bg-red-50"
            >
              <Trash2 className="size-4" /> 삭제
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
            className="no-print absolute m-[6px] flex items-center justify-center rounded-md border-2 border-dashed border-blue-300 bg-blue-50/60 transition hover:border-blue-400 hover:bg-blue-50 print:hidden"
            style={{ left: layout.drawingArea.x, top: layout.drawingArea.y, width: layout.drawingArea.width - 12, height: layout.drawingArea.height - 12 }}
          >
            <span className="flex flex-col items-center gap-2 text-blue-600">
              <ImagePlus className="size-10" strokeWidth={1.5} />
              <span className="text-[18px] font-bold">{busy ? '처리 중…' : '도면 그림 넣기'}</span>
              <span className="text-[13px] text-blue-500/80">눌러서 그림 파일(png · jpg) 고르기 · 같은 폭 성적서에 계속 쓰입니다</span>
            </span>
          </button>
        ))}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadDrawing(file) }}
      />
      <ConfirmDeleteDialog
        open={confirmDelete}
        onOpenChange={(open) => { if (!open) setConfirmDelete(false) }}
        title="도면 삭제"
        pending={busy}
        onConfirm={() => void deleteDrawing()}
      >
        {layout.sheet ? `${layout.sheet}mm` : `'${product}'`} 도면을 지웁니다. 같은 폭의 다른 성적서에서도 도면 자리가 비고, 다시 넣을 수 있습니다.
      </ConfirmDeleteDialog>
    </div>
  )
}
