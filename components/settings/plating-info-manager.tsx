'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Loader2, Plus, Save, Search, Trash2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { searchText } from '@/lib/product-name'
import { notifyDataChanged } from '@/lib/data-events'
import { METALS, metalCombo, readMetals } from '@/lib/plating'
import { findSameName } from '@/lib/same-name'
import { normalizeSpecification } from '@/lib/specification'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { confirmModal } from '@/components/shared/confirm-modal'

type Row = { company: string; product: string; material: string; gold: string; nickel: string; tin: string; silver: string; fullWidth: string; gap: string; plateWidth: string }
const emptyRow: Row = { company: '', product: '', material: '', gold: '', nickel: '', tin: '', silver: '', fullWidth: '', gap: '', plateWidth: '' }
/**
 * 간격·도금폭은 제품 폭 방향 순서대로 최대 3개씩 적는다. 저장은 지금처럼 한 칸에 '12.1/24.8/25.1' 로 이어 붙인다.
 * 전폭은 품목 규격(0.3*68 → 68)에서 가져오므로 입력 칸을 두지 않는다.
 */
const MAX_PARTS = 3
const partsOf = (value: string) => value.split('/').map(part => part.trim())
const partOf = (value: string, index: number) => partsOf(value)[index] ?? ''
function withPart(value: string, index: number, next: string) {
  const parts = Array.from({ length: MAX_PARTS }, (_, i) => partOf(value, i))
  parts[index] = next.replace(/\//g, '').trim()
  while (parts.length && !parts[parts.length - 1]) parts.pop()
  return parts.join('/')
}
type Column = { id: string; label: string; get: (row: Row) => string; set: (row: Row, value: string) => Row }
const field = (key: keyof Row, label: string): Column => ({ id: key, label, get: row => row[key], set: (row, value) => ({ ...row, [key]: value }) })
const part = (key: 'gap' | 'plateWidth', name: string, index: number): Column => ({
  id: `${key}-${index}`,
  label: `${name}${index + 1}`,
  get: row => partOf(row[key], index),
  set: (row, value) => ({ ...row, [key]: withPart(row[key], index, value) }),
})
// 간격1 → 도금폭1 → 간격2 → 도금폭2 … 제품 폭 방향 순서대로 놓는다.
const columns: Column[] = [
  field('company', '업체명'), field('product', '품목'), field('material', '재질'), field('nickel', '니켈도금'), field('tin', '주석도금'), field('silver', '은도금'), field('gold', '금도금'),
  ...Array.from({ length: MAX_PARTS }, (_, i) => [part('gap', '간격', i), part('plateWidth', '도금폭', i)]).flat(),
]
// 간격·도금폭은 값이 있는 줄이 거의 없어 기본은 숨긴다. 그래야 가로 스크롤 없이 들어간다.
const isDimension = (column: Column) => column.id.startsWith('gap-') || column.id.startsWith('plateWidth-')
const gridFor = (dimensions: boolean) => ({
  gridTemplateColumns: `minmax(0,1.2fr) minmax(0,1.5fr) minmax(0,1.1fr) repeat(4,minmax(0,1fr)) ${dimensions ? 'repeat(6,minmax(4.75rem,0.6fr)) ' : ''}2.25rem`,
})

type MetalKey = (typeof METALS)[number]
// 금속 칸마다 고를 수 있는 값의 머리 (도금사양의 한 층)
const METAL_LAYER: Record<MetalKey, RegExp> = { nickel: /^Nip?:/, tin: /^Sn:/, silver: /^Ag:/, gold: /^Au:/ }
const isMetal = (id: string): id is MetalKey => id in METAL_LAYER

type ListKey = 'company' | 'product' | 'material'
const LISTS: Record<ListKey, string> = { company: 'companies', product: 'products', material: 'materials' }
const LIST_LABELS: Record<ListKey, string> = { company: '업체', product: '품목', material: '재질' }

function splitCsvLine(line: string) {
  const values: string[] = []
  let value = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    if (quoted && line[i] === '"' && line[i + 1] === '"') { value += '"'; i++ }
    else if (line[i] === '"') quoted = !quoted
    else if (line[i] === ',' && !quoted) { values.push(value.trim()); value = '' }
    else value += line[i]
  }
  values.push(value.trim())
  return values
}

function parseCsv(text: string): Row[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
  const header = splitCsvLine(lines[0] || '')
  const named = header.includes('업체명') && header.includes('품목')
  const indexOf = (label: string, fallback: number) => {
    const index = header.indexOf(label)
    return named && index >= 0 ? index : fallback
  }
  const companyAt = indexOf('업체명', 0)
  const productAt = indexOf('품목', 1)
  const materialAt = indexOf('재질', 2)
  const fullWidthAt = indexOf('전폭', 5)
  const gapAt = indexOf('간격', 6)
  const plateWidthAt = indexOf('도금폭', 7)
  // 화면 표와 같은 '간격1·도금폭1…' 열. 예전 파일은 '간격'·'도금폭' 한 칸에 '/' 로 이어 적혀 있다.
  const numbered = header.includes('간격1') || header.includes('도금폭1')
  const joinParts = (values: string[], name: string) => Array.from({ length: MAX_PARTS }, (_, i) => values[header.indexOf(`${name}${i + 1}`)] ?? '')
    .reduce((joined, value, i) => withPart(joined, i, value), '')
  return lines.slice(1).map(line => {
    const values = splitCsvLine(line)
    return {
      company: values[companyAt] || '',
      product: values[productAt] || '',
      material: values[materialAt] || '',
      ...readMetals(named ? header : [], values),
      fullWidth: named && !header.includes('전폭') ? '' : values[fullWidthAt] || '',
      gap: numbered ? joinParts(values, '간격') : values[gapAt] || '',
      plateWidth: numbered ? joinParts(values, '도금폭') : values[plateWidthAt] || '',
    }
  })
}

export function PlatingInfoManager() {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [query, setQuery] = useState('')
  const [combo, setCombo] = useState<string | null>(null)
  const [showDimensions, setShowDimensions] = useState(false)
  // 입력 중인 줄은 값이 바뀌어 분류가 달라져도 목록에서 사라지지 않게 한다
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // 업체·품목·재질은 기준정보 목록에서 고른다
  const [lists, setLists] = useState<Record<ListKey, string[]>>({ company: [], product: [], material: [] })
  const loadLists = useCallback(async () => {
    const entries = await Promise.all(Object.entries(LISTS).map(async ([key, name]) => {
      const body = await fetch(`/api/config?name=${name}`, { cache: 'no-store' }).then(r => r.json()).catch(() => null)
      return [key, Array.isArray(body?.data) ? body.data : []] as const
    }))
    setLists(Object.fromEntries(entries) as Record<ListKey, string[]>)
  }, [])
  useEffect(() => { void loadLists() }, [loadLists])
  const [specifications, setSpecifications] = useState<string[]>([])
  const loadSpecifications = useCallback(async () => {
    const body = await fetch('/api/config?name=specifications', { cache: 'no-store' }).then(r => r.json()).catch(() => null)
    setSpecifications(Array.isArray(body?.data) ? body.data : [])
  }, [])
  useEffect(() => { void loadSpecifications() }, [loadSpecifications])

  useEffect(() => { fetch('/api/plating-info').then(r => r.json()).then(data => setRows(data.rows || [])).catch(() => toast.error('CSV를 불러오지 못했습니다.')).finally(() => setLoading(false)) }, [])

  const needle = searchText(query.trim())
  const sortedRows = [...rows].map((row, index) => ({ row, index })).sort((a, b) => {
    const column = columns.find(item => item.id === sortKey)
    if (!column) return a.index - b.index
    const comparison = column.get(a.row).localeCompare(column.get(b.row), 'ko', { numeric: true })
    return sortDirection === 'asc' ? comparison : -comparison
  }).filter(({ row, index }) => !combo || index === editingIndex || metalCombo(row) === combo)
    .filter(({ row }) => !needle || columns.some(column => searchText(column.get(row)).includes(needle)))

  // 도금사양 목록의 층과 표에 이미 적힌 값을 금속별로 모은다
  const layers = [...new Set([...specifications.flatMap(value => value.split(' / ')), ...rows.flatMap(row => METALS.map(metal => row[metal]))].map(value => value.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))
  const layerOptions = Object.fromEntries(METALS.map(metal => [metal, layers.filter(value => METAL_LAYER[metal].test(value))])) as Record<MetalKey, string[]>
  // 새 값은 정해진 표기로 바꿔 넣는다. 목록에는 저장할 때 등록된다.
  const createLayer = (metal: MetalKey) => async (typed: string) => {
    const value = normalizeSpecification(typed)
    if (!value || !METAL_LAYER[metal].test(value) || value.includes(' / ')) {
      const example = { nickel: 'Ni 1~3', tin: 'Sn 4~10', silver: 'Ag 3~5', gold: 'Au 0.03↑' }[metal]
      throw new Error(`이 칸의 형식이 아닙니다. 예: ${example}`)
    }
    return value
  }

  const shownColumns = showDimensions ? columns : columns.filter(column => !isDimension(column))
  const gridStyle = gridFor(showDimensions)

  const comboCounts = new Map<string, number>()
  for (const row of rows) comboCounts.set(metalCombo(row), (comboCounts.get(metalCombo(row)) ?? 0) + 1)

  const handleSort = (key: string) => {
    if (sortKey === key) setSortDirection(direction => direction === 'asc' ? 'desc' : 'asc')
    else {
      setSortKey(key)
      setSortDirection('asc')
    }
  }

  const update = (index: number, column: Column, value: string) => setRows(current => current.map((row, i) => i === index ? column.set(row, value) : row))
  // 새 줄은 비어 있어 분류에 걸리므로 '전체'로 돌린다
  const add = () => { setCombo(null); setEditingIndex(null); setRows(current => [{ ...emptyRow }, ...current]) }
  const remove = (index: number) => { setEditingIndex(null); setRows(current => current.filter((_, i) => i !== index)) }

  const save = async () => {
    // 목록에 없는 이름은 저장하면 새로 등록되므로 먼저 보여 준다 (오타를 거를 수 있게)
    const added = (Object.keys(LISTS) as ListKey[]).flatMap(key => {
      const names = [...new Set(rows.map(row => row[key].trim()).filter(value => value && !findSameName(lists[key], value)))]
      return names.length ? [`${LIST_LABELS[key]} ${names.length}개: ${names.slice(0, 5).join(', ')}${names.length > 5 ? ' …' : ''}`] : []
    })
    if (added.length && !(await confirmModal({ title: '목록에 새로 등록할까요?', description: `기준정보에 없는 값이 있습니다. ${added.join(' / ')}`, confirmLabel: '등록하고 저장' }))) return
    setSaving(true)
    try {
      const response = await fetch('/api/plating-info', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rows) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setRows(data.rows); void loadLists(); void loadSpecifications(); notifyDataChanged('config'); toast.success('도금 정보가 저장되었습니다.')
    } catch (error) { toast.error(error instanceof Error ? error.message : '저장에 실패했습니다.') } finally { setSaving(false) }
  }

  const exportCsv = () => {
    // 내보내는 열은 화면 표와 같다 (그대로 다시 가져올 수 있다)
    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`
    const csv = [columns.map(column => column.label).join(','), ...rows.map(row => columns.map(column => quote(column.get(row))).join(','))].join('\n')
    const utf8Bom = '\uFEFF'
    const url = URL.createObjectURL(new Blob([utf8Bom + csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'plating-information.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const importCsv = async (file: File) => {
    const buffer = await file.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    let text: string

    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      text = new TextDecoder('utf-8').decode(bytes)
    } else {
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      } catch {
        text = new TextDecoder('windows-949').decode(bytes)
      }
    }

    const imported = parseCsv(text)
    if (!imported.length) return toast.error('CSV 데이터가 없습니다.')
    // 전폭은 파일에 없으므로, 같은 줄에 이미 저장된 값이 있으면 이어받는다
    const keyOf = (row: Row) => [row.company, row.product, row.material, ...METALS.map(metal => row[metal])].join('\u0000')
    const widths = new Map(rows.filter(row => row.fullWidth).map(row => [keyOf(row), row.fullWidth]))
    setRows(imported.map(row => ({ ...row, fullWidth: row.fullWidth || widths.get(keyOf(row)) || '' })))
    toast.success(`${imported.length}개 행을 불러왔습니다. 저장 버튼을 눌러 반영하세요.`)
    if (fileRef.current) fileRef.current.value = ''
  }

  return <div className="flex h-full min-h-0 flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"><span>업체명·품목·재질·도금두께가 모두 같을 때만 중복으로 처리합니다. {needle || combo ? `표시 ${sortedRows.length}개 / 총 ${rows.length}개` : `총 ${rows.length}개`}</span><div className="flex gap-2"><Button variant="outline" size="sm" aria-pressed={showDimensions} onClick={() => setShowDimensions(current => !current)}>{showDimensions ? '간격·도금폭 숨기기' : '간격·도금폭 보기'}</Button><Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} className="border-sky-500/50 bg-sky-500/10 text-sky-600 hover:bg-sky-500/20 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"><Upload className="mr-1.5 size-3.5" />CSV 가져오기</Button><input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={e => e.target.files?.[0] && importCsv(e.target.files[0])} /><Button variant="outline" size="sm" onClick={exportCsv} className="border-violet-500/50 bg-violet-500/10 text-violet-600 hover:bg-violet-500/20 hover:text-violet-700 dark:text-violet-400 dark:hover:text-violet-300"><Download className="mr-1.5 size-3.5" />CSV 내보내기</Button></div></div>
    <label className="relative block shrink-0">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={query} onChange={event => setQuery(event.target.value)} placeholder="업체명, 품목, 재질, 도금, 치수 검색" className="h-9 pr-9 pl-9" aria-label="도금 정보 검색" />
      {query && <button type="button" onClick={() => setQuery('')} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="검색어 지우기"><X className="size-4" /></button>}
    </label>
    <div role="group" aria-label="도금 조합" className="flex flex-wrap gap-1.5">
      {[[null, rows.length] as const, ...[...comboCounts].sort((a, b) => b[1] - a[1])].map(([name, count]) => (
        <button
          key={name ?? 'all'}
          type="button"
          aria-pressed={combo === name}
          onClick={() => { setCombo(name); setEditingIndex(null) }}
          className={`h-8 rounded-full border px-3 text-[13px] font-semibold transition-colors ${combo === name ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-muted'}`}
        >
          {name ?? '전체'} <span className={combo === name ? 'text-primary-foreground/80' : 'text-muted-foreground'}>{count}</span>
        </button>
      ))}
    </div>
    <div className="min-h-40 min-w-0 flex-1 overflow-hidden rounded-lg border border-border">{loading ? <div className="flex h-32 items-center justify-center"><Loader2 className="size-5 animate-spin" /></div> : <div className="h-full w-full overflow-auto"><div className={showDimensions ? 'min-w-[1250px]' : 'min-w-[720px]'}><div style={gridStyle} className="sticky top-0 z-10 grid gap-2 border-b bg-muted px-2 py-2 text-xs font-semibold">{shownColumns.map(({ id: key, label }) => <button key={key} type="button" onClick={() => handleSort(key)} className="flex min-w-0 items-center gap-0.5 whitespace-nowrap text-left hover:text-foreground" aria-label={`${label} 정렬`}>{label}{sortKey === key ? (sortDirection === 'asc' ? <ArrowUp className="size-3" aria-hidden="true" /> : <ArrowDown className="size-3" aria-hidden="true" />) : <ArrowUpDown className="size-3 text-muted-foreground" aria-hidden="true" />}</button>)}<span /></div>{sortedRows.length === 0 ? <p className="px-3 py-10 text-center text-sm text-muted-foreground">{needle ? '검색 결과가 없습니다.' : '등록된 도금 정보가 없습니다.'}</p> : sortedRows.map(({ row, index }) => <div key={index} style={gridStyle} className="grid gap-2 border-b px-2 py-1.5 last:border-0">{shownColumns.map(column => column.id in LISTS ? <SearchableCombobox key={column.id} configName={LISTS[column.id as ListKey]} options={lists[column.id as ListKey]} value={column.get(row)} onChange={value => update(index, column, value)} onOptionsChange={next => setLists(current => ({ ...current, [column.id]: next }))} placeholder={column.label} clearable={false} className="h-8 min-w-0 px-2 text-xs" /> : isMetal(column.id) ? <SearchableCombobox key={column.id} configName="specifications" options={layerOptions[column.id]} listAll value={column.get(row)} onChange={value => { setEditingIndex(index); update(index, column, value) }} onCreate={createLayer(column.id)} createDescription="저장하면 도금사양 목록에도 등록됩니다." placeholder="" className="h-8 min-w-0 px-2 text-xs" /> : <Input key={column.id} aria-label={`${column.label} ${index + 1}행`} value={column.get(row)} onFocus={() => setEditingIndex(index)} onChange={e => update(index, column, e.target.value)} className="h-8 text-xs" />)}<Button variant="ghost" size="icon" className="size-8 text-destructive" onClick={() => remove(index)} aria-label={`${index + 1}행 삭제`}><Trash2 className="size-3.5" /></Button></div>)}</div></div>}</div>
    <div className="flex shrink-0 justify-between"><Button variant="outline" onClick={add}><Plus className="mr-1.5 size-4" />행 추가</Button><Button onClick={save} disabled={saving || loading}>{saving ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Save className="mr-1.5 size-4" />}저장</Button></div>
  </div>
}
