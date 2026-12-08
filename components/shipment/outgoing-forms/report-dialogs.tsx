'use client'

import { useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { ChevronDown, Info, Plus, Save, Table2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { cn } from '@/lib/utils'
import { type DimRow, type Form2Item, type Form2Row, type Mark } from '@/components/shipment/outgoing-forms/sheet-parts'
import { dimJudge } from './report-model'

export function CatalogField({
  label,
  configName,
  options,
  value,
  onChange,
  disabled,
  onCreate,
  createDescription,
}: {
  label: string
  configName: string
  options: string[]
  value: string
  onChange: (value: string) => void
  disabled: boolean
  /** 주면 목록에 없는 값을 추가할 수 있다 */
  onCreate?: (value: string) => Promise<string>
  createDescription?: string
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      <SearchableCombobox
        configName={configName}
        options={options}
        listAll
        value={value}
        onChange={onChange}
        placeholder="선택"
        creatable={!!onCreate}
        onCreate={onCreate}
        createDescription={createDescription}
        disabled={disabled}
        appearance="form"
        className="h-10"
      />
    </label>
  )
}

export const DIM_SPEC_FIELDS = [
  ['spec', '규격'],
  ['lower', '하한'],
  ['upper', '상한'],
] as const
export const DIM_LOT_FIELDS = [
  ['lotNo', 'LOT No.'],
  ['qty', '수량'],
] as const

export const DIM_HEAD_CLASS = '!rounded-lg !border-0 !bg-slate-200 !px-1 !py-2 !text-[13px] !font-semibold !normal-case !tracking-normal !text-slate-900'
export const DIM_NAMES = ['전폭', '간격', '도금폭']
export const DIM_CYCLES = ['Reel/Lot']
export const DIM_FIELD_CLASS = 'h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-center text-sm font-medium text-slate-950 outline-none transition placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

export function withCurrent(options: string[], value: string) {
  if (!value || options.includes(value)) return options
  return [value, ...options]
}

export function focusDimCell(row: number, col: number) {
  const next = document.querySelector<HTMLElement>(`[data-dim-cell="${row}-${col}"]`)
  next?.focus()
  if (next instanceof HTMLInputElement) next.select()
}

export function SoftSelect({
  value,
  options,
  placeholder,
  cell,
  onChange,
}: {
  value: string
  options: string[]
  placeholder: string
  cell: string
  onChange: (value: string) => void
}) {
  return (
    <div className="relative">
      <select
        data-dim-cell={cell}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(DIM_FIELD_CLASS, 'appearance-none bg-white pr-6 text-slate-950', !value && 'font-normal text-slate-600')}
      >
        <option value="" className="bg-white text-slate-700">{placeholder}</option>
        {withCurrent(options, value).map((option) => (
          <option key={option} value={option} className="bg-white font-medium text-slate-950">{option}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-slate-600" />
    </div>
  )
}

export const FIXED_FORM2_ITEMS = ['전폭', '두께']
export const CIRCLED_NO = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧']

/** 양식 2 치수 항목 편집: 기본은 전폭·두께, 간격·도금폭·직접 입력 항목을 더하고 뺄 수 있다. */
export function Form2ItemsEditor({
  items,
  disabled,
  onChange,
  platingSpec,
}: {
  items: Form2Item[]
  disabled: boolean
  /** removed: 지운 항목 자리 (그 열의 측정값도 함께 지운다) */
  onChange: (items: Form2Item[], removed?: number) => void
  /** 도금 정보의 n번째 간격·도금폭 값 */
  platingSpec: (kind: 'gap' | 'plateWidth', index: number) => string
}) {
  const edit = (index: number, partial: Partial<Form2Item>) => onChange(items.map((item, i) => (i === index ? { ...item, ...partial } : item)))
  // 간격·도금폭이 두 개 이상이면 간격 ①, 간격 ② 처럼 번호를 붙이고, 하나만 남으면 번호를 뗀다.
  const renumber = (list: Form2Item[]) => {
    let next = list
    for (const base of ['간격', '도금폭']) {
      const same = (name: string) => new RegExp(`^${base}(?: [①-⑧])?$`).test(name)
      const count = next.filter((item) => same(item.name)).length
      let no = 0
      next = next.map((item) => (same(item.name) ? { ...item, name: count > 1 ? `${base} ${CIRCLED_NO[(no += 1) - 1]}` : base } : item))
    }
    return next
  }
  const add = (name: string, kind?: 'gap' | 'plateWidth') => {
    const nth = items.filter((item) => new RegExp(`^${name}(?: [①-⑧])?$`).test(item.name)).length
    onChange(renumber([...items, { name, spec: kind ? platingSpec(kind, nth) : '' }]))
  }
  return (
    <div className="flex flex-col gap-1.5 text-sm font-medium">
      치수 항목
      {items.map((item, index) => {
        // 전폭·두께는 기본 항목이라 이름을 바꾸거나 지울 수 없다 (규격만 고친다).
        const fixed = FIXED_FORM2_ITEMS.includes(item.name)
        return (
        <div key={index} className="flex items-center gap-1">
          <Input value={item.name} disabled={disabled || fixed} onChange={(event) => edit(index, { name: event.target.value })} placeholder="항목" className="h-9 w-[4.5rem] px-2" />
          <Input value={item.spec} disabled={disabled} onChange={(event) => edit(index, { spec: event.target.value })} placeholder="규격" className="h-9 min-w-0 flex-1 px-2" />
          <Input value={item.tol ?? ''} disabled={disabled} onChange={(event) => edit(index, { tol: event.target.value })} placeholder="범위" className="h-9 w-16 px-2" />
          <button
            type="button"
            disabled={disabled || fixed}
            onClick={() => onChange(renumber(items.filter((_, i) => i !== index)), index)}
            aria-label={`${item.name || '항목'} 삭제`}
            className={cn('shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:pointer-events-none disabled:opacity-30', fixed && 'invisible')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        )
      })}
      <div className="flex gap-1">
        {([['간격', 'gap'], ['도금폭', 'plateWidth'], ['직접 입력', undefined]] as const).map(([label, kind]) => (
          <Button key={label} type="button" variant="outline" size="sm" className="h-8 flex-1 px-1 text-xs" disabled={disabled || items.length >= 8} onClick={() => add(kind ? label : '', kind)}>
            <Plus className="h-3.5 w-3.5" />{label}
          </Button>
        ))}
      </div>
    </div>
  )
}

/** 판정 자동: 측정값이 하나라도 있으면 OK (NG로 고른 것은 그대로), 모두 비면 비운다. */
export function groupJudge(values: string[], current: Mark): Mark {
  return dimJudge(values.join(''), current)
}

/** 양식 2 치수 표 입력 창: NO · (LOT No.) · 우리하이피 항목들 · 수량 · 판정. 고객 칸은 고객이 적으므로 여기서 받지 않는다. */
export function Form2DataDialog({
  items,
  rows,
  showLot,
  onClose,
  onSave,
}: {
  items: Form2Item[]
  rows: Form2Row[]
  showLot: boolean
  onClose: () => void
  onSave: (rows: Form2Row[]) => void
}) {
  const [draft, setDraft] = useState(rows)

  function update(index: number, change: (row: Form2Row) => Form2Row) {
    setDraft((current) => current.map((row, rowIndex) => (rowIndex === index ? change(row) : row)))
  }

  // 측정값이 하나라도 들어가면 판정을 OK로 채운다 (NG로 고른 것은 그대로).
  function setValue(index: number, item: number, value: string) {
    update(index, (row) => {
      const our = Array.from({ length: items.length }, (_, i) => row.our[i] ?? '')
      our[item] = value
      return { ...row, our, ourJudge: groupJudge(our, row.ourJudge) }
    })
  }

  // 칸 번호: 0 LOT, 1.. 우리 항목, 수량, 판정
  const ourCol = (item: number) => 1 + item
  const qtyCol = 1 + items.length
  const judgeCol = qtyCol + 1

  function textInput(index: number, col: number, value: string, onChange: (value: string) => void) {
    return (
      <input
        data-dim-cell={`${index}-${col}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
          event.preventDefault()
          focusDimCell(event.shiftKey ? index - 1 : index + 1, col)
        }}
        className={DIM_FIELD_CLASS}
      />
    )
  }

  const itemHead = (item: Form2Item) => (
    <span className="block leading-tight">
      {item.name}
      {(item.spec.trim() || item.tol?.trim()) && (
        <span className="mt-0.5 block text-[11px] font-medium text-slate-600">
          {[item.spec.trim(), item.tol?.trim() && `(${item.tol.trim()})`].filter(Boolean).join(' ')}
        </span>
      )}
    </span>
  )

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent overlayClassName="z-[80]" className="z-[80] flex max-h-[90dvh] w-[min(96vw,84rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none">
        <DialogHeader className="flex-row items-center gap-2.5 border-b border-slate-100 px-5 py-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Table2 className="size-4" />
          </span>
          <DialogTitle className="text-base font-bold text-slate-900">치수검사</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
          <table className="w-full border-separate border-spacing-x-1.5 border-spacing-y-1.5 text-center" style={{ minWidth: `${(showLot ? 220 : 100) + items.length * 92 + 180}px` }}>
            <thead className="sticky top-0 z-10 bg-white">
              <tr>
                <th rowSpan={2} className={cn('w-10', DIM_HEAD_CLASS)}>NO</th>
                {showLot && <th rowSpan={2} className={cn('w-[8.5rem]', DIM_HEAD_CLASS)}>LOT No.</th>}
                <th colSpan={items.length} className={DIM_HEAD_CLASS}>우리하이피</th>
                <th rowSpan={2} className={cn('w-20', DIM_HEAD_CLASS)}>수량</th>
                <th rowSpan={2} className={cn('w-[4.5rem]', DIM_HEAD_CLASS)}>판정</th>
              </tr>
              <tr>
                {items.map((item, index) => (
                  <th key={index} className={cn('min-w-[5rem]', DIM_HEAD_CLASS)}>{itemHead(item)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {draft.map((row, index) => (
                <tr key={index}>
                  <td className="text-sm font-semibold text-slate-600">{index + 1}</td>
                  {showLot && <td>{textInput(index, 0, row.lotNo, (lotNo) => update(index, (current) => ({ ...current, lotNo })))}</td>}
                  {items.map((_, item) => (
                    <td key={item}>{textInput(index, ourCol(item), row.our[item] ?? '', (value) => setValue(index, item, value))}</td>
                  ))}
                  <td>{textInput(index, qtyCol, row.qty, (qty) => update(index, (current) => ({ ...current, qty })))}</td>
                  <td>
                    <SoftSelect
                      cell={`${index}-${judgeCol}`}
                      value={row.ourJudge}
                      options={['OK', 'NG']}
                      placeholder="-"
                      onChange={(value) => update(index, (current) => ({ ...current, ourJudge: value as Mark }))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3">
          <p className="flex items-center gap-1.5 text-xs text-slate-400">
            <Info className="size-3.5 shrink-0" />
            LOT마다 우리하이피 측정값을 입력합니다. 측정값을 하나라도 넣으면 판정이 OK로 채워집니다. Enter는 다음 행, Shift+Enter는 이전 행입니다.
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-9 rounded-lg px-4" onClick={onClose}>취소</Button>
            <Button type="button" className="h-9 rounded-lg bg-blue-600 px-4 text-white hover:bg-blue-700" onClick={() => onSave(draft)}>
              <Save className="size-4" />
              저장
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function DimensionDialog({
  rows,
  onClose,
  onSave,
}: {
  rows: DimRow[]
  onClose: () => void
  onSave: (rows: DimRow[]) => void
}) {
  const [draft, setDraft] = useState(rows)

  function update(index: number, key: keyof DimRow, value: string) {
    setDraft((current) => current.map((row, rowIndex) => {
      if (rowIndex !== index) return row
      const next = { ...row, [key]: value }
      if (key === 'name' && value && !next.cycle) next.cycle = 'Reel/Lot'
      if (key === 'our') next.ourJudge = dimJudge(value, row.ourJudge)
      if (key === 'cust') next.custJudge = dimJudge(value, row.custJudge)
      return next
    }))
  }

  function onTextKeyDown(event: ReactKeyboardEvent<HTMLInputElement>, row: number, col: number) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    focusDimCell(event.shiftKey ? row - 1 : row + 1, col)
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent overlayClassName="z-[80]" className="z-[80] flex max-h-[90dvh] w-[min(96vw,76rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none">
        <DialogHeader className="flex-row items-center gap-2.5 border-b border-slate-100 px-5 py-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Table2 className="size-4" />
          </span>
          <DialogTitle className="text-base font-bold text-slate-900">치수검사</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
          <table className="w-full min-w-[920px] border-separate border-spacing-x-1.5 border-spacing-y-1.5 text-center">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={cn('w-10', DIM_HEAD_CLASS)}>NO</th>
                <th className={cn('w-[7.5rem]', DIM_HEAD_CLASS)}>항목</th>
                {DIM_SPEC_FIELDS.map(([, label]) => (
                  <th key={label} className={DIM_HEAD_CLASS}>{label}</th>
                ))}
                <th className={cn('w-[7.5rem]', DIM_HEAD_CLASS)}>주기</th>
                {DIM_LOT_FIELDS.map(([, label]) => (
                  <th key={label} className={DIM_HEAD_CLASS}>{label}</th>
                ))}
                <th className={DIM_HEAD_CLASS}>우리하이피 DATA</th>
                <th className={cn('w-[4.5rem]', DIM_HEAD_CLASS)}>판정</th>
                <th className={DIM_HEAD_CLASS}>고객 DATA</th>
                <th className={cn('w-[4.5rem]', DIM_HEAD_CLASS)}>판정</th>
              </tr>
            </thead>
            <tbody>
              {draft.map((row, index) => {
                const textCell = (key: 'spec' | 'lower' | 'upper' | 'lotNo' | 'qty' | 'our' | 'cust', col: number) => (
                  <td key={key}>
                    <input
                      data-dim-cell={`${index}-${col}`}
                      value={row[key]}
                      onChange={(event) => update(index, key, event.target.value)}
                      onFocus={(event) => event.currentTarget.select()}
                      onKeyDown={(event) => onTextKeyDown(event, index, col)}
                      className={DIM_FIELD_CLASS}
                    />
                  </td>
                )
                const judgeCell = (key: 'ourJudge' | 'custJudge', col: number) => (
                  <td>
                    <SoftSelect
                      cell={`${index}-${col}`}
                      value={row[key]}
                      options={['OK', 'NG']}
                      placeholder="-"
                      onChange={(value) => update(index, key, value)}
                    />
                  </td>
                )
                return (
                  <tr key={index}>
                    <td className="text-sm font-semibold text-slate-600">{index + 1}</td>
                    <td>
                      <SoftSelect
                        cell={`${index}-0`}
                        value={row.name}
                        options={DIM_NAMES}
                        placeholder="선택"
                        onChange={(name) => update(index, 'name', name)}
                      />
                    </td>
                    {DIM_SPEC_FIELDS.map(([key], fieldIndex) => textCell(key, fieldIndex + 1))}
                    <td>
                      <SoftSelect
                        cell={`${index}-4`}
                        value={row.cycle}
                        options={DIM_CYCLES}
                        placeholder="선택"
                        onChange={(cycle) => update(index, 'cycle', cycle)}
                      />
                    </td>
                    {DIM_LOT_FIELDS.map(([key], fieldIndex) => textCell(key, fieldIndex + 5))}
                    {textCell('our', 7)}
                    {judgeCell('ourJudge', 8)}
                    {textCell('cust', 9)}
                    {judgeCell('custJudge', 10)}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3">
          <p className="flex items-center gap-1.5 text-xs text-slate-400">
            <Info className="size-3.5 shrink-0" />
            항목을 고르고 측정값을 입력합니다. Enter는 다음 행, Shift+Enter는 이전 행입니다.
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-9 rounded-lg px-4" onClick={onClose}>취소</Button>
            <Button type="button" className="h-9 rounded-lg bg-blue-600 px-4 text-white hover:bg-blue-700" onClick={() => onSave(draft)}>
              <Save className="size-4" />
              저장
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * 이력카드 LOT 번호들을 출하성적서 로트번호·범위로 묶는다.
 * 20261127-01 ~ 04 처럼 앞부분이 같으면 { lotNo: '20261127', lotRange: '01~04' }, 한 장뿐이면 그 번호 그대로.
 * 앞부분이 서로 다르면 묶지 않는다.
 */
export function lotSpanOf(lots: string[]): { lotNo: string; lotRange: string } | null {
  const values = [...new Set(lots.map((lot) => lot.trim()).filter(Boolean))]
  if (values.length === 0) return null
  if (values.length === 1) return { lotNo: values[0], lotRange: '' }
  const parts = values.map((lot) => lot.match(/^(.*)-(\d+)$/))
  if (parts.some((part) => !part)) return null
  const base = parts[0]![1]
  if (parts.some((part) => part![1] !== base)) return null
  const numbers = parts.map((part) => part![2]).sort((a, b) => Number(a) - Number(b))
  return { lotNo: base, lotRange: `${numbers[0]}~${numbers[numbers.length - 1]}` }
}

/** 배율 표시는 실제 배율보다 이만큼 낮춰 보여 준다 (실제 110% = 표시 100%). */
export const ZOOM_LABEL_OFFSET = 10
