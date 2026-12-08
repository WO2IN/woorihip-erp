'use client'

import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { CHEMICAL_FORMS, type LiquidChemical } from '@/lib/liquid-analysis'
import { cn } from '@/lib/utils'

const API = '/api/liquid-analysis/chemicals'

const FORM_TONE: Record<LiquidChemical['form'], string> = {
  액상: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  분말: 'bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-200',
  기타: 'bg-muted text-muted-foreground',
}

type Form = Omit<LiquidChemical, 'id' | 'updatedAt'>
const EMPTY: Form = { name: '', maker: '', spec: '', form: '액상', pack: '', note: '' }

/** 약품 관리 탭: 보충에 쓰는 약품 목록. 분석 항목과 잇지 않고 약품 정보만 둔다. */
/** canEdit: 약품 추가·수정(편집자 이상). canManage: 삭제(관리자). */
export function LiquidChemicalTab({ canEdit, canManage }: { canEdit: boolean; canManage: boolean }) {
  const [chemicals, setChemicals] = useState<LiquidChemical[] | null>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<LiquidChemical | 'new' | null>(null)

  const load = useCallback(() => {
    apiRequest<{ chemicals: LiquidChemical[] }>(API, { cache: 'no-store' }, '약품을 불러오지 못했습니다.')
      .then((data) => setChemicals(data.chemicals))
      .catch((error: Error) => toast.error(error.message))
  }, [])
  useEffect(load, [load])

  if (!chemicals) return <p className="py-16 text-center text-sm text-muted-foreground">불러오는 중...</p>

  const needle = query.trim().toLowerCase()
  const shown = chemicals.filter((chemical) =>
    !needle || [chemical.name, chemical.spec, chemical.note].some((value) => value.toLowerCase().includes(needle)),
  )

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-5 py-3 shadow-sm">
        <p className="text-sm text-muted-foreground">
          약품 <b className="text-lg font-extrabold text-foreground tabular-nums">{chemicals.length}</b>개
        </p>
        <div className="relative ml-auto w-full max-w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="약품명 검색" className="h-9 pl-8" />
        </div>
        {canEdit && (
          <Button type="button" onClick={() => setEditing('new')}>
            <Plus className="mr-1.5 h-4 w-4" />
            약품 추가
          </Button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
          {chemicals.length ? '검색한 약품이 없습니다.' : '등록된 약품이 없습니다. 약품 추가로 등록해 주세요.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground">
              <tr>
                <th className="w-12 px-4 py-2.5 text-center">No</th>
                <th className="px-3 py-2.5 text-left">약품명</th>
                <th className="w-20 px-3 py-2.5 text-center">형태</th>
                <th className="w-32 px-3 py-2.5 text-right">농도·순도</th>
                <th className="w-40 px-3 py-2.5 text-right">포장 단위</th>
                <th className="px-3 py-2.5 text-left">비고</th>
                <th className="w-12 px-2 py-2.5"><span className="sr-only">수정</span></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((chemical, index) => (
                <tr
                  key={chemical.id}
                  onClick={canEdit ? () => setEditing(chemical) : undefined}
                  className={cn('group transition-colors hover:bg-muted/40', canEdit && 'cursor-pointer')}
                >
                  <td className="px-4 py-3 text-center text-xs tabular-nums text-muted-foreground">{index + 1}</td>
                  <td className="px-3 py-3 font-bold">{chemical.name}</td>
                  <td className="px-3 py-3 text-center">
                    <span className={cn('inline-block rounded-md px-2 py-0.5 text-xs font-semibold', FORM_TONE[chemical.form])}>{chemical.form}</span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <SpecText text={chemical.spec} />
                  </td>
                  <td className="px-3 py-3 text-right">
                    <PackText text={chemical.pack} />
                  </td>
                  <td className="max-w-64 truncate px-3 py-3 text-xs text-muted-foreground" title={chemical.note || undefined}>
                    {chemical.note}
                  </td>
                  <td className="px-2 py-3 text-center">
                    {canEdit && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground opacity-60 group-hover:opacity-100"
                        aria-label={`${chemical.name} 수정`}
                        onClick={(event) => {
                          event.stopPropagation()
                          setEditing(chemical)
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ChemicalDialog
          chemical={editing === 'new' ? undefined : editing}
          canDelete={canManage}
          onClose={() => setEditing(null)}
          onChanged={load}
        />
      )}
    </section>
  )
}

const SPEC_UNITS = ['%', '% 이상', 'g/L', 'mL/L', 'ppm']
const PACK_UNITS = ['kg', 'g', 'L', 'mL']
const PACK_CONTAINERS = ['포', '말', '통', '드럼', '병', '캔']

/** '98%' → { amount: '98', unit: '%' }. 목록에 없는 단위로 적힌 예전 값은 값 칸에 그대로 두고 단위는 비운다. */
function splitSpec(text: string) {
  const match = text.trim().match(/^(.*?)\s*(% 이상|%|g\/L|mL\/L|ppm)$/)
  return match ? { amount: match[1], unit: match[2] } : { amount: text.trim(), unit: text.trim() ? '' : '%' }
}
function joinSpec({ amount, unit }: { amount: string; unit: string }) {
  const value = amount.trim()
  if (!value || !unit) return value
  return unit.startsWith('%') ? `${value}${unit}` : `${value} ${unit}`
}

/** '25 kg/포' → { amount: '25', unit: 'kg', container: '포' } */
function splitPack(text: string) {
  const match = text.trim().match(/^(.*?)\s*(kg|g|L|mL)\s*\/\s*(포|말|통|드럼|병|캔)$/)
  return match ? { amount: match[1], unit: match[2], container: match[3] } : { amount: text.trim(), unit: text.trim() ? '' : 'kg', container: text.trim() ? '' : '포' }
}
function joinPack({ amount, unit, container }: { amount: string; unit: string; container: string }) {
  const value = amount.trim()
  if (!value) return ''
  return `${value}${unit ? ` ${unit}` : ''}${container ? `/${container}` : ''}`
}

const EMPTY_CELL = <span className="text-muted-foreground/50">-</span>

/** 목록의 농도·순도: 값은 굵게, 단위는 작고 흐리게. 단위로 나뉘지 않는 예전 값은 그대로. */
function SpecText({ text }: { text: string }) {
  if (!text) return EMPTY_CELL
  const { amount, unit } = splitSpec(text)
  if (!unit) return <span className="tabular-nums">{text}</span>
  return (
    <span className="whitespace-nowrap tabular-nums">
      <b className="text-[15px]">{amount}</b>
      <span className="ml-0.5 text-xs text-muted-foreground">{unit}</span>
    </span>
  )
}

/** 목록의 포장 단위: '25 kg' 뒤에 용기(포·말…)를 작은 칩으로. */
function PackText({ text }: { text: string }) {
  if (!text) return EMPTY_CELL
  const { amount, unit, container } = splitPack(text)
  if (!unit) return <span className="tabular-nums">{text}</span>
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
      <span>
        <b className="text-[15px]">{amount}</b>
        <span className="ml-0.5 text-xs text-muted-foreground">{unit}</span>
      </span>
      {container && <span className="rounded border px-1.5 text-[11px] font-semibold text-muted-foreground">{container}</span>}
    </span>
  )
}

/** 단위 고르기. 'none' 은 단위 없음. */
function UnitSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <Select value={value || 'none'} onValueChange={(next) => onChange(!next || next === 'none' ? '' : String(next))}>
      <SelectTrigger aria-label={label} className="h-9 w-24 shrink-0 bg-background px-3">
        <span className={cn('truncate font-semibold', !value && 'font-normal text-muted-foreground')}>{value || '없음'}</span>
      </SelectTrigger>
      <SelectContent className="min-w-28">
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option} value={option} className="py-2 font-semibold">
              {option}
            </SelectItem>
          ))}
          <SelectItem value="none" className="py-2 text-muted-foreground">
            없음
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** 약품 추가·수정 */
function ChemicalDialog({ chemical, canDelete, onClose, onChanged }: {
  chemical?: LiquidChemical
  /** 삭제는 관리자만 */
  canDelete: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const [form, setForm] = useState<Form>(() => (chemical ? { ...chemical } : EMPTY))
  const [busy, setBusy] = useState(false)
  // 농도·순도와 포장은 값과 단위를 나눠 받고, 저장할 때 '98%', '25 kg/포' 처럼 한 글자로 합친다.
  const [spec, setSpec] = useState(() => splitSpec(form.spec))
  const [pack, setPack] = useState(() => splitPack(form.pack))
  const saved = () => ({ ...form, spec: joinSpec(spec), pack: joinPack(pack) })
  const set = (key: keyof Form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value })

  const run = async (method: 'POST' | 'PATCH' | 'DELETE', body: object, done: string) => {
    setBusy(true)
    try {
      await apiRequest(API, { method, headers: JSON_HEADERS, body: JSON.stringify(body) }, '처리하지 못했습니다.')
      toast.success(done)
      onChanged()
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '처리하지 못했습니다.')
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">{chemical ? '약품 수정' : '약품 추가'}</DialogTitle>
          <DialogDescription>보충에 쓰는 약품의 정보를 넣습니다.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-xs font-semibold">약품명 *</span>
            <Input value={form.name} onChange={set('name')} placeholder="예: 황산니켈 6수화물" className="font-semibold" />
          </label>
          <div className="space-y-1">
            <span className="text-xs font-semibold">형태</span>
            <div className="flex gap-1.5">
              {CHEMICAL_FORMS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={form.form === value}
                  onClick={() => setForm({ ...form, form: value })}
                  className={cn('rounded-full border px-3 py-1 text-sm', form.form === value ? 'border-foreground bg-foreground font-semibold text-background' : 'text-muted-foreground')}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold">농도·순도</span>
            <div className="flex gap-1.5">
              <Input aria-label="농도·순도 값" inputMode="decimal" value={spec.amount} onChange={(event) => setSpec({ ...spec, amount: event.target.value })} placeholder="예: 98" className="min-w-0 flex-1" />
              <UnitSelect label="농도·순도 단위" value={spec.unit} options={SPEC_UNITS} onChange={(unit) => setSpec({ ...spec, unit })} />
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold">포장 단위</span>
            <div className="flex gap-1.5">
              <Input aria-label="포장 양" inputMode="decimal" value={pack.amount} onChange={(event) => setPack({ ...pack, amount: event.target.value })} placeholder="예: 25" className="min-w-0 flex-1" />
              <UnitSelect label="포장 양 단위" value={pack.unit} options={PACK_UNITS} onChange={(unit) => setPack({ ...pack, unit })} />
              <UnitSelect label="포장 용기" value={pack.container} options={PACK_CONTAINERS} onChange={(container) => setPack({ ...pack, container })} />
            </div>
          </div>
          <label className="space-y-1">
            <span className="text-xs font-semibold">비고</span>
            <Input value={form.note} onChange={set('note')} placeholder="보관·취급 주의 등" />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 border-t pt-3">
          {chemical && canDelete ? (
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              disabled={busy}
              onClick={async () => {
                const ok = await confirmModal({ title: `'${chemical.name}' 약품을 삭제할까요?`, confirmLabel: '삭제', destructive: true })
                if (ok) void run('DELETE', { id: chemical.id }, '약품을 삭제했습니다.')
              }}
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              삭제
            </Button>
          ) : (
            <span />
          )}
          <Button
            type="button"
            className="h-10 min-w-28"
            disabled={busy}
            onClick={() => {
              void (chemical ? run('PATCH', { id: chemical.id, ...saved() }, '약품을 저장했습니다.') : run('POST', saved(), '약품을 추가했습니다.'))
            }}
          >
            {busy ? '처리 중...' : chemical ? '저장' : '추가'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
