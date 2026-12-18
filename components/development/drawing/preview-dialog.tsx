'use client'

import dynamic from 'next/dynamic'
import { Download } from 'lucide-react'
import { OutdatedBanner, type Preview } from '@/components/development/drawing/shared'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { fileKind } from '@/lib/file-types'

const PdfViewer = dynamic(() => import('@/components/development/drawing/pdf-viewer').then((mod) => mod.PdfViewer), { ssr: false })

/** 도면 미리보기. PDF·이미지는 창 안에 띄우고, CAD 파일은 내려받기로 안내한다. */
export function PreviewDialog({ preview, onClose }: { preview: Preview | null; onClose: () => void }) {
  const revision = preview?.revision
  const kind = fileKind(revision?.fileName)?.preview
  const url = `/api/files/${revision?.fileId}`
  return (
    <Dialog open={preview != null} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent className="flex h-[90vh] max-w-[95vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1200px]">
        <DialogHeader className="flex-row items-center gap-3 border-b px-5 py-3 pr-12 text-left">
          <span className={`rounded-md px-2 py-0.5 font-mono text-sm font-bold text-white ${preview?.outdated ? 'bg-slate-500' : 'bg-teal-600'}`}>Rev.{revision?.rev}</span>
          <span className="min-w-0 flex-1">
            <DialogTitle className="truncate text-base font-extrabold">{preview?.title}</DialogTitle>
            <DialogDescription className="truncate text-xs">{revision?.fileName}</DialogDescription>
          </span>
          <a className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border bg-card px-3 text-[13px] font-semibold hover:bg-muted" href={`${url}?download=true`}><Download className="h-3.5 w-3.5" />내려받기</a>
        </DialogHeader>
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-slate-100 dark:bg-black/30">
          {preview?.outdated && revision && <OutdatedBanner rev={revision.rev} />}
          {kind === 'pdf' ? (
            <PdfViewer url={url} lowered={preview?.outdated} />
          ) : kind === 'image' ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={revision?.fileName} className="max-h-full max-w-full object-contain" />
          ) : (
            <p className="px-6 text-center text-sm text-muted-foreground">CAD 파일(DWG · DXF)은 화면에서 미리 볼 수 없습니다. 내려받아 CAD 프로그램으로 열어 주세요.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
