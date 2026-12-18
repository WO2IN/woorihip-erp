'use client'

import { useState } from 'react'
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, ClipboardList, Copy, Layers, Lock, MousePointerClick,
  RotateCw, Trash2, Unlock, X, type LucideIcon, BringToFront, SendToBack, ArrowUpDown, FlipHorizontal2, Scissors, ListOrdered, ChevronUp, ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FilterSelect } from '@/components/shared/list-filters'
import { Input } from '@/components/ui/input'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { fieldStandardText, sectionsOf, type ProcessTemplate } from '@/lib/process-checklist'
import { STEP_KINDS, stepKey, type StepKind } from '@/lib/process-layout'
import { EQUIP_KINDS, PLAN_ITEM_TYPES, toMm, type EquipKind, type PlanItem, overlapCut, DOOR_KINDS, doorKind, type DoorKind } from '@/lib/process-plan'
import { cn } from '@/lib/utils'
import { lineName } from '@/lib/production-lines'

/** 같은 층 공정 점검표에서 이 공정과 이름이 같은 구역. 같은 라인 점검표를 앞에 둔다. */
export function templateMatches(templates: ProcessTemplate[], floor: number, step: string, lineNo?: number) {
  const key = stepKey(step)
  return templates
    .filter((template) => template.floor === floor)
    .flatMap((template) => sectionsOf(template)
      .filter((section) => stepKey(section.title) === key)
      .map((section) => ({ template, section, sameLine: !!lineNo && template.lineNo === lineNo })))
    .sort((a, b) => Number(b.sameLine) - Number(a.sameLine))
}

/** 층의 점검표 구역을 연결 키('점검표id|구역id')로 모은다 */
export function linkTargets(templates: ProcessTemplate[], floor: number) {
  return new Map<string, { template: ProcessTemplate; section: ReturnType<typeof sectionsOf>[number] }>(templates
    .filter((template) => template.floor === floor)
    .flatMap((template) => sectionsOf(template).map((section) => [`${template.id}|${section.id}`, { template, section }] as const)))
}

/** 점검표(품목)가 여러 개면 탭으로 하나씩 본다 */
export function TemplateConditions({ matches, empty }: { matches: ReturnType<typeof templateMatches>; empty: string }) {
  const [tab, setTab] = useState(0)
  if (matches.length === 0) return <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">{empty}</p>
  const { template, section, sameLine } = matches[tab] ?? matches[0]
  // 한 점검표의 구역을 여러 개 연결했으면 탭 이름에 구역도 적는다
  const tabName = (match: (typeof matches)[number]) => (matches.filter((other) => other.template.id === match.template.id).length > 1 ? `${match.template.name} · ${match.section.title}` : match.template.name)
  return (
    <>
      {matches.length > 1 && (
        <div role="tablist" className={cn('mb-2 grid gap-0.5 rounded-lg bg-muted p-0.5', matches.length === 2 || matches.length === 4 ? 'grid-cols-2' : 'grid-cols-3')}>
          {matches.map((match, index) => (
            <button key={`${match.template.id}-${match.section.id}`} type="button" role="tab" aria-selected={match.section === section && match.template === template} onClick={() => setTab(index)} title={tabName(match)} className={cn('h-7 truncate rounded-md px-2 text-xs font-semibold transition', match.section === section && match.template === template ? 'bg-card text-blue-600 shadow-sm dark:text-blue-400' : 'text-muted-foreground hover:text-foreground')}>{tabName(match)}</button>
          ))}
        </div>
      )}
      <div className="overflow-hidden rounded-lg border">
        <p className="flex items-center justify-between gap-2 bg-slate-100 px-3 py-1.5 text-xs font-bold dark:bg-white/10">
          <span className="truncate">점검표 · {template.name} · {section.title}</span>
          {sameLine && <span className="shrink-0 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] text-white">이 라인</span>}
        </p>
        <ul className="divide-y text-sm">
          {section.fields.map((field) => (
            <li key={field.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
              <span className="min-w-0 text-muted-foreground">{field.label}</span>
              <span className="shrink-0 font-bold tabular-nums">{fieldStandardText(field) || (field.type === 'yesno' ? '확인' : '-')}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

function Rows({ title, rows, tone }: { title: string; rows: [string, string][]; tone: string }) {
  return (
    <div className="mb-3 overflow-hidden rounded-lg border">
      <p className={cn('px-3 py-1.5 text-xs font-bold', tone)}>{title}</p>
      <ul className="divide-y text-sm">
        {rows.map(([label, value], index) => (
          <li key={index} className="flex items-center justify-between gap-3 px-3 py-1.5">
            <span className="min-w-0 text-muted-foreground">{label}</span>
            <span className="shrink-0 text-right font-bold tabular-nums">{value || '-'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const sizeText = (item: PlanItem) => `${toMm(item.w).toLocaleString('ko-KR')} × ${toMm(item.h).toLocaleString('ko-KR')} mm`
const kindLabel = (item: PlanItem) => (item.type === 'equip' && item.equip ? EQUIP_KINDS[item.equip].label : PLAN_ITEM_TYPES[item.type])

/** 계단 화살표 · 방 이름 위치 고르기: 선택지 몇 개를 눌러 바로 바꾸는 버튼 묶음 */
function ArrowChoices({ label, value, options, onPick }: { label: string; value: string; options: [string, string][]; onPick: (value: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-7 shrink-0 text-[11px] font-semibold text-muted-foreground">{label}</span>
      <div className="flex flex-1 gap-0.5 rounded-lg bg-muted p-0.5">
        {options.map(([key, text]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onPick(key)} className={cn('h-7 flex-1 whitespace-nowrap rounded-md px-1 text-xs font-semibold transition', value === key ? 'bg-card text-blue-600 shadow-sm dark:text-blue-400' : 'text-muted-foreground hover:text-foreground')}>{text}</button>
        ))}
      </div>
    </div>
  )
}

/** 편집: 라인과 공정을 고르면 그 라인 모든 품목 점검표의 그 공정이 연결된다. 보기 창에서는 품목마다 탭으로 나뉜다 */
function LinkEditor({ targets, floor, links, onChange }: { targets: ReturnType<typeof linkTargets>; floor: number; links?: string[]; onChange: (links: string[]) => void }) {
  const [line, setLine] = useState('')
  const lineKey = (template: ProcessTemplate) => String(template.lineNo ?? 0)
  const lineLabel = (key: string) => (key === '0' ? '라인 미지정' : lineName(floor, Number(key)) || `라인 ${key}`)
  const lines = [...new Set([...targets.values()].map((target) => lineKey(target.template)))].sort()
  const inLine = [...targets].filter(([, target]) => lineKey(target.template) === line)
  const steps = [...new Set(inLine.map(([, target]) => target.section.title))]
  const name = (key: string) => { const found = targets.get(key); return found ? `${found.template.name} · ${found.section.title}` : '지워진 점검표' }
  return (
    <div className="space-y-1.5">
      <LabelText>점검표 연결</LabelText>
      <div className="grid grid-cols-2 gap-1">
        <FilterSelect compact label="라인" className="h-8 w-full px-2 text-sm" value={line} options={lines} format={(key) => (key ? lineLabel(key) : '라인 고르기')} onChange={setLine} />
        <FilterSelect compact search label="공정" className="h-8 w-full px-2 text-sm" disabled={!line} value="" options={steps} format={(step) => step || '공정 연결'} onChange={(step) => {
          if (!step) return
          const found = inLine.filter(([, target]) => target.section.title === step).map(([key]) => key)
          onChange([...new Set([...(links ?? []), ...found])])
        }} />
      </div>
      {(links ?? []).map((key) => (
        <div key={key} className="flex items-center gap-1 rounded-md border py-0.5 pl-2 pr-0.5 text-xs">
          <span className="min-w-0 flex-1 truncate" title={name(key)}>{name(key)}</span>
          <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label="연결 삭제" onClick={() => onChange(links!.filter((link) => link !== key))}><X className="h-3 w-3" /></Button>
        </div>
      ))}
      {(links?.length ?? 0) > 1 && <Button type="button" variant="ghost" size="sm" className="h-7 w-full text-xs" onClick={() => onChange([])}>모두 연결 끊기</Button>}
      {!links?.length && <p className="text-[11px] text-muted-foreground">{links ? '연결된 점검표가 없습니다.' : '연결하지 않으면 이름이 같은 구역이 자동으로 나옵니다.'}</p>}
    </div>
  )
}

/**
 * 편집: 라인 이름표를 눌렀을 때. 그 라인 수조를 공정 이름별로 묶어 한 줄씩 점검표 공정을 고른다.
 * 고르면 같은 이름 수조 전부에, 고른 라인의 모든 품목 점검표가 연결된다
 */
function LineLinker({ group, all, targets, floor, lineNo, onApply }: { group: string; all: PlanItem[]; targets: ReturnType<typeof linkTargets>; floor: number; lineNo?: number; onApply: (changes: Record<string, Partial<PlanItem>>) => void }) {
  const [line, setLine] = useState(lineNo ? String(lineNo) : '')
  const lineKey = (template: ProcessTemplate) => String(template.lineNo ?? 0)
  const lineLabel = (key: string) => (key === '0' ? '라인 미지정' : lineName(floor, Number(key)) || `라인 ${key}`)
  const lines = [...new Set([...targets.values()].map((target) => lineKey(target.template)))].sort()
  const inLine = [...targets].filter(([, target]) => lineKey(target.template) === line)
  const steps = [...new Set(inLine.map(([, target]) => target.section.title))]
  // '니켈#1' · '니켈#2' 처럼 번호만 다른 것은 한 줄로
  const rows = new Map<string, PlanItem[]>()
  for (const item of all) {
    if (item.type !== 'tank' || item.group !== group || !item.name) continue
    const key = stepKey(item.name)
    rows.set(key, [...(rows.get(key) ?? []), item])
  }
  const keysOf = (step: string) => inLine.filter(([, target]) => target.section.title === step).map(([key]) => key)
  const linkAll = (tanks: PlanItem[], links: string[]) => Object.fromEntries(tanks.map((tank) => [tank.id, { links }]))
  const current = (tanks: PlanItem[]) => [...new Set((tanks[0].links ?? []).flatMap((key) => targets.get(key)?.section.title ?? []))]
  return (
    <div className="space-y-1.5">
      <LabelText>이 라인 점검표 연결</LabelText>
      <FilterSelect compact label="점검표 라인" className="h-8 w-full px-2 text-sm" value={line} options={lines} format={(key) => (key ? lineLabel(key) : '점검표 라인 고르기')} onChange={setLine} />
      <Button type="button" variant="outline" size="sm" className="w-full text-xs" disabled={!line} onClick={() => {
        const changes: Record<string, Partial<PlanItem>> = {}
        let linked = 0
        for (const [key, tanks] of rows) {
          const found = inLine.filter(([, target]) => stepKey(target.section.title) === key).map(([id]) => id)
          if (found.length) { Object.assign(changes, linkAll(tanks, found)); linked += 1 }
        }
        if (linked) { onApply(changes); toast.success(`${linked}개 공정을 연결했습니다`) } else toast.error('이름이 같은 공정이 없습니다. 아래에서 직접 골라 주세요')
      }}>이름 같은 공정 한 번에 연결</Button>
      {[...rows].map(([key, tanks]) => {
        const names = current(tanks)
        return (
          <div key={key} className="flex items-center gap-1">
            <span className="w-20 shrink-0 truncate text-xs font-semibold" title={tanks[0].name}>{tanks[0].name.replace(/#\d+/, '')}<span className="ml-1 font-normal text-muted-foreground">{tanks.length}</span></span>
            <FilterSelect compact search label={`${tanks[0].name} 점검표 공정`} className={cn('h-8 min-w-0 flex-1 px-2 text-xs', names.length > 0 && 'border-blue-400')} disabled={!line} value="" options={steps} format={(step) => step || names.join(', ') || '연결 안 함'} onChange={(step) => { if (step) onApply(linkAll(tanks, keysOf(step))) }} />
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label={`${tanks[0].name} 연결 끊기`} disabled={!names.length} onClick={() => onApply(linkAll(tanks, []))}><X className="h-3 w-3" /></Button>
          </div>
        )
      })}
    </div>
  )
}

/** 방(또는 그 안의 이름 글자)에 놓인 약품 보관 자리. 여러 방에 걸치면 가장 작은 방의 것으로 친다 */
export function storedIn(item: PlanItem, all: PlanItem[]) {
  const holds = (room: PlanItem, inner: PlanItem) => { const [x, y] = [inner.x + inner.w / 2, inner.y + inner.h / 2]; return x > room.x && x < room.x + room.w && y > room.y && y < room.y + room.h }
  const smallest = (inner: PlanItem) => all.filter((room) => room.type === 'room' && holds(room, inner)).sort((a, b) => a.w * a.h - b.w * b.h)[0]
  const room = item.type === 'room' ? item : item.type === 'text' ? smallest(item) : undefined
  if (!room) return []
  return all.filter((zone) => zone.type === 'zone' && !!zone.tag && smallest(zone)?.id === room.id).sort((a, b) => Number(a.tag) - Number(b.tag))
}

/** 보관소 약품 목록: 번호순 카드. 액체는 파랑, 고체는 주황. 이름으로 찾거나 성상으로 골라 본다 */
function StockList({ floor, title, stock }: { floor: number; title: string; stock: PlanItem[] }) {
  const [state, setState] = useState('')
  const [query, setQuery] = useState('')
  // 같은 번호가 두 자리면 한 장으로
  const rows = [...new Map(stock.map((zone) => [zone.tag!, zone])).values()].map((zone) => {
    const [form = '', area = '', stack = ''] = (zone.note ?? '').split(' · ')
    // '360kg (36kg × 10ea) 사각' 은 합계를 크게, 나머지를 작게
    const [, total = zone.spec ?? '', rest = ''] = (zone.spec ?? '').match(/^([\d.,]+\s?(?:kg|L|g))\s*(.*)$/) ?? []
    return { zone, form, area, stack, total, rest }
  })
  const word = query.trim().toLowerCase()
  const shown = rows.filter((row) => (!state || row.form === state) && (!word || `${row.zone.tag} ${row.zone.name}`.toLowerCase().includes(word)))
  const tone = (form: string) => (form === '액체' ? 'bg-blue-600' : 'bg-amber-500')
  return (
    <div>
      <div className="sticky top-0 z-10 bg-gradient-to-br from-slate-800 to-slate-900 px-4 pb-3 pt-3 text-white">
        <p className="text-xs font-semibold text-white/60">{floor}F · 유해화학물질 보관</p>
        <h3 className="mt-0.5 text-xl font-extrabold">{title}<span className="ml-2 text-sm font-semibold text-white/60">{rows.length}종</span></h3>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="flex gap-0.5 rounded-lg bg-white/10 p-0.5">
            {['', '액체', '고체'].map((key) => (
              <button key={key} type="button" aria-pressed={state === key} onClick={() => setState(key)} className={cn('h-7 rounded-md px-3 text-xs font-bold transition', state === key ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white')}>
                {key || '전체'} {key ? rows.filter((row) => row.form === key).length : rows.length}
              </button>
            ))}
          </div>
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="물질명 · 번호 찾기" aria-label="물질 찾기" className="h-8 w-48 border-white/20 bg-white/10 text-sm text-white placeholder:text-white/50" />
        </div>
      </div>
      <ul className="grid gap-2 bg-slate-50 p-3 text-sm sm:grid-cols-2 lg:grid-cols-3 dark:bg-slate-950">
        {shown.map(({ zone, form, area, stack, total, rest }) => (
          <li key={zone.id} className="relative flex flex-col overflow-hidden rounded-xl border bg-card p-3 pl-4 shadow-sm">
            <span className={cn('absolute inset-y-0 left-0 w-1', tone(form))} />
            <div className="flex items-center gap-2">
              <span className={cn('flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs font-extrabold text-white', tone(form))}>{zone.tag}</span>
              <span className="text-[11px] font-semibold text-muted-foreground">{form} · {stack}</span>
              <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">{area}</span>
            </div>
            <p className="mt-1.5 flex-1 font-bold leading-snug">{zone.name}</p>
            <p className="mt-1.5 flex items-baseline gap-1.5 border-t pt-1.5">
              <span className="shrink-0 text-base font-extrabold tabular-nums">{total}</span>
              <span className="truncate text-[11px] text-muted-foreground" title={rest}>{rest}</span>
            </p>
          </li>
        ))}
        {!shown.length && <li className="col-span-full py-8 text-center text-xs text-muted-foreground">찾는 물질이 없습니다.</li>}
      </ul>
    </div>
  )
}

/** 보기: 도면에서 고른 탱크·설비의 정보와 조건 */
export function PlanItemInfo({ item, all, floor, lineNo, templates }: { item?: PlanItem; all: PlanItem[]; floor: number; lineNo?: number; templates: ProcessTemplate[] }) {
  if (!item) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <MousePointerClick className="h-8 w-8 text-muted-foreground" />
        <p className="text-sm font-semibold">도면에서 공정조나 설비를 누르세요</p>
        <p className="text-xs text-muted-foreground">설비 정보와 공정 조건이 여기에 나옵니다.<br />Ctrl + 휠로 확대할 수 있습니다.</p>
      </div>
    )
  }
  const stock = storedIn(item, all)
  if (stock.length) return <StockList floor={floor} title={item.name || '유해화학물질 보관소'} stock={stock} />
  const kind = item.type === 'tank' ? STEP_KINDS[item.kind ?? 'pre'] : null
  // 직접 연결한 구역이 있으면 그것만, 없으면 이름이 같은 구역
  const targets = linkTargets(templates, floor)
  const linked = (item.links ?? []).flatMap((key) => { const found = targets.get(key); return found ? [{ ...found, sameLine: !!lineNo && found.template.lineNo === lineNo }] : [] })
  const matches = item.links ? linked : item.type === 'tank' ? templateMatches(templates, floor, item.name, lineNo) : []
  // 번호가 붙은 구역은 약품 보관 자리
  const stored = item.type === 'zone' && !!item.tag
  const facts: [string, string][] = stored ? [['구역 번호', item.tag!], ['물질명', item.name], ['성상 · 면적 · 적재', item.note ?? ''], ['보관 수량', item.spec ?? '']] : [
    ['종류', kindLabel(item)],
    ...(item.tag ? [['설비번호', item.tag] as [string, string]] : []),
    ...(item.spec ? [['사양', item.spec] as [string, string]] : []),
    ...(item.group ? [['라인', item.group] as [string, string]] : []),
  ]
  return (
    <div>
      <div className="border-b bg-gradient-to-br from-slate-800 to-slate-900 px-4 py-3 text-white">
        <p className="text-xs font-semibold text-white/60">{floor}F · {stored ? '유해화학물질 보관' : kindLabel(item)}</p>
        <div className="mt-1 flex items-center gap-2">
          {item.tag && <span className="shrink-0 rounded bg-white/15 px-1.5 py-0.5 font-mono text-xs font-bold">{item.tag}</span>}
          <h3 className="min-w-0 truncate text-xl font-extrabold">{item.name || '(이름 없음)'}</h3>
          {kind && <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold', kind.className)}>{kind.label}</span>}
        </div>
        {!stored && item.note && <p className="mt-1 text-sm text-white/70">{item.note}</p>}
      </div>
      <div className="p-4">
        <Rows title="기본 정보" rows={facts} tone="bg-slate-100 dark:bg-white/10" />
        {/* 공정 조건(점검표)은 수조 · 설비만 */}
        {(item.type === 'tank' || item.type === 'equip') && (
          <>
            <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold"><ClipboardList className="h-4 w-4" />공정 조건</h4>
              <TemplateConditions
                key={item.id}
            matches={matches}
                empty={item.kind === 'rinse' ? '수세는 따로 정한 조건이 없습니다.' : item.type === 'tank' ? `${floor}층 공정 점검표에 '${item.name}' 구역이 없습니다. 편집에서 점검표를 연결할 수 있습니다.` : '연결한 점검표가 없습니다. 편집에서 연결할 수 있습니다.'}
              />
          </>
        )}
      </div>
    </div>
  )
}

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom' | 'hspace' | 'vspace' | 'width' | 'height' | 'row'

const ALIGN_BUTTONS: [AlignMode, LucideIcon, string][] = [
  ['left', AlignStartVertical, '왼쪽 맞춤'],
  ['hcenter', AlignCenterVertical, '가로 가운데'],
  ['right', AlignEndVertical, '오른쪽 맞춤'],
  ['top', AlignStartHorizontal, '위 맞춤'],
  ['vcenter', AlignCenterHorizontal, '세로 가운데'],
  ['bottom', AlignEndHorizontal, '아래 맞춤'],
  ['hspace', AlignHorizontalSpaceAround, '가로 간격 똑같이'],
  ['vspace', AlignVerticalSpaceAround, '세로 간격 똑같이'],
]

/** 여러 개를 맞추기: 고른 항목들의 바깥 상자를 기준으로 줄을 맞추거나 간격을 고르게 한다. */
export function alignItems(items: PlanItem[], mode: AlignMode): Record<string, Partial<PlanItem>> {
  const left = Math.min(...items.map((item) => item.x))
  const right = Math.max(...items.map((item) => item.x + item.w))
  const top = Math.min(...items.map((item) => item.y))
  const bottom = Math.max(...items.map((item) => item.y + item.h))
  const first = items[0]
  const out: Record<string, Partial<PlanItem>> = {}
  // 한 줄로 정리: 가로로 늘어선 것은 높이 · 윗선을 맞추고 좌우 간격을 똑같이, 세로로 늘어선 것은 폭 · 왼쪽 선을 맞추고 위아래 간격을 똑같이
  if (mode === 'row') {
    const across = right - left >= bottom - top
    const size = Math.max(...items.map((item) => (across ? item.h : item.w)))
    const middle = items.reduce((sum, item) => sum + (across ? item.y + item.h / 2 : item.x + item.w / 2), 0) / items.length
    const start = Math.round((middle - size / 2) * 10) / 10
    const spaced = alignItems(items, across ? 'hspace' : 'vspace')
    for (const item of items) out[item.id] = { ...spaced[item.id], ...(across ? { y: start, h: size } : { x: start, w: size }) }
    return out
  }
  if (mode === 'hspace' || mode === 'vspace') {
    const horizontal = mode === 'hspace'
    const sorted = [...items].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y))
    const total = sorted.reduce((sum, item) => sum + (horizontal ? item.w : item.h), 0)
    const gap = ((horizontal ? right - left : bottom - top) - total) / Math.max(sorted.length - 1, 1)
    let at = horizontal ? left : top
    for (const item of sorted) {
      out[item.id] = horizontal ? { x: Math.round(at * 10) / 10 } : { y: Math.round(at * 10) / 10 }
      at += (horizontal ? item.w : item.h) + gap
    }
    return out
  }
  for (const item of items) {
    out[item.id] = {
      left: { x: left }, right: { x: right - item.w }, hcenter: { x: Math.round(((left + right) / 2 - item.w / 2) * 10) / 10 },
      top: { y: top }, bottom: { y: bottom - item.h }, vcenter: { y: Math.round(((top + bottom) / 2 - item.h / 2) * 10) / 10 },
      width: { w: first.w }, height: { h: first.h },
    }[mode as Exclude<AlignMode, 'row' | 'hspace' | 'vspace'>]
  }
  return out
}

const field = 'h-8 text-sm'
/** 속성 창 위 아이콘 막대의 단추 하나 */
function Tool({ title, onClick, className, children }: { title: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return <Button type="button" variant="ghost" size="icon-sm" title={title} aria-label={title} className={cn('hover:bg-card hover:shadow-sm', className)} onClick={onClick}>{children}</Button>
}
const LabelText = ({ children }: { children: React.ReactNode }) => <span className="text-[11px] font-semibold text-muted-foreground">{children}</span>

/** 편집: 고른 항목의 정보·위치·조건을 고친다. 여러 개를 골랐으면 맞추기와 한꺼번에 바꿀 것만. */
export function PlanProperties({ items, all, groups, onChange, onAlign, onRotate, onOrder, onDuplicate, onDelete, onSelectGroup, onSequence, targets, floor, lineNo, onApply }: {
  items: PlanItem[]
  /** 도면의 모든 항목 (겹친 방을 찾을 때) */
  all: PlanItem[]
  groups: string[]
  onChange: (patch: Partial<PlanItem>) => void
  onAlign: (mode: AlignMode) => void
  onRotate: () => void
  onOrder: (to: 'front' | 'back' | 'up' | 'down') => void
  onDuplicate: () => void
  onDelete: () => void
  onSelectGroup: (group: string) => void
  /** 수동 라인: 이 묶음의 움직임 순서 정하기 시작 */
  onSequence?: (group: string) => void
  /** 연결할 수 있는 이 층의 점검표 구역 */
  targets: ReturnType<typeof linkTargets>
  floor: number
  /** 고른 것의 묶음이 생산 라인이면 그 번호 */
  lineNo?: number
  onApply: (changes: Record<string, Partial<PlanItem>>) => void
}) {
  if (items.length === 0) {
    return (
      <div className="space-y-3 px-4 py-6 text-xs text-muted-foreground">
        <div className="text-center">
          <MousePointerClick className="mx-auto h-7 w-7" />
          <p className="mt-2 text-sm font-semibold text-foreground">도면에서 항목을 고르세요</p>
        </div>
        <ul className="space-y-1.5 rounded-lg bg-muted/50 p-3 leading-relaxed">
          <li><b className="text-foreground">넣기</b> · 위의 ‘부품 넣기’에서 고르거나 끌어 놓기</li>
          <li><b className="text-foreground">옮기기</b> · 끌기, 방향키는 조금씩 (Shift 는 격자 한 칸)</li>
          <li><b className="text-foreground">크기</b> · 테두리 선 끌기 (그쪽만), 오른쪽 아래 네모</li>
          <li><b className="text-foreground">여러 개</b> · 빈 곳 끌어 영역 선택, Shift+누르기</li>
          <li><b className="text-foreground">화면</b> · Ctrl+휠 확대, 스페이스+끌기 이동</li>
          <li><b className="text-foreground">단축키</b> · V 선택, M 화면 이동, Ctrl+C/V 복사·붙여넣기, Ctrl+D 복제, R 회전, Delete 삭제, Ctrl+Z/Y 되돌리기·다시</li>
        </ul>
      </div>
    )
  }
  const item = items[0]
  const many = items.length > 1
  const tanks = items.every((row) => row.type === 'tank')
  const locked = items.every((row) => row.locked)

  return (
    <div className="text-sm">
      <div className="bg-gradient-to-br from-slate-800 to-slate-900 px-4 py-3 text-white">
        <p className="text-[11px] font-semibold text-white/55">{many ? '여러 개 선택' : kindLabel(item)}{!many && item.tag ? ` · ${item.tag}` : ''}</p>
        <p className="mt-0.5 truncate text-base font-extrabold">{many ? `${items.length}개 고름` : item.name || '(이름 없음)'}</p>
      </div>
      <div className="flex flex-wrap items-center gap-0.5 border-b bg-muted/60 px-2 py-1.5">
        <Tool title="90° 회전 (R)" onClick={onRotate}><RotateCw className="h-3.5 w-3.5" /></Tool>
        {items.every((row) => row.type === 'door' || (row.type === 'room' && /^(계단$|계단\(우\)|ELEV)/.test(row.name))) && (
          <Tool title="좌우 반전" onClick={() => onChange({ mirror: !item.mirror || undefined })}><FlipHorizontal2 className="h-3.5 w-3.5" /></Tool>
        )}
        {items.every((row) => row.type === 'room' && (row.name === '계단' || row.name === '계단(우)')) && (
          <Tool title="오르는 방향 바꾸기" onClick={() => onChange({ flip: !item.flip || undefined })}><ArrowUpDown className="h-3.5 w-3.5" /></Tool>
        )}
        <span className="mx-1 h-4 w-px bg-border" />
        <Tool title="맨 앞으로" onClick={() => onOrder('front')}><BringToFront className="h-3.5 w-3.5" /></Tool>
        <Tool title="한 칸 앞으로" onClick={() => onOrder('up')}><ChevronUp className="h-3.5 w-3.5" /></Tool>
        <Tool title="한 칸 뒤로" onClick={() => onOrder('down')}><ChevronDown className="h-3.5 w-3.5" /></Tool>
        <Tool title="맨 뒤로" onClick={() => onOrder('back')}><SendToBack className="h-3.5 w-3.5" /></Tool>
        <Tool title={locked ? '잠금 풀기' : '잠그기 (옮기지 못하게)'} onClick={() => onChange({ locked: !locked || undefined })}>
          {locked ? <Lock className="h-3.5 w-3.5 text-amber-600" /> : <Unlock className="h-3.5 w-3.5" />}
        </Tool>
        <Tool title="복제 (Ctrl+D)" onClick={onDuplicate}><Copy className="h-3.5 w-3.5" /></Tool>
        <Tool title="삭제 (Delete)" className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onDelete}><Trash2 className="h-3.5 w-3.5" /></Tool>
      </div>
      <div className="space-y-3 p-4">

      {!many && item.type === 'text' && !!item.group && !/^(TK-)?\d{4}$/.test(item.name) && (
        <LineLinker key={item.group} group={item.group} all={all} targets={targets} floor={floor} lineNo={lineNo} onApply={onApply} />
      )}

      {onSequence && (tanks || (!many && item.type === 'text' && !!item.group && !/^(TK-)?\d{4}$/.test(item.name))) && (
        <div className="space-y-1">
          <Button type="button" size="sm" className="w-full bg-blue-600 text-xs hover:bg-blue-700" disabled={!item.group} onClick={() => onSequence(item.group!)}>
            <ListOrdered className="h-3.5 w-3.5" />수조 고르고 순서 정하기
          </Button>
          {!item.group && <p className="text-[11px] text-muted-foreground">먼저 아래 ‘라인 · 묶음’을 정하세요.</p>}
        </div>
      )}

      {!many && (
        <div className="grid grid-cols-2 gap-2">
          <label className={cn('space-y-1', item.type !== 'equip' && 'col-span-2')}>
            <LabelText>이름</LabelText>
            <Input className={field} value={item.name} maxLength={80} onChange={(event) => onChange({ name: event.target.value, ...(item.type === 'door' ? { door: doorKind(item) } : {}) })} />
          </label>
          {item.type === 'equip' && (
            <label className="space-y-1">
              <LabelText>설비번호</LabelText>
              <Input className={cn(field, 'font-mono')} value={item.tag ?? ''} maxLength={30} placeholder="예: P-01" onChange={(event) => onChange({ tag: event.target.value || undefined })} />
            </label>
          )}
          {item.type === 'equip' && (
            <label className="col-span-2 space-y-1">
              <LabelText>설비 종류</LabelText>
              <FilterSelect
                compact
                search
                label="설비 종류"
                className="h-8 w-full px-2 text-sm"
                value={item.equip ?? 'bench'}
                options={Object.keys(EQUIP_KINDS)}
                format={(key) => EQUIP_KINDS[key as EquipKind].label}
                onChange={(equip) => onChange({ equip: equip as EquipKind })}
              />
            </label>
          )}
          {(item.type === 'equip' || item.type === 'tank') && (
            <label className="col-span-2 space-y-1">
              <LabelText>사양</LabelText>
              <Input className={field} value={item.spec ?? ''} maxLength={120} placeholder={item.type === 'tank' ? '예: 용량 2,000L · SUS304' : '예: 500A / 12V'} onChange={(event) => onChange({ spec: event.target.value || undefined })} />
            </label>
          )}
        </div>
      )}

      {!many && item.type === 'door' && (
        <div className="space-y-1">
          <LabelText>문 종류</LabelText>
          <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5">
            {(Object.keys(DOOR_KINDS) as DoorKind[]).map((key) => (
              <button key={key} type="button" aria-pressed={doorKind(item) === key} onClick={() => onChange({ door: key })} className={cn('h-7 rounded-md text-xs font-semibold transition', doorKind(item) === key ? 'bg-card text-blue-600 shadow-sm dark:text-blue-400' : 'text-muted-foreground hover:text-foreground')}>{DOOR_KINDS[key]}</button>
            ))}
          </div>
        </div>
      )}

      {!many && item.type === 'room' && (item.name === '계단' || item.name === '계단(우)') && (
        <div className="space-y-1.5">
          <LabelText>화살표</LabelText>
          <ArrowChoices label="모양" value={item.name} options={[['계단', '꺾어서 한 줄'], ['계단(우)', 'UP · DN 따로']]} onPick={(name) => onChange({ name })} />
          {item.name === '계단' && (
            <>
              <ArrowChoices label="출발" value={item.flip ? 'top' : 'bottom'} options={[['bottom', '아래'], ['top', '위']]} onPick={(value) => onChange({ flip: value === 'top' || undefined })} />
              <ArrowChoices label="꺾기" value={item.turn ?? 'left'} options={[['left', '← 왼쪽'], ['right', '오른쪽 →']]} onPick={(value) => onChange({ turn: value === 'right' ? 'right' : undefined })} />
            </>
          )}
          {item.name === '계단(우)' && ([['up', 'UP'], ['down', 'DN']] as const).map(([key, label]) => (
            <ArrowChoices key={key} label={label} value={item[key] ?? 'left'} options={[['left', '← 왼쪽'], ['right', '오른쪽 →'], ['off', '숨김']]} onPick={(value) => onChange({ [key]: value === 'left' ? undefined : value })} />
          ))}
        </div>
      )}

      {!many && item.type === 'room' && !/^(계단|ELEV)/.test(item.name) && (
        <div className="space-y-1.5">
          <ArrowChoices label="위치" value={item.nameAt ?? 'middle'} options={[['top', '위'], ['middle', '가운데'], ['bottom', '아래']]} onPick={(value) => onChange({ nameAt: value === 'middle' ? undefined : (value as 'top' | 'bottom') })} />
          <div className="flex items-center gap-2">
            <span className="w-7 shrink-0 text-[11px] font-semibold text-muted-foreground">모양</span>
            <Button type="button" variant="outline" size="sm" className="h-8 flex-1 text-xs" title="모서리나 변에 겹쳐 놓은 방만큼 파내기" onClick={() => {
              const holes = overlapCut(item, all)
              if (holes) onChange({ holes, cut: undefined })
              else toast.error('겹쳐 놓은 작은 방이 있어야 자를 수 있습니다')
            }}><Scissors className="h-3.5 w-3.5" />겹친 부분 잘라내기</Button>
            {(item.cut || item.holes) && <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={() => onChange({ cut: undefined, holes: undefined })}>네모로</Button>}
          </div>
        </div>
      )}

      {many && (
        <div className="space-y-1">
          <LabelText>맞추기</LabelText>
          <Button type="button" size="sm" className="w-full bg-blue-600 text-xs hover:bg-blue-700" title="높이(세로 줄은 폭)를 가장 큰 것에 맞추고 간격을 똑같이" onClick={() => onAlign('row')}>
            <AlignHorizontalSpaceAround className="h-3.5 w-3.5" />크기 · 간격 똑같이 정리
          </Button>
          <div className="grid grid-cols-8 gap-1">
            {ALIGN_BUTTONS.map(([mode, Icon, title]) => (
              <Button key={mode} type="button" variant="outline" size="icon-sm" title={title} aria-label={title} onClick={() => onAlign(mode)}>
                <Icon className="h-3.5 w-3.5" />
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1">
            <Button type="button" variant="outline" size="sm" onClick={() => onAlign('width')}>폭 같게</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => onAlign('height')}>높이 같게</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">폭·높이는 처음 고른 항목에 맞춥니다.</p>
        </div>
      )}

      {many && tanks && <LinkEditor targets={targets} floor={floor} links={item.links} onChange={(links) => onChange({ links })} />}

      {tanks && (
        <div className="space-y-1">
          <LabelText>공정 색</LabelText>
          <div className="grid grid-cols-4 gap-1">
            {(Object.keys(STEP_KINDS) as StepKind[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ kind: key })}
                aria-pressed={items.every((row) => row.kind === key)}
                className={cn('rounded px-1 py-1 text-[11px] font-bold', STEP_KINDS[key].className, items.every((row) => row.kind === key) && 'outline-2 outline-offset-1 outline-blue-600')}
              >
                {STEP_KINDS[key].label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="block space-y-1">
        <LabelText>라인 · 묶음</LabelText>
        <div className="flex gap-1">
          <div className="min-w-0 flex-1">
            <SearchableCombobox
              configName="plan-groups"
              options={groups}
              listAll
              value={many ? '' : item.group ?? ''}
              onChange={(group) => onChange({ group: group || undefined })}
              onCreate={async (name) => name.slice(0, 40)}
              createDescription="이 도면의 묶음 이름으로 추가됩니다. 다른 도형에서도 고를 수 있습니다."
              placeholder={many ? '여러 개에 한꺼번에 넣기' : '예: 1·2 LINE'}
              className="h-8"
            />
          </div>
          {item.group && (
            <Button type="button" variant="outline" size="sm" className="h-8 shrink-0" title="같은 묶음 전체 고르기 (함께 옮길 때)" onClick={() => onSelectGroup(item.group!)}>
              <Layers className="h-3.5 w-3.5" />전체
            </Button>
          )}
        </div>
      </div>

      {!many && (
        <>
          <div className="space-y-1">
            <div className="flex items-baseline justify-between">
              <LabelText>위치 · 크기 (칸)</LabelText>
              <span className="text-[11px] tabular-nums text-muted-foreground">실제 약 {sizeText(item)}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['x', 'y', 'w', 'h'] as const).map((key) => (
                <label key={key} className="relative">
                  <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase text-muted-foreground">{key}</span>
                  <Input className={cn(field, 'pl-5 pr-1 tabular-nums')} type="number" value={item[key]} onChange={(event) => onChange({ [key]: Number(event.target.value) || 0 })} />
                </label>
              ))}
            </div>
          </div>
          <label className="block space-y-1">
            <LabelText>메모</LabelText>
            <Input className={field} value={item.note ?? ''} maxLength={200} placeholder="예: 2024년 교체 · 담당 홍길동" onChange={(event) => onChange({ note: event.target.value || undefined })} />
          </label>

          {(item.type === 'tank' || item.type === 'equip') && (
            <LinkEditor targets={targets} floor={floor} links={item.links} onChange={(links) => onChange({ links })} />
          )}
        </>
      )}
      </div>
    </div>
  )
}
