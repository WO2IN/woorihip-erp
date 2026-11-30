'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getAuthHeaders, getJsonAuthHeaders } from '@/lib/auth-client'
import { NC_DOC_SLOTS, type CountermeasureFile, type NcDocSlot } from '@/lib/non-conformity'
import { cn } from '@/lib/utils'

/** 부적합 건의 서류 칸 버튼 (대책서·CAR·고객 회신서·유효성 확인 기록). 파일을 올리고, 누르면 보기 창을 연다. */
export function CountermeasurePdfButton({
  kind,
  slot = 'countermeasure',
  recordId,
  file,
  editable,
  onChange,
  className,
}: {
  kind: 'customer' | 'incoming' | 'outgoing' | 'process'
  slot?: NcDocSlot
  recordId: string
  file?: CountermeasureFile | null
  editable: boolean
  onChange: (file: CountermeasureFile | null) => void
  className?: string
}) {
  const { user } = useAuth()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const saved = Boolean(file?.id)
  const label = NC_DOC_SLOTS[slot].label

  async function upload(next: File) {
    if (!user) return
    setBusy(true)
    try {
      const body = new FormData()
      body.set('kind', kind)
      body.set('slot', slot)
      body.set('id', recordId)
      body.set('file', next)
      const res = await fetch('/api/quality/countermeasure-pdf', { method: 'POST', headers: getAuthHeaders(user), body })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(typeof json.error === 'string' ? json.error : `${label}을(를) 저장하지 못했습니다.`)
        return
      }
      onChange(json.data as CountermeasureFile)
      setOpen(true)
      toast.success(`${label}을(를) 저장했습니다.`)
    } catch {
      toast.error(`${label}을(를) 저장하지 못했습니다.`)
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function remove() {
    if (!user || !file) return
    setBusy(true)
    try {
      const res = await fetch('/api/quality/countermeasure-pdf', {
        method: 'DELETE',
        headers: getJsonAuthHeaders(user),
        body: JSON.stringify({ kind, slot, id: recordId }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(typeof json.error === 'string' ? json.error : `${label}을(를) 삭제하지 못했습니다.`)
        return
      }
      onChange(null)
      setOpen(false)
      toast.success(`${label}을(를) 삭제했습니다.`)
    } catch {
      toast.error(`${label}을(를) 삭제하지 못했습니다.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        title={saved ? file?.name : 'PDF·엑셀·파워포인트 파일을 올립니다'}
        onClick={() => {
          if (saved) {
            setOpen(true)
            return
          }
          if (!editable) {
            toast.message(`등록된 ${label}이(가) 없습니다.`)
            return
          }
          inputRef.current?.click()
        }}
        className={cn(
          'rounded-md border px-2 py-1.5 font-medium disabled:opacity-60',
          saved ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-white text-slate-600 hover:bg-slate-50 dark:bg-background',
          className,
        )}
      >
        {label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.xls,.xlsx,.ppt,.pptx,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        className="hidden"
        onChange={(event) => {
          const next = event.target.files?.[0]
          if (next) void upload(next)
        }}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[96vh] max-h-[96vh] w-[min(96vw,80rem)] flex-col gap-3 sm:max-w-none">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          {file ? (
            <>
              <p className="truncate text-sm text-muted-foreground">{file.name}</p>
              {/\.pdf$/i.test(file.name) ? (
                <iframe title={file.name} src={`/api/files/${file.id}`} className="min-h-0 w-full flex-1 rounded-md border bg-muted" />
              ) : (
                // 엑셀·파워포인트는 브라우저에서 미리볼 수 없어 내려받기로 연다.
                <div className="flex flex-col items-center gap-3 rounded-md border border-dashed px-6 py-12 text-center">
                  <p className="text-sm font-semibold">{/\.pptx?$/i.test(file.name) ? '파워포인트' : '엑셀'} 파일은 미리보기가 되지 않습니다.</p>
                  <a href={`/api/files/${file.id}?download=true`} className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">다운로드</a>
                </div>
              )}
              {editable ? (
                <div className="flex justify-end gap-2">
                  <button type="button" disabled={busy} className="rounded-md border px-3 py-1.5 text-sm" onClick={() => inputRef.current?.click()}>변경</button>
                  <button type="button" disabled={busy} className="rounded-md border px-3 py-1.5 text-sm text-destructive" onClick={() => void remove()}>삭제</button>
                </div>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
