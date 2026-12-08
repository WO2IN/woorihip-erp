'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { lineTitle, type LiquidFloor, type LiquidItem } from '@/lib/liquid-analysis'
import type { ProductionLine } from '@/lib/production-lines'
import { cn } from '@/lib/utils'

const API = '/api/liquid-analysis/lines'

/**
 * 액분석 라인 관리: 라인(예: 알루미늄 랙) 추가 · 이름 변경 · 순서 · 삭제.
 * 새 라인은 빈 라인으로, 또는 기존 라인의 분석 항목을 복사해서 시작한다.
 */
export function LiquidLineManager({
  floor,
  lines,
  items,
  onClose,
  onChanged,
}: {
  floor: LiquidFloor
  lines: ProductionLine[]
  items: LiquidItem[]
  onClose: () => void
  onChanged: () => void
}) {
  const [label, setLabel] = useState('')
  const [copyFrom, setCopyFrom] = useState(0)
  const [renaming, setRenaming] = useState<{ no: number; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const countOf = (no: number) => items.filter((item) => item.lineNo === no).length

  const send = async (body: object, done?: string) => {
    setBusy(true)
    try {
      await apiRequest(API, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ floor, ...body }) }, '라인을 저장하지 못했습니다.')
      if (done) toast.success(done)
      onChanged()
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '라인을 저장하지 못했습니다.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const add = async () => {
    const name = label.trim()
    if (!name) return toast.error('라인 이름을 입력해 주세요.')
    const source = lines.find((line) => line.no === copyFrom)
    const ok = await send(
      { action: 'add', label: name, copyFrom },
      source ? `'${name}' 라인을 추가하고 ${lineTitle(floor, source)} 항목 ${countOf(source.no)}개를 복사했습니다.` : `'${name}' 라인을 추가했습니다.`,
    )
    if (ok) {
      setLabel('')
      setCopyFrom(0)
    }
  }

  const remove = async (line: ProductionLine) => {
    const count = countOf(line.no)
    const ok = await confirmModal({
      title: `'${lineTitle(floor, line)}' 라인을 삭제할까요?`,
      description: count
        ? `분석 항목 ${count}개도 함께 지워집니다. 지난 측정 기록은 저장돼 있지만 화면에는 보이지 않게 됩니다.`
        : '이 라인에는 분석 항목이 없습니다.',
      confirmLabel: '라인 삭제',
      destructive: true,
    })
    if (ok) await send({ action: 'delete', no: line.no }, `'${lineTitle(floor, line)}' 라인을 삭제했습니다.`)
  }

  const pill = (active: boolean) =>
    cn(
      'h-9 rounded-lg border px-3 text-sm font-semibold transition-colors',
      active
        ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
        : 'bg-(--color-card) text-muted-foreground hover:border-slate-400 hover:text-foreground', // bg-card 를 쓰면 전역 카드 규칙(globals.css)에 걸려 모서리·그림자가 바뀐다
    )

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">라인 관리</DialogTitle>
          <DialogDescription>{floor}층 액분석 라인 · 액분석 기록시트에만 적용됩니다.</DialogDescription>
        </DialogHeader>

        <section className="space-y-3 rounded-xl border-2 border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900 dark:bg-blue-950/20">
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <Plus className="h-4 w-4" />
            새 라인 추가
          </p>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            라인 이름
            <Input
              value={label}
              maxLength={20}
              onChange={(event) => setLabel(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && !event.nativeEvent.isComposing && void add()}
              placeholder={floor === 3 ? '예: 동 랙, 알루미늄 랙 2' : '예: 15·16'}
              className="h-10 bg-card text-base font-semibold text-foreground"
            />
          </label>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">분석 항목은</p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-pressed={copyFrom === 0} className={pill(copyFrom === 0)} onClick={() => setCopyFrom(0)}>
                빈 라인으로 시작
              </button>
              {lines
                .filter((line) => countOf(line.no) > 0)
                .map((line) => (
                  <button key={line.no} type="button" aria-pressed={copyFrom === line.no} className={pill(copyFrom === line.no)} onClick={() => setCopyFrom(line.no)}>
                    {lineTitle(floor, line)} 복사 <span className="font-normal opacity-70">({countOf(line.no)})</span>
                  </button>
                ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {copyFrom ? '복사한 뒤 기록시트에서 공정·약품을 고치면 됩니다.' : '추가한 뒤 기록시트에서 [공정 추가]로 약품을 넣습니다.'}
            </p>
          </div>
          <Button type="button" className="w-full" disabled={busy || !label.trim()} onClick={() => void add()}>
            라인 추가
          </Button>
        </section>

        <section>
          <p className="mb-2 text-sm font-bold">지금 라인 {lines.length}개</p>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {lines.map((line, index) => (
              <li key={line.no} className="flex items-center gap-2 px-3 py-2">
                {renaming?.no === line.no ? (
                  <form
                    className="flex flex-1 items-center gap-1.5"
                    onSubmit={async (event) => {
                      event.preventDefault()
                      if (await send({ action: 'rename', no: line.no, label: renaming.label }, '라인 이름을 바꿨습니다.')) setRenaming(null)
                    }}
                  >
                    <Input autoFocus value={renaming.label} maxLength={20} onChange={(event) => setRenaming({ no: line.no, label: event.target.value })} className="h-9 font-semibold" />
                    <Button type="submit" size="icon" className="h-9 w-9 shrink-0" disabled={busy} aria-label="이름 저장">
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => setRenaming(null)} aria-label="취소">
                      <X className="h-4 w-4" />
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1 font-bold">
                      {lineTitle(floor, line)}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">항목 {countOf(line.no)}개</span>
                    </span>
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={busy || index === 0} aria-label="위로" onClick={() => void send({ action: 'move', no: line.no, dir: -1 })}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={busy || index === lines.length - 1} aria-label="아래로" onClick={() => void send({ action: 'move', no: line.no, dir: 1 })}>
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="h-8" disabled={busy} onClick={() => setRenaming({ no: line.no, label: line.label })}>
                      <Pencil className="mr-1 h-3.5 w-3.5" />
                      이름
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="h-8 text-muted-foreground hover:text-destructive" disabled={busy} onClick={() => void remove(line)}>
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      삭제
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      </DialogContent>
    </Dialog>
  )
}
