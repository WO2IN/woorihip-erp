'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { StepKind } from '@/lib/process-layout'
import { EQUIP_KINDS, type EquipKind, type PlanItem } from '@/lib/process-plan'
import { cn } from '@/lib/utils'
import { PlanSymbolPreview } from './plan-symbols'

export type PalettePreset = Omit<PlanItem, 'id' | 'x' | 'y'>
export type PaletteEntry = { key: string; label: string; hint?: string; preset: PalettePreset }

/** 끌어다 놓을 때 dataTransfer 에 싣는 형식 */
export const PALETTE_MIME = 'application/x-woorihip-plan'

const TANK_NAMES: Partial<Record<StepKind, string>> = {
  pre: '전처리조', rinse: '수세조', hot: '탕세조', ni: '니켈조', au: '금도금조', pd: '팔라듐조',
  sn: '주석조', post: '후처리조', dry: '건조조', ag: '은도금조', cu: '동도금조', rack: '랙·투입',
}

export const PALETTE: { title: string; entries: PaletteEntry[] }[] = [
  {
    title: '공정조',
    entries: (Object.keys(TANK_NAMES) as StepKind[]).map((kind) => ({
      key: `tank-${kind}`,
      label: TANK_NAMES[kind]!,
      preset: { type: 'tank', kind, name: TANK_NAMES[kind]!.replace(/조$/, ''), w: kind === 'rinse' ? 20 : 30, h: 22 },
    })),
  },
  {
    title: '설비',
    entries: (Object.keys(EQUIP_KINDS) as EquipKind[]).map((kind) => ({
      key: `equip-${kind}`,
      label: EQUIP_KINDS[kind].label,
      hint: EQUIP_KINDS[kind].prefix ? `${EQUIP_KINDS[kind].prefix}-01` : undefined,
      preset: { type: 'equip', equip: kind, name: EQUIP_KINDS[kind].label, w: EQUIP_KINDS[kind].w, h: EQUIP_KINDS[kind].h },
    })),
  },
  {
    title: '건축',
    entries: [
      { key: 'room', label: '실(방)', preset: { type: 'room', name: '새 실', w: 120, h: 60 } },
      { key: 'zone', label: '구역', hint: '점선', preset: { type: 'zone', name: '새 구역', w: 120, h: 60 } },
      { key: 'wall', label: '건물 벽', preset: { type: 'wall', name: '건물', w: 400, h: 200 } },
      { key: 'door', label: '출입문', preset: { type: 'door', name: '출입문', w: 20, h: 20 } },
      // 아래 문과 계단은 이름으로 모양이 정해진다 (plan-symbols 의 DoorShape · PlanShape)
      { key: 'door-double', label: '양여닫이문', preset: { type: 'door', name: '양여닫이문', w: 40, h: 20 } },
      { key: 'door-both', label: '양방향문', hint: '안팎', preset: { type: 'door', name: '양방향문', w: 40, h: 20 } },
      { key: 'door-auto', label: '자동문', preset: { type: 'door', name: '자동문', w: 50, h: 20 } },
      { key: 'door-hanger', label: '행거도어', hint: '미닫이', preset: { type: 'door', name: '행거도어', w: 90, h: 20 } },
      { key: 'jamb', label: '문틀', hint: '문 없이 뚫림', preset: { type: 'door', name: '문틀', w: 60, h: 10 } },
      { key: 'opening', label: '트임', hint: '벽 지우기', preset: { type: 'door', name: '트임', w: 60, h: 6 } },
      { key: 'stairs', label: '계단', preset: { type: 'room', name: '계단', w: 120, h: 60 } },
      { key: 'elevator', label: '엘리베이터', hint: 'ELEV', preset: { type: 'room', name: 'ELEV', w: 60, h: 60 } },
      { key: 'column', label: '기둥', preset: { type: 'column', name: '기둥', w: 8, h: 8 } },
    ],
  },
  {
    title: '배관 · 표시',
    entries: [
      { key: 'pipe-water', label: '배관', preset: { type: 'pipe', name: '배관', w: 100, h: 4 } },
      { key: 'pipe-duct', label: '배기 덕트', preset: { type: 'pipe', name: '배기 덕트', w: 100, h: 6 } },
      { key: 'dim', label: '치수선', hint: 'mm 자동', preset: { type: 'dim', name: '치수', w: 100, h: 12 } },
      { key: 'text', label: '글자', preset: { type: 'text', name: '글자', w: 80, h: 14 } },
    ],
  },
]

/**
 * 도면 부품 목록. 누르면 보고 있는 화면 가운데에, 끌어서 놓으면 그 자리에 넣는다.
 */
export function PlanPalette({ active, onAdd }: { active?: string; onAdd: (entry: PaletteEntry) => void }) {
  const [query, setQuery] = useState('')
  const needle = query.trim()
  return (
    <div className="flex max-h-[30rem] flex-col">
      <div className="border-b p-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-sm font-extrabold">부품 라이브러리</p>
          <p className="text-[11px] leading-snug text-muted-foreground">누른 뒤 도면에서 끌어 크기를 정하거나 눌러서 놓습니다. 도면으로 바로 끌어다 놓아도 됩니다.</p>
        </div>
        <div className="relative mt-2 max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="설비 찾기" className="h-8 pl-8 text-sm" />
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {PALETTE.map((group) => {
          const entries = group.entries.filter((entry) => !needle || entry.label.includes(needle) || entry.hint?.toUpperCase().includes(needle.toUpperCase()))
          if (!entries.length) return null
          return (
            <section key={group.title}>
              <p className="mb-1.5 text-[11px] font-bold tracking-wide text-muted-foreground">{group.title}</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5">
                {entries.map((entry) => (
                  <button
                    key={entry.key}
                    type="button"
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData(PALETTE_MIME, entry.key)
                      event.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => onAdd(entry)}
                    title={entry.hint ? `${entry.label} · ${entry.hint}` : entry.label}
                    aria-pressed={active === entry.key}
                    className={cn('flex cursor-grab flex-col items-center gap-0.5 rounded-lg border bg-background px-1 py-1.5 text-center transition hover:border-blue-400 hover:bg-blue-50 active:cursor-grabbing dark:hover:bg-blue-950/30', active === entry.key && 'border-blue-500 bg-blue-50 ring-2 ring-blue-300 dark:bg-blue-950/40')}
                  >
                    <PlanSymbolPreview item={{ ...entry.preset, name: ['room', 'zone', 'text'].includes(entry.preset.type) || /행거|자동문|양방향|트임|문틀/.test(entry.preset.name) ? entry.preset.name : '' }} />
                    <span className="w-full truncate text-[11px] font-semibold leading-tight">{entry.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export const paletteEntry = (key: string) => PALETTE.flatMap((group) => group.entries).find((entry) => entry.key === key)
