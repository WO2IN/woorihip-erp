'use client'

import { useCallback, useEffect, useState } from 'react'
import { Building2, Layers, Package, Settings2, Sparkles, Table2, Tag, type LucideIcon, RefreshCw } from 'lucide-react'
import { ConfigManager } from './config-manager'
import { PlatingInfoManager } from './plating-info-manager'
import { BAND_BUTTON, PAGE_INSET, PageHeader } from '@/components/shared/page-header'
import { cn } from '@/lib/utils'
import { useDataChanged } from '@/lib/data-events'
import { confirmModal } from '@/components/shared/confirm-modal'

type Tone = 'blue' | 'green' | 'amber' | 'rose' | 'cyan'

const TONE: Record<Tone, { text: string; soft: string }> = {
  blue: { text: 'text-[oklch(0.52_0.19_258)] dark:text-[oklch(0.72_0.16_258)]', soft: 'bg-[oklch(0.52_0.19_258/0.10)] dark:bg-[oklch(0.62_0.18_258/0.18)]' },
  green: { text: 'text-[oklch(0.45_0.15_162)] dark:text-[oklch(0.70_0.15_162)]', soft: 'bg-[oklch(0.58_0.15_162/0.12)] dark:bg-[oklch(0.62_0.15_162/0.18)]' },
  amber: { text: 'text-[oklch(0.55_0.16_55)] dark:text-[oklch(0.78_0.15_60)]', soft: 'bg-[oklch(0.70_0.16_58/0.14)] dark:bg-[oklch(0.74_0.16_58/0.18)]' },
  rose: { text: 'text-[oklch(0.55_0.21_25)] dark:text-[oklch(0.72_0.17_25)]', soft: 'bg-[oklch(0.60_0.21_25/0.10)] dark:bg-[oklch(0.62_0.21_25/0.18)]' },
  cyan: { text: 'text-[oklch(0.50_0.12_215)] dark:text-[oklch(0.75_0.12_215)]', soft: 'bg-[oklch(0.62_0.12_215/0.12)] dark:bg-[oklch(0.65_0.12_215/0.18)]' },
}

interface SettingsItem {
  key: string
  label: string
  description: string
  icon: LucideIcon
  tone: Tone
  configName: string
}

const settingsItems: SettingsItem[] = [
  { key: 'companies', label: '업체 관리', description: '거래처 업체명 목록', icon: Building2, tone: 'blue', configName: 'companies' },
  { key: 'products', label: '품목 관리', description: '입출고·성적서에 쓰는 품목 목록', icon: Package, tone: 'rose', configName: 'products' },
  { key: 'plating-info', label: '도금 정보 관리', description: '업체·품목별 재질과 도금사양 CSV', icon: Table2, tone: 'cyan', configName: 'plating-info' },
  { key: 'materials', label: '재질 관리', description: '소재 재질 목록', icon: Layers, tone: 'green', configName: 'materials' },
  { key: 'specifications', label: '도금사양 관리', description: '도금사양 목록', icon: Tag, tone: 'amber', configName: 'specifications' },
  { key: 'shipment-categories', label: '도금 종류 관리', description: '판재, 커넥터, 랙 등 도금 종류', icon: Sparkles, tone: 'rose', configName: 'shipment-categories' },
]

const GROUPS = [
  { title: '거래처 · 품목', keys: ['companies', 'products', 'plating-info'] },
  { title: '도금 기준', keys: ['materials', 'specifications', 'shipment-categories'] },
]

async function loadCount(item: SettingsItem): Promise<number> {
  if (item.key === 'plating-info') {
    const res = await fetch('/api/plating-info')
    const json = await res.json().catch(() => ({}))
    return Array.isArray(json.rows) ? json.rows.length : 0
  }
  const res = await fetch(`/api/config?name=${item.configName}`)
  const json = await res.json().catch(() => ({}))
  return Array.isArray(json.data) ? json.data.length : 0
}

export function SettingsView() {
  const [activeKey, setActiveKey] = useState(settingsItems[0].key)
  // 도금 정보는 저장 전 수정 내용이 남도록, 한 번 연 뒤에는 숨기기만 한다
  const [platingOpened, setPlatingOpened] = useState(false)
  const [counts, setCounts] = useState<Record<string, number>>({})

  const active = settingsItems.find(s => s.key === activeKey)!

  const refresh = useCallback(async () => {
    const entries = await Promise.all(settingsItems.map(async (item) => [item.key, await loadCount(item).catch(() => 0)] as const))
    setCounts(Object.fromEntries(entries))
  }, [])

  useEffect(() => { void refresh() }, [refresh])
  useDataChanged(() => { void refresh() }, [refresh])

  const select = (key: string) => {
    setActiveKey(key)
    if (key === 'plating-info') setPlatingOpened(true)
  }

  // 새로고침: 개수와 지금 보는 목록을 다시 불러온다
  const [version, setVersion] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const reload = async () => {
    // 도금 정보 표는 다시 불러오면 저장 전 수정이 사라진다
    if (platingOpened && !(await confirmModal({ title: '새로고침할까요?', description: '도금 정보에서 저장하지 않은 수정 내용은 사라집니다.', confirmLabel: '새로고침' }))) return
    setRefreshing(true)
    setVersion(current => current + 1)
    setPlatingOpened(activeKey === 'plating-info')
    await refresh()
    setRefreshing(false)
  }

  const total = Object.values(counts).reduce((sum, n) => sum + n, 0)

  return (
    <div className={cn(PAGE_INSET, '-mb-8 flex min-h-0 flex-1 flex-col gap-4 pb-4 sm:pb-4')}>
      <PageHeader
        tone="red"
        icon={Settings2}
        eyebrow="SYSTEM · 시스템관리"
        title="기준정보 설정"
        description="업체, 품목, 도금 기준을 한곳에서 관리"
        actions={
          <button type="button" onClick={() => void reload()} disabled={refreshing} className={cn('inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors', BAND_BUTTON)}>
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} /> 새로고침
          </button>
        }
        stat={{ label: '등록된 기준값', value: total.toLocaleString('ko-KR'), unit: '건', sub: `${settingsItems.length}개 항목` }}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-5">
        <nav aria-label="기준정보 항목" className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-y-auto lg:pb-0">
          {GROUPS.map((group) => (
            <div key={group.title} className="contents">
              <p className="hidden px-1 pt-2 text-xs font-semibold text-muted-foreground first:pt-0 lg:block">{group.title}</p>
              {group.keys.map((key) => {
                const item = settingsItems.find((s) => s.key === key)!
                const Icon = item.icon
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => select(key)}
                    aria-current={activeKey === key}
                    className={cn(
                      'flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl border px-3 text-left text-sm font-medium transition-colors',
                      activeKey === key ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-400/30 dark:bg-blue-400/10 dark:text-blue-300' : 'bg-card hover:bg-muted',
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', TONE[item.tone].text)} />
                    <span className="flex-1">{item.label}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{counts[key]?.toLocaleString('ko-KR') ?? '–'}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl border bg-card p-5 shadow-sm">
          <div className="mb-4 flex shrink-0 items-center gap-3">
            <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', TONE[active.tone].soft)}>
              <active.icon className={cn('h-5 w-5', TONE[active.tone].text)} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold">{active.label}</h2>
              <p className="text-xs text-muted-foreground">{active.description}</p>
            </div>
          </div>
          {platingOpened && (
            <div key={version} className={activeKey === 'plating-info' ? 'min-h-0 flex-1' : 'hidden'}>
              <PlatingInfoManager />
            </div>
          )}
          {activeKey !== 'plating-info' && (
            <ConfigManager
              key={`${active.key}-${version}`}
              configName={active.configName}
              label={active.label.replace(' 관리', '')}
              initials={active.key !== 'shipment-categories'}
            />
          )}
        </section>
      </div>
    </div>
  )
}
