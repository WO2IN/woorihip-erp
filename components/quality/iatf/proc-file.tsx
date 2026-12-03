'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Download, Eye, EyeOff, Loader2, Paperclip, RefreshCw, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Proc, ProcFile } from '@/lib/iatf/model'
import { cn } from '@/lib/utils'
import { useIatf } from './store'
import { BTN, BTN_SM } from './ui'

export const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`)
const extOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''
/** 화면에서 미리 볼 수 있는 파일: pptx(화면에서 그림) · pdf(브라우저). 예전 형식 ppt 는 내려받기만 */
export const canPreview = (name: string) => ['pptx', 'pdf'].includes(extOf(name))
export const fileUrl = (file: ProcFile, download = false) => `/api/files/${file.id}${download ? '?download=true' : ''}`

/** 개정 절차서 표의 '절차서 파일' 칸: 첨부 · 미리보기 · 내려받기 · 바꾸기 · 빼기 */
export function ProcFileCell({ proc }: { proc: Proc }) {
  const { commit, confirm } = useIatf()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const file = proc.file

  async function upload(picked: File) {
    setBusy(true)
    try {
      const form = new FormData()
      form.append('file', picked)
      form.append('procId', proc.id)
      const response = await fetch('/api/quality/iatf/proc-file', { method: 'POST', body: form })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || '파일을 올리지 못했습니다.')
      const old = proc.file
      commit(() => { proc.file = body.data as ProcFile }, true)
      if (old) void removeProcFile(old.id)
      toast.success(old ? '새 파일로 바꿨습니다' : '파일을 첨부했습니다')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '파일을 올리지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <input ref={input} type="file" accept=".ppt,.pptx,.pdf" className="hidden" onChange={(event) => { const picked = event.target.files?.[0]; event.target.value = ''; if (picked) void upload(picked) }} />
      {file ? (
        <>
          {/* 파일 이름은 칸에 쓰지 않고, 아이콘에 마우스를 올리면 보인다. */}
          {canPreview(file.name)
            ? <IconButton tone="blue" label={`미리보기 — ${file.name}`} onClick={() => setPreview(true)}><Eye className="size-4" /></IconButton>
            : <span title=".ppt(예전 형식)은 미리보기를 할 수 없습니다" className="flex size-7 shrink-0 items-center justify-center text-muted-foreground/40"><EyeOff className="size-4" /></span>}
          <IconButton tone="slate" label={`다운로드 — ${file.name} (${sizeText(file.size)})`} href={fileUrl(file, true)}><Download className="size-4" /></IconButton>
          <IconButton tone="amber" label="다른 파일로 바꾸기" disabled={busy} onClick={() => input.current?.click()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}</IconButton>
          <IconButton tone="red" label="파일 빼기" onClick={() => confirm(`'${proc.name}' 절차서의 파일을 뺄까요?`, () => { commit(() => { proc.file = undefined }, true); void removeProcFile(file.id) })}>
            <Trash2 className="size-4" />
          </IconButton>
        </>
      ) : (
        <button type="button" disabled={busy} className={cn(BTN_SM, 'h-8 px-2.5 text-muted-foreground')} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Paperclip className="size-3.5" />}파일 첨부
        </button>
      )}
      {preview && file && <PreviewDialog file={file} onClose={() => setPreview(false)} />}
    </div>
  )
}

const ICON_TONE = {
  blue: 'text-blue-600 hover:text-blue-800 dark:text-blue-300 dark:hover:text-blue-200',
  slate: 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
  amber: 'text-amber-600 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200',
  red: 'text-red-600 hover:text-red-800 dark:text-red-300 dark:hover:text-red-200',
} as const

function IconButton({ label, onClick, href, disabled, tone, children }: { label: string; onClick?: () => void; href?: string; disabled?: boolean; tone: keyof typeof ICON_TONE; children: React.ReactNode }) {
  const className = cn('flex size-7 shrink-0 items-center justify-center transition hover:scale-110 disabled:opacity-50', ICON_TONE[tone])
  if (href) return <a href={href} title={label} aria-label={label} className={className}>{children}</a>
  return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className={className}>{children}</button>
}

/** 올린 파일을 지운다 (절차서에서 빼거나 바꿀 때) */
export async function removeProcFile(id: string) {
  await fetch('/api/quality/iatf/proc-file', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => null)
}

/** 미리보기 창. pptx 는 화면에서 슬라이드로 그리고, pdf 는 브라우저로 연다. 못 그리면 내려받기를 안내한다. */
export function PreviewDialog({ file, onClose }: { file: ProcFile; onClose: () => void }) {
  const isPdf = extOf(file.name) === 'pdf'
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="flex h-[92dvh] w-[min(96vw,1100px)] max-w-none flex-col gap-3 sm:max-w-none">
        <DialogHeader className="flex-row items-center gap-3 pr-8">
          <DialogTitle className="min-w-0 flex-1 truncate text-base">{file.name}</DialogTitle>
          <a className={BTN} href={fileUrl(file, true)}><Download className="size-4" />다운로드</a>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-muted/40">
          {isPdf ? <iframe title={file.name} src={fileUrl(file)} className="size-full" /> : <PptxView file={file} />}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * 표 칸을 '채우기 없음'으로 지정한 파일은 PowerPoint 에서 흰색으로 보이는데, pptx-preview 는 이 지정을 무시하고
 * 표 스타일의 강조색(파랑 계열 연한 톤)을 칠한다. 그려 보내기 전에 '채우기 없음'을 흰색 채우기로 바꿔서 넘긴다.
 * (슬라이드뿐 아니라 마스터·레이아웃의 표 머리말도 같은 문제라 함께 바꾼다. 선 모양의 noFill 은 건드리지 않는다.)
 */
async function whitenEmptyCellFills(data: ArrayBuffer): Promise<ArrayBuffer> {
  try {
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(data)
    let changed = false
    const names = Object.keys(zip.files).filter((name) => /^ppt\/(slides\/slide|slideLayouts\/slideLayout|slideMasters\/slideMaster)\d+\.xml$/.test(name))
    for (const name of names) {
      const xml = await zip.file(name)!.async('string')
      if (!xml.includes('<a:tc') || !xml.includes('<a:noFill/>')) continue
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      let count = 0
      doc.querySelectorAll('tcPr').forEach((cell) => {
        for (const child of Array.from(cell.children)) {
          if (child.tagName !== 'a:noFill') continue
          const fill = doc.createElementNS(child.namespaceURI, 'a:solidFill')
          const color = doc.createElementNS(child.namespaceURI, 'a:srgbClr')
          color.setAttribute('val', 'FFFFFF')
          fill.appendChild(color)
          cell.replaceChild(fill, child)
          count += 1
        }
      })
      if (count) {
        zip.file(name, new XMLSerializer().serializeToString(doc))
        changed = true
      }
    }
    return changed ? await zip.generateAsync({ type: 'arraybuffer' }) : data
  } catch {
    return data
  }
}

function PptxView({ file }: { file: ProcFile }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading')
  useEffect(() => {
    let stop = false
    let viewer: { destroy: () => void } | null = null
    const timer = window.setTimeout(() => { if (!stop) setState((current) => (current === 'loading' ? 'error' : current)) }, 30000)
    ;(async () => {
      try {
        const [{ init }, response] = await Promise.all([import('pptx-preview'), fetch(fileUrl(file), { cache: 'no-store' })])
        if (!response.ok) throw new Error('load')
        const data = await whitenEmptyCellFills(await response.arrayBuffer())
        if (stop || !box.current) return
        const width = Math.min(1000, box.current.clientWidth - 32)
        const previewer = init(box.current, { width, height: Math.round((width * 9) / 16), mode: 'list' })
        viewer = previewer
        await previewer.preview(data)
        // pptx-preview 는 칸이 1개뿐인 표의 너비 정보를 읽지 못해 칸 하나를 30px 로 그린다 (글자가 세로로 길게 늘어짐).
        // 그려진 표가 자기 틀(도형 크기)보다 많이 좁으면 틀 너비에 맞춘다.
        box.current.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
          const frame = table.parentElement
          if (frame && table.offsetWidth < frame.offsetWidth * 0.9) table.style.width = '100%'
        })
        if (!stop) setState('done')
      } catch {
        if (!stop) setState('error')
      } finally {
        window.clearTimeout(timer)
      }
    })()
    return () => { stop = true; window.clearTimeout(timer); viewer?.destroy() }
  }, [file])
  return (
    <div className="relative min-h-full">
      {state !== 'done' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-muted/40 text-sm text-muted-foreground">
          {state === 'loading' ? (
            <><Loader2 className="size-6 animate-spin" />슬라이드를 불러오는 중…</>
          ) : (
            <>
              이 파일은 화면에서 미리 볼 수 없습니다.
              <a className={BTN} href={fileUrl(file, true)}><Download className="size-4" />다운로드해서 열기</a>
            </>
          )}
        </div>
      )}
      <div ref={box} className={cn('flex justify-center p-4', state === 'error' && 'invisible')} />
    </div>
  )
}
