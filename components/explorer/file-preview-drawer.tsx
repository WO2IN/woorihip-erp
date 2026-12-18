'use client'

import { useEffect, useState } from 'react'
import { Download, Edit, Trash2, FileText, Maximize2 } from 'lucide-react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { DocumentMetadata } from '@/lib/types'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { toast } from 'sonner'
import { notifyDataChanged } from '@/lib/data-events'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAuth } from '@/components/auth/auth-context'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { EditDocumentDialog } from '@/components/explorer/edit-document-dialog'
import { PdfViewerModal } from '@/components/explorer/pdf-viewer-modal'
import { documentDownloadName, documentFileKind, documentTypeLabel } from '@/lib/file-types'

interface FilePreviewDrawerProps {
  document: DocumentMetadata | null
  open: boolean
  onClose: () => void
  onDelete: (id: string) => void
  onUpdate: (doc: DocumentMetadata) => void
}

function normalizeDate(value?: string | null) {
  if (!value) return null

  const raw = value.trim().replace(/\./g, '-')
  const match = raw.match(/^(\d{4})-?(\d{2})-?(\d{2})/)
  if (!match) return null

  const [, year, month, day] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))

  if (
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return null
  }

  return date
}

function formatTimestamp(value?: string | null) {
  if (!value) return '-'

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '-'
    : format(date, 'yyyy-MM-dd HH:mm', { locale: ko })
}

function Field({ label, value, wide }: { label: string; value?: string | number | null; wide?: boolean }) {
  if (!value && value !== 0) return null

  return (
    <div className={cn('flex min-w-0 border-b border-border', wide && 'col-span-2')}>
      <dt className="flex w-24 shrink-0 items-center bg-muted px-3 py-2.5 text-[13px] font-semibold text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 flex-1 items-center break-all px-3 py-2.5 text-[15px] font-bold text-foreground">{value}</dd>
    </div>
  )
}

const getDownloadName = documentDownloadName

const clampWidth = (value: number) => Math.round(Math.min(Math.max(value, 420), window.innerWidth * 0.95))

export function FilePreviewDrawer({ document, open, onClose, onDelete, onUpdate }: FilePreviewDrawerProps) {
  const { user } = useAuth()
  const canEditDoc = user && ['editor', 'admin'].includes(user.role)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [fullViewOpen, setFullViewOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [width, setWidth] = useState<number | null>(null)
  const [resizing, setResizing] = useState(false)

  // 끌어서 바꾼 너비는 창을 닫으면 버리고, 다시 열 때는 기본 너비로 보여 준다
  useEffect(() => {
    if (open) setWidth(null)
  }, [open])

  const endResize = () => setResizing(false)

  const handleDelete = async () => {
    if (!document) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/documents/${document.id}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error()
      toast.success('문서가 삭제되었습니다.')
      onDelete(document.id)
      notifyDataChanged('documents')
      onClose()
    } catch {
      toast.error('삭제에 실패했습니다.')
    } finally {
      setDeleting(false)
      setDeleteOpen(false)
    }
  }

  if (!document) return null

  const kind = documentFileKind(document)
  const fileUrl = `/api/file?path=${encodeURIComponent(document.storagePath)}`
  const downloadName = getDownloadName(document)
  const downloadUrl = `${fileUrl}&download=true&downloadName=${encodeURIComponent(downloadName)}`
  const issued = normalizeDate(document.issueDate)
  const floor = document.floor ?? document.shipmentFloor
  const summary = [
    { label: 'LOT', value: [document.lotStart, document.lotEnd].filter(Boolean).join(' ~ ') || '-' },
    { label: '수량', value: document.quantity ? `${document.quantity.toLocaleString()} ${document.quantityUnit || 'Kg'}` : '-' },
    { label: '발행일', value: issued ? format(issued, 'yyyy.MM.dd (EEE)', { locale: ko }) : '-' },
  ]
  const history = [
    { label: '등록', by: document.createdBy, at: document.createdAt },
    { label: '수정', by: document.updatedBy, at: document.updatedBy ? document.updatedAt : null },
  ].filter(item => item.by || item.at)

  return (
    <>
      <Sheet open={open} onOpenChange={v => !v && onClose()}>
        <SheetContent
          side="right"
          className={cn('w-full sm:max-w-3xl p-0 flex flex-col gap-0', resizing && 'select-none transition-none [&_iframe]:pointer-events-none')}
          style={width ? { width, maxWidth: '95vw' } : undefined}
        >
          {/* 왼쪽 가장자리를 끌면 창 너비가 바뀐다 */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="창 너비 조절"
            title="끌어서 너비 조절"
            className="group absolute inset-y-0 left-0 z-20 hidden w-3 cursor-ew-resize touch-none items-center justify-center sm:flex"
            onPointerDown={e => {
              e.currentTarget.setPointerCapture(e.pointerId)
              setResizing(true)
            }}
            onPointerMove={e => { if (resizing) setWidth(clampWidth(window.innerWidth - e.clientX)) }}
            onPointerUp={endResize}
            onPointerCancel={endResize}
          >
            <span className={cn('h-12 w-1 rounded-full transition-colors group-hover:bg-primary', resizing ? 'bg-primary' : 'bg-border')} />
          </div>
          <SheetHeader className="flex-shrink-0 gap-1 border-b border-border py-4 pl-6 pr-14">
            <div className="flex min-w-0 items-center gap-2.5">
              <SheetTitle className="truncate text-2xl font-extrabold tracking-tight">{document.company}</SheetTitle>
              <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">{documentTypeLabel(document.documentType)}</span>
            </div>
            {document.product && document.product !== '-' && <p className="truncate text-lg font-bold text-foreground">{document.product}</p>}
            <p className="truncate text-xs text-muted-foreground" title={document.originalName || document.filename}>{document.originalName || document.filename}</p>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-auto bg-muted/30 p-4">
            {/* 핵심 정보 */}
            <dl className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-card shadow-xs">
              {summary.map(item => (
                <div key={item.label} className="min-w-0 px-4 py-3">
                  <dt className="text-xs text-muted-foreground">{item.label}</dt>
                  <dd className="mt-1 break-all text-base font-bold tabular-nums text-foreground">{item.value}</dd>
                </div>
              ))}
            </dl>

            {/* 미리보기 */}
            <div className="relative h-[min(52vh,520px)] w-full overflow-hidden rounded-xl border border-border bg-card shadow-xs">
              {kind?.preview === 'image' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fileUrl} alt={document.originalName} className="h-full w-full object-contain" />
              ) : kind?.preview !== 'pdf' ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
                  <FileText className="h-12 w-12 opacity-40" />
                  <p className="text-sm font-semibold text-foreground">{kind?.label ?? '파일'} 파일은 미리보기를 지원하지 않습니다.</p>
                  <p className="text-xs">아래 다운로드 버튼으로 내려받아 확인하세요.</p>
                </div>
              ) : (
                // 도구막대는 숨긴다. 확대·인쇄는 '크게 보기'에서 한다.
                <iframe src={`${fileUrl}#toolbar=0&navpanes=0&view=FitH`} className="h-full w-full" title={document.filename} />
              )}
              {kind?.preview === 'pdf' && (
                <Button type="button" variant="secondary" size="sm" className="absolute bottom-3 right-6 z-10 gap-1.5 shadow-md" onClick={() => setFullViewOpen(true)}>
                  <Maximize2 className="h-4 w-4" />
                  크게 보기
                </Button>
              )}
            </div>

            {/* 문서 정보 */}
            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
              <h3 className="border-b border-border px-4 py-2.5 text-[15px] font-bold">문서 정보</h3>
              <dl className="-mb-px grid grid-cols-1 sm:grid-cols-2 [&>*]:max-sm:col-span-1">
                <Field label="업체명" value={document.company} wide />
                <Field label="품목" value={document.product} wide />
                <Field label="재질" value={document.material} />
                <Field label="도금 종류" value={document.shipmentCategory} />
                <Field label="도금사양" value={document.specification} wide />
                <Field label="층수" value={floor ? `${floor}층` : null} />
                <Field label="파일" value={[kind && `.${kind.ext}`, formatBytes(document.fileSize)].filter(Boolean).join(' · ')} />
                <Field label="비고" value={document.note} wide />
              </dl>
            </section>

            {history.length > 0 && (
              <div className="space-y-2 rounded-xl border border-border bg-card px-4 py-3 shadow-xs">
                {history.map(item => (
                  <p key={item.label} className="flex items-center gap-3 text-sm">
                    <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{item.label}</span>
                    <span className="font-semibold text-foreground">{item.by ?? '-'}</span>
                    {item.at && <span className="ml-auto tabular-nums text-muted-foreground">{formatTimestamp(item.at)}</span>}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="px-6 py-4 border-t border-border flex-shrink-0 flex gap-2">
            <Button
              variant="default"
              className="h-10 flex-1 gap-2 text-sm"
              onClick={() => {
                window.location.href = downloadUrl
              }}
            >
              <Download className="size-4" />
              다운로드
            </Button>
            {canEditDoc && (
              <>
                <Button variant="outline" size="icon" className="size-10" onClick={() => setEditOpen(true)} title="수정">
                  <Edit className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-10 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => setDeleteOpen(true)}
                  title="삭제"
                >
                  <Trash2 className="size-4" />
                </Button>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* PDF full view modal */}
      <PdfViewerModal
        open={fullViewOpen}
        onClose={() => setFullViewOpen(false)}
        fileUrl={fileUrl}
        filename={document.filename}
        downloadName={downloadName}
        subtitle={`${document.company} · ${documentTypeLabel(document.documentType)}`}
      />

      {/* Delete confirmation */}
      <ConfirmDeleteDialog open={deleteOpen} onOpenChange={setDeleteOpen} title="문서 삭제" onConfirm={handleDelete} pending={deleting}>
        <strong>{document.filename}</strong> 을(를) 삭제하시겠습니까?
        <br />이 작업은 되돌릴 수 없습니다.
      </ConfirmDeleteDialog>

      {/* Edit dialog */}
      {editOpen && (
        <EditDocumentDialog
          document={document}
          open={editOpen}
          onClose={() => setEditOpen(false)}
          onUpdate={doc => {
            onUpdate(doc)
            setEditOpen(false)
          }}
        />
      )}
    </>
  )
}
