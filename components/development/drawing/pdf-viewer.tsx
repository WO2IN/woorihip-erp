'use client'

import { useEffect, useRef, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import { Maximize, Minimize, Minus, Plus } from 'lucide-react'

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()

/** 도면 PDF 보기: 처음에 창 너비에 딱 맞추고, 확대·축소 버튼과 끌어서 옮기기만 둔다. */
export function PdfViewer({ url, lowered = false }: { url: string; lowered?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [width, setWidth] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [pages, setPages] = useState(0)
  const [full, setFull] = useState(false)

  useEffect(() => {
    const element = box.current
    if (!element) return
    const read = () => setWidth(Math.max(0, element.clientWidth - 16))
    read()
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => { setZoom(1) }, [url])

  // 전체화면: 이 뷰어만 화면 가득 채운다 (Esc 로 나온다).
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggleFull = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void root.current?.requestFullscreen?.() }

  const button = 'flex size-7 items-center justify-center rounded-md hover:bg-muted'
  return (
    <div ref={root} className="relative h-full w-full bg-slate-100 dark:bg-slate-900">
      <div className={`absolute right-3 z-10 ${lowered ? 'top-11' : 'top-3'} flex items-center gap-0.5 rounded-lg border bg-card/95 p-0.5 text-xs font-semibold shadow-sm`}>
        <button type="button" aria-label="축소" className={button} onClick={() => setZoom((value) => Math.max(0.5, +(value - 0.25).toFixed(2)))}><Minus className="size-3.5" /></button>
        <span className="w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="확대" className={button} onClick={() => setZoom((value) => Math.min(4, +(value + 0.25).toFixed(2)))}><Plus className="size-3.5" /></button>
        <button type="button" title="창에 맞추기" className="h-7 rounded-md px-2 hover:bg-muted" onClick={() => setZoom(1)}>맞춤</button>
        <button type="button" aria-label={full ? '전체화면 끝내기' : '전체화면'} title={full ? '전체화면 끝내기 (Esc)' : '전체화면'} className={button} onClick={toggleFull}>{full ? <Minimize className="size-3.5" /> : <Maximize className="size-3.5" />}</button>
      </div>
      <div
        ref={box}
        className="h-full w-full cursor-grab select-none overflow-auto p-2 active:cursor-grabbing"
        onMouseDown={(event) => {
          const element = box.current
          if (!element) return
          drag.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop }
        }}
        onMouseMove={(event) => {
          const element = box.current
          if (!element || !drag.current) return
          element.scrollLeft = drag.current.left - (event.clientX - drag.current.x)
          element.scrollTop = drag.current.top - (event.clientY - drag.current.y)
        }}
        onMouseUp={() => { drag.current = null }}
        onMouseLeave={() => { drag.current = null }}
        onDragStart={(event) => event.preventDefault()}
      >
        {width > 0 && (
          <Document
            file={url}
            onLoadSuccess={({ numPages }) => setPages(numPages)}
            loading={<p className="p-4 text-xs text-muted-foreground">도면을 불러오는 중…</p>}
            error={<p className="p-4 text-xs text-muted-foreground">PDF를 열지 못했습니다. 내려받아 확인해 주세요.</p>}
          >
            <div className="mx-auto flex w-max flex-col gap-3">
              {Array.from({ length: pages }, (_, index) => (
                <Page key={index} pageNumber={index + 1} width={Math.round(width * zoom)} renderTextLayer={false} renderAnnotationLayer={false} className="bg-white shadow" />
              ))}
            </div>
          </Document>
        )}
      </div>
    </div>
  )
}
