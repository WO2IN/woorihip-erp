'use client'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { lineName, linesOf } from '@/lib/production-lines'
import type { Floor3WorkLog } from '@/lib/floor3-work-log'
import { cn } from '@/lib/utils'
import { InventoryForm, UNITS } from './model'
import { ReturnedWorkLogPicker } from './returned-work-log-picker'
import { FilterSelect } from '@/components/shared/list-filters'

export function InventoryFormDialog({
  open,
  onOpenChange,
  form,
  setForm,
  onSubmit,
  saving,
  editFloor,
  companies,
  products,
  workLogs,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  form: InventoryForm
  setForm: (form: InventoryForm) => void
  onSubmit: (event: React.FormEvent) => void
  saving: boolean
  editFloor: number | null | undefined
  companies: string[]
  products: string[]
  workLogs: Floor3WorkLog[]
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>{form.id ? '입고 수정' : '입고 등록'}</DialogTitle>
          <DialogDescription>{form.id ? '입고 내용을 고칩니다. 바코드는 바뀌지 않습니다.' : '거래명세표 기준으로 입고 한 건을 저장합니다.'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3 py-2">
          <Field label="입고일자">
            <Input type="date" value={form.issueDate} onChange={(event) => setForm({ ...form, issueDate: event.target.value })} required />
          </Field>
          <Field label="업체명" required>
            <SearchableCombobox
              configName="companies"
              options={companies}
              recentOptions={companies.slice(0, 8)}
              value={form.company}
              onChange={(value) => setForm({ ...form, company: value })}
              placeholder="업체 검색 또는 입력..."
              className="h-10"
            />
          </Field>
          <Field label="품명 (규격)" required>
            <SearchableCombobox
              configName="products"
              options={products}
              recentOptions={products.slice(0, 8)}
              value={form.product}
              onChange={(value) => setForm({ ...form, product: value })}
              placeholder="품명 검색 또는 입력..."
              className="h-10"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="층">
              <FilterSelect
                compact
                label="층"
                className="h-10 w-full rounded-md"
                disabled={editFloor != null}
                value={form.floor}
                options={['1', '2', '3']}
                format={(item) => `${item}층`}
                onChange={(floor) => setForm({ ...form, floor, line: floor === form.floor ? form.line : '' })}
              />
            </Field>
            <Field label="라인 (선택)">
              <FilterSelect
                compact
                label="라인"
                className="h-10 w-full rounded-md"
                value={form.line}
                options={['', ...linesOf(Number(form.floor)).map((item) => String(item.no))]}
                format={(no) => (no ? lineName(Number(form.floor), Number(no)) : '선택 안 함')}
                onChange={(line) => setForm({ ...form, line })}
              />
            </Field>
          </div>
          <Field label="로트번호 (선택)">
            <Input value={form.lotStart} onChange={(event) => setForm({ ...form, lotStart: event.target.value })} placeholder="(선택)" className="h-10 px-3 text-sm" />
          </Field>
          <Field label="수량" required>
            <div className="flex gap-2">
              <Input type="number" min="0" step="any" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} required />
              <div className="w-24 shrink-0">
                <FilterSelect
                  compact
                  label="단위"
                  className="h-10 w-full rounded-md"
                  value={form.quantityUnit}
                  options={[...UNITS]}
                  onChange={(quantityUnit) => setForm({ ...form, quantityUnit })}
                />
              </div>
            </div>
          </Field>
          {form.id && (() => {
            const returnedQty = Number(form.returnedQuantity || 0)
            const total = Number(form.quantity || 0)
            const over = returnedQty > total
            return (
              <div className={cn('space-y-2 rounded-lg border px-3 py-2.5', returnedQty > 0 ? 'border-rose-300 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-950/30' : '')}>
                <div className="flex items-center justify-between gap-2">
                  <span className={cn('text-sm font-semibold', returnedQty > 0 && 'text-rose-700 dark:text-rose-300')}>반품 수량</span>
                  <div className="flex gap-1">
                    <Button type="button" size="sm" className="h-7 rounded-full border-0 bg-rose-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-600" onClick={() => setForm({ ...form, returnedQuantity: form.quantity })}>전량 반품</Button>
                    {returnedQty > 0 && <Button type="button" size="sm" variant="outline" className="h-7 rounded-full border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:border-rose-500/40 dark:bg-transparent dark:text-rose-300 dark:hover:bg-rose-500/10" onClick={() => setForm({ ...form, returnedQuantity: '' })}>반품 취소</Button>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Input type="number" min="0" step="any" value={form.returnedQuantity ?? ''} onChange={(event) => setForm({ ...form, returnedQuantity: event.target.value })} placeholder="0" className="h-10" />
                  <span className="shrink-0 text-sm font-medium text-muted-foreground">{form.quantityUnit}</span>
                </div>
                <p className={cn('text-xs', over ? 'font-semibold text-rose-600' : 'text-muted-foreground')}>
                  {over
                    ? '반품 수량이 입고 수량보다 많습니다.'
                    : returnedQty > 0
                      ? `입고 ${total.toLocaleString('ko-KR')} 중 ${returnedQty.toLocaleString('ko-KR')} 반품 → 재고에는 ${(total - returnedQty).toLocaleString('ko-KR')} ${form.quantityUnit}만 잡힙니다.`
                      : '반품한 수량을 적으면 그만큼 재고에서 빠집니다. 입고내역에는 남습니다.'}
                </p>
                {returnedQty > 0 && <ReturnedWorkLogPicker form={form} workLogs={workLogs} onChange={(ids) => setForm({ ...form, returnedWorkLogIds: ids })} />}
              </div>
            )
          })()}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>취소</Button>
            <Button type="submit" disabled={saving}>{saving ? '저장 중…' : '저장'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-semibold text-muted-foreground">{label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </span>
      {children}
    </div>
  )
}
