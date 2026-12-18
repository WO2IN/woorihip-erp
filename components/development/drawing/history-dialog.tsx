'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import { Download, Eye, FileSpreadsheet, Pencil, Printer, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { downloadHistoryExcel, printHistory } from '@/components/development/drawing/history-export'
import { day, dayTime, current, FileBadge, IconAction, OutdatedBanner } from '@/components/development/drawing/shared'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { type Drawing, type DrawingRevision } from '@/lib/drawings'
import { fileKind } from '@/lib/file-types'
import { cn } from '@/lib/utils'

const PdfViewer = dynamic(() => import('@/components/development/drawing/pdf-viewer').then((mod) => mod.PdfViewer), { ssr: false })

/** 도면 하나의 개정 이력: 표로 한눈에 보고, 고른 개정의 도면을 바로 아래에서 미리 본다. */
export function HistoryDialog({ drawing, onClose, onView, onEdit, onRemove }: {
  drawing: Drawing | null
  onClose: () => void
  onView: (revision: DrawingRevision) => void
  onEdit: (revision: DrawingRevision) => void
  onRemove: (revision: DrawingRevision) => void
}) {
  const [pickedId, setPickedId] = useState('')
  // 창이 닫히는 동안에도 마지막 내용을 유지한다.
  const [held, setHeld] = useState(drawing)
  if (drawing && drawing !== held) setHeld(drawing)
  const row = held
  const latest = row ? current(row) : null
  const picked = row?.revisions.find((item) => item.id === pickedId) ?? latest
  const old = picked != null && latest != null && picked.id !== latest.id
  const url = picked ? `/api/files/${picked.fileId}` : ''
  const kind = fileKind(picked?.fileName)?.preview

  return (
    <Dialog open={drawing != null} onOpenChange={(next) => { if (!next) { onClose(); setPickedId('') } }}>
      <DialogContent className="max-h-[94dvh] w-[96vw] gap-0 overflow-y-auto p-0 sm:max-w-[1400px]">
        {row && latest && picked && (
          <>
            <DialogHeader className="gap-3 border-b bg-muted/40 px-6 py-5 pr-14 text-left">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-2xl font-bold text-foreground">{row.company}</span>
                <DialogTitle className="rounded-lg bg-slate-900 px-2.5 py-1 text-base font-bold text-white dark:bg-white dark:text-slate-900">{row.product}</DialogTitle>
              </div>
              <DialogDescription className="sr-only">{row.company} {row.product} 개정 이력</DialogDescription>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                  {[
                    ['도면번호', row.drawingNo || '-'],
                    ['개정', `${row.revisions.length - 1}회`],
                    ['최초 등록', day(row.revisions[0].registeredAt)],
                  ].map(([label, value]) => (
                    <span key={label} className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1"><span className="text-muted-foreground">{label}</span><b className="font-bold text-foreground">{value}</b></span>
                  ))}
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-2.5 py-1 font-bold text-white">최신 <span className="font-mono">Rev.{latest.rev}</span></span>
                  <span className="ml-auto flex gap-1.5">
                    <button type="button" onClick={() => void downloadHistoryExcel(row).catch(() => toast.error('엑셀을 만들지 못했습니다.'))} className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-card px-3 text-[13px] font-semibold shadow-xs hover:bg-muted"><FileSpreadsheet className="size-3.5 text-emerald-600" />엑셀</button>
                    <button type="button" onClick={() => { if (!printHistory(row)) toast.error('인쇄 창이 막혔습니다. 팝업을 허용해 주세요.') }} className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-card px-3 text-[13px] font-semibold shadow-xs hover:bg-muted"><Printer className="size-3.5" />인쇄</button>
                  </span>
              </div>
            </DialogHeader>
            <div className="space-y-5 px-6 py-5">
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[900px] text-[15px]">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      {['Rev', '상태', '개정사항', '담당자', '개정일자', '재질', '도금스펙', '등록', ''].map((head) => <th key={head} className="whitespace-nowrap px-3 py-2 text-left font-semibold">{head}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {[...row.revisions].reverse().map((revision) => {
                      const isLatest = revision.id === latest.id
                      const selected = revision.id === picked.id
                      return (
                        <tr key={revision.id} onClick={() => setPickedId(revision.id)} className={cn('cursor-pointer border-t transition-colors', selected ? (isLatest ? 'bg-teal-50 dark:bg-teal-500/10' : 'bg-slate-100 dark:bg-white/10') : 'hover:bg-muted/40', !isLatest && 'text-muted-foreground')}>
                          <td className="whitespace-nowrap px-3 py-2.5"><span className={cn('whitespace-nowrap rounded-md px-2 py-0.5 font-mono text-[13px] font-bold', isLatest ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200')}>Rev.{revision.rev}</span></td>
                          <td className="whitespace-nowrap px-3 py-2.5"><span className={cn('inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold', isLatest ? 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>{isLatest ? '최신' : '구본'}</span></td>
                          <td className={cn('min-w-[14rem] break-keep px-3 py-2.5 font-medium', isLatest && 'font-bold text-foreground')}>{revision.note || (revision === row.revisions[0] ? '최초 등록' : '-')}</td>
                          <td className="whitespace-nowrap px-3 py-2.5">{revision.owner || '-'}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{revision.changeDate || '-'}</td>
                          <td className="whitespace-nowrap px-3 py-2.5">{revision.material || '-'}</td>
                          <td className="min-w-[10rem] break-keep px-3 py-2.5">{revision.platingSpec || '-'}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-xs leading-tight"><span className="block">{revision.registeredBy}</span><span className="tabular-nums text-muted-foreground">{dayTime(revision.registeredAt)}</span></td>
                          <td className="whitespace-nowrap px-2 py-2.5" onClick={(event) => event.stopPropagation()}>
                            <span className="flex">
                              <IconAction label={`Rev.${revision.rev} 수정`} icon={Pencil} onClick={() => onEdit(revision)} />
                              {row.revisions.length > 1 && <IconAction label={`Rev.${revision.rev} 삭제`} icon={Trash2} danger onClick={() => onRemove(revision)} />}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <div className="space-y-5">
                  <section>
                    <h3 className="mb-2 text-sm font-extrabold">특이사항 <span className={cn('ml-1.5 inline-block rounded-md px-2 py-0.5 align-middle font-mono text-xs font-bold text-white', old ? 'bg-slate-500' : 'bg-teal-600')}>Rev.{picked.rev}</span></h3>
                    {picked.remark
                      ? <p className="whitespace-pre-wrap rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">{picked.remark}</p>
                      : <p className="rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground">적어 둔 특이사항이 없습니다.</p>}
                  </section>
                  <section>
                    <h3 className="mb-2 text-sm font-extrabold">첨부 도면 <span className={cn('ml-1.5 inline-block rounded-md px-2 py-0.5 align-middle font-mono text-xs font-bold text-white', old ? 'bg-slate-500' : 'bg-teal-600')}>Rev.{picked.rev}</span></h3>
                    <div className="space-y-2.5 rounded-lg border px-3 py-3">
                      <div className="flex items-center gap-2"><FileBadge name={picked.fileName} className="h-4" /><span className="min-w-0 break-all text-sm font-semibold">{picked.fileName}</span></div>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => onView(picked)} className="inline-flex h-8 items-center gap-1 rounded-lg border bg-card px-2.5 text-[13px] font-semibold shadow-xs hover:bg-muted"><Eye className="h-3.5 w-3.5" />크게 보기</button>
                        <a href={`${url}?download=true`} className="inline-flex h-8 items-center gap-1 rounded-lg border bg-card px-2.5 text-[13px] font-semibold shadow-xs hover:bg-muted"><Download className="h-3.5 w-3.5" />내려받기</a>
                      </div>
                    </div>
                  </section>
                </div>
                <div className="relative flex h-[26rem] items-center justify-center overflow-hidden rounded-xl border bg-slate-100 dark:bg-black/30">
                  {kind === 'pdf' ? (
                    <PdfViewer key={picked.id} url={url} lowered={old} />
                  ) : kind === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={picked.fileName} className="max-h-full max-w-full object-contain" />
                  ) : (
                    <p className="px-6 text-center text-xs text-muted-foreground">CAD 파일(DWG · DXF)은 미리 볼 수 없습니다. 내려받아 열어 주세요.</p>
                  )}
                  {old && <OutdatedBanner rev={picked.rev} />}
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
