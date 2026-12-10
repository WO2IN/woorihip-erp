'use client'

import { useState } from 'react'
import { ChevronDown, Info, Plus, Save, Table2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { cn } from '@/lib/utils'
import { type Form2Item, type Form2Row, type Mark } from '@/components/shipment/outgoing-forms/sheet-parts'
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

export const DIM_HEAD_CLASS = '!rounded-lg !border-0 !bg-slate-200 !px-1 !py-2 !text-[13px] !font-semibold !normal-case !tracking-normal !text-slate-900'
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

/** 간격·도금폭이 두 개 이상이면 간격 ①, 간격 ② 처럼 번호를 붙이고, 하나만 남으면 번호를 뗀다. */
function renumberItems(list: Form2Item[]) {
  let next = list
  for (const base of ['간격', '도금폭']) {
    const same = (name: string) => new RegExp(`^${base}(?: [①-⑧])?$`).test(name)
    const count = next.filter((item) => same(item.name)).length
    let no = 0
    next = next.map((item) => (same(item.name) ? { ...item, name: count > 1 ? `${base} ${CIRCLED_NO[(no += 1) - 1]}` : base } : item))
  }
  return next
}

const MAX_FORM2_ITEMS = 8

/** 항목 추가 목록: 이름, 설명, 도금 정보에 있는 규격 값을 보여 준다. */
const ADD_OPTIONS: { name: string; kind?: 'gap' | 'plateWidth'; hint: string }[] = [
  { name: '전폭', hint: '제품 전체 폭' },
  { name: '두께', hint: '소재 두께' },
  { name: '간격', kind: 'gap', hint: '도금 간격' },
  { name: '도금폭', kind: 'plateWidth', hint: '도금 부위 폭' },
  { name: '', hint: '이름을 직접 적기' },
]

/** 판정 자동: 측정값이 하나라도 있으면 OK (NG로 고른 것은 그대로), 모두 비면 비운다. */
export function groupJudge(values: string[], current: Mark): Mark {
  return dimJudge(values.join(''), current)
}

/** 양식 2 치수 표 입력 창: NO · (LOT No.) · 우리하이피 항목들 · 수량 · 판정. 고객 칸은 고객이 적으므로 여기서 받지 않는다. */
export function Form2DataDialog({
  items: savedItems,
  rows,
  showLot: savedShowLot,
  platingSpec,
  onClose,
  onSave,
}: {
  items: Form2Item[]
  rows: Form2Row[]
  showLot: boolean
  /** 도금 정보의 n번째 간격·도금폭 값 */
  platingSpec: (kind: 'gap' | 'plateWidth', index: number) => string
  onClose: () => void
  onSave: (items: Form2Item[], rows: Form2Row[], showLot: boolean) => void
}) {
  const [draft, setDraft] = useState(rows)
  const [showLot, setShowLot] = useState(savedShowLot)
  const [items, setItems] = useState(savedItems)

  const editItem = (index: number, partial: Partial<Form2Item>) => setItems((current) => current.map((item, i) => (i === index ? { ...item, ...partial } : item)))
  const addItem = (option: (typeof ADD_OPTIONS)[number]) => {
    const nth = items.filter((item) => new RegExp(`^${option.name}(?: [①-⑧])?$`).test(item.name)).length
    setItems(renumberItems([...items, { name: option.name, spec: option.kind ? platingSpec(option.kind, nth) : '' }]))
  }
  // 항목을 빼면 그 열의 측정값도 같이 뺀다.
  const removeItem = (index: number) => {
    setItems(renumberItems(items.filter((_, i) => i !== index)))
    setDraft((current) => current.map((row) => ({ ...row, our: row.our.filter((_, i) => i !== index), cust: row.cust.filter((_, i) => i !== index) })))
  }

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

  // 표 머리글 칸에서 바로 항목 이름·규격·범위를 고치고 X 로 뺀다. 전폭·두께는 이름이 고정이고, 전폭은 뺄 수 없다.
  const itemHead = (item: Form2Item, index: number) => {
    const fixed = FIXED_FORM2_ITEMS.includes(item.name)
    const locked = item.name === '전폭'
    const field = 'h-7 rounded-md border border-slate-300 bg-white px-1.5 text-center text-xs font-medium text-slate-800 outline-none focus:border-blue-400 disabled:bg-transparent disabled:border-transparent'
    return (
      <div className="flex flex-col gap-1 py-0.5">
        <div className="flex items-center gap-1">
          <input value={item.name} disabled={fixed} onChange={(event) => editItem(index, { name: event.target.value })} placeholder="항목" className={cn(field, 'min-w-0 flex-1 text-sm font-bold')} />
          <button
            type="button"
            disabled={locked}
            onClick={() => removeItem(index)}
            aria-label={`${item.name || '항목'} 삭제`}
            className={cn('shrink-0 rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600', locked && 'invisible')}
          >
            <X className="size-3.5" />
          </button>
        </div>
        <div className="flex gap-1">
          <input value={item.spec} onChange={(event) => editItem(index, { spec: event.target.value })} placeholder="규격" className={cn(field, 'min-w-0 flex-1')} />
          <input value={item.tol ?? ''} onChange={(event) => editItem(index, { tol: event.target.value })} placeholder="범위" className={cn(field, 'w-14 shrink-0')} />
        </div>
      </div>
    )
  }

  const canAdd = items.length < MAX_FORM2_ITEMS
  // 마지막 항목 바로 옆(머리글 칸)에 둔다.
  const addMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="항목 추가"
        title="항목 추가"
        className="absolute inset-0 flex items-center justify-center rounded-lg border border-dashed border-blue-300 bg-white text-blue-700 transition hover:bg-blue-50"
      >
        <Plus className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" positionerClassName="z-[90]" className="w-64 p-1.5">
        <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold text-slate-400">추가할 항목을 고르세요 ({items.length}/{MAX_FORM2_ITEMS})</p>
        {ADD_OPTIONS.map((option) => (
          <DropdownMenuItem key={option.name || 'custom'} onClick={() => addItem(option)} className="gap-3 rounded-lg px-2.5 py-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Plus className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-bold text-slate-900">{option.name || '직접 입력'}</span>
              <span className="block text-xs text-slate-500">{option.hint}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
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
          {/* 칸 너비를 고정해 항목이 늘어나도 가로 스크롤 없이 항목 칸들이 남는 폭을 나눠 가진다 (NO · LOT · 수량 · 판정은 고정 폭). */}
          <table className="w-full table-fixed border-separate border-spacing-x-1.5 border-spacing-y-1.5 text-center">
            <colgroup>
              <col className="w-10" />
              {showLot && <col className="w-[8.5rem]" />}
              {items.map((_, index) => <col key={index} />)}
              {canAdd && <col className="w-10" />}
              <col className="w-24" />
              <col className="w-[4.75rem]" />
            </colgroup>
            <thead className="sticky top-0 z-10 bg-white">
              <tr>
                <th rowSpan={2} className={cn('w-10', DIM_HEAD_CLASS)}>NO</th>
                {showLot && <th rowSpan={2} className={cn('w-[8.5rem]', DIM_HEAD_CLASS)}>LOT No.</th>}
                <th colSpan={items.length + (canAdd ? 1 : 0)} className={DIM_HEAD_CLASS}>우리하이피</th>
                <th rowSpan={2} className={DIM_HEAD_CLASS}>수량</th>
                <th rowSpan={2} className={cn('w-[4.5rem]', DIM_HEAD_CLASS)}>판정</th>
              </tr>
              <tr>
                {items.map((item, index) => (
                  <th key={index} className={DIM_HEAD_CLASS}>{itemHead(item, index)}</th>
                ))}
                {/* 높이는 옆 항목 칸이 정한다 (버튼은 칸 안에 겹쳐 둔다). */}
                {canAdd && <th className="relative p-0">{addMenu}</th>}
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
                  {canAdd && <td />}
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
          <div className="flex items-center gap-2">
            <label className="mr-6 inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
              <input type="checkbox" checked={showLot} onChange={(event) => setShowLot(event.target.checked)} className="size-4 accent-blue-600" />
              고객 LOT No. 칸 넣기
            </label>
            {/* 비우기: 적어 둔 측정값·수량·판정만 비운다 (항목·LOT 는 그대로). 저장을 눌러야 반영된다. */}
            <Button
              type="button"
              variant="outline"
              className="mr-6 h-9 rounded-lg border-rose-200 px-4 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              onClick={() => setDraft((current) => current.map((row) => ({ ...row, our: row.our.map(() => ''), qty: '', ourJudge: '' as Mark })))}
            >
              비우기
            </Button>
            <Button type="button" variant="outline" className="h-9 rounded-lg px-4" onClick={onClose}>취소</Button>
            <Button type="button" className="h-9 rounded-lg bg-blue-600 px-4 text-white hover:bg-blue-700" onClick={() => onSave(items, draft, showLot)}>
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
