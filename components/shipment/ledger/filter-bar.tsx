'use client'

import type { Dispatch, SetStateAction } from 'react'
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react'
import { FilterChip, FilterSelect } from '@/components/shared/list-filters'
import { Button } from '@/components/ui/button'
import { formatDotDate } from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { STOCK_TAB_ACCENT, type TabKey } from './model'

type Setter<T> = Dispatch<SetStateAction<T>>

/** 재고 관리의 층 · 검색 · 단위 · 필터 영역 */
export function ShipmentFilterBar({ tab, groupCount, moveCount, floorFilter, setFloorFilter, query, setQuery, unitOrder, activeUnit, setUnitView, filtersOpen, setFiltersOpen, activeFilterCount, activeCompany, activeProduct, companyFilter, productFilter, setCompanyFilter, setProductFilter, availableCompanies, availableProducts, companyCounts, productCounts, startDate, endDate, setStartDate, setEndDate }: {
  tab: TabKey
  groupCount: number
  moveCount: number
  floorFilter: string
  setFloorFilter: Setter<string>
  query: string
  setQuery: Setter<string>
  unitOrder: string[]
  activeUnit: string
  setUnitView: Setter<string>
  filtersOpen: boolean
  setFiltersOpen: Setter<boolean>
  activeFilterCount: number
  activeCompany: string
  activeProduct: string
  companyFilter: string
  productFilter: string
  setCompanyFilter: Setter<string>
  setProductFilter: Setter<string>
  availableCompanies: string[]
  availableProducts: string[]
  companyCounts: Map<string, number>
  productCounts: Map<string, number>
  startDate: string
  endDate: string
  setStartDate: Setter<string>
  setEndDate: Setter<string>
}) {
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-10 items-center gap-0.5 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="층 선택">
          {(['all', '1', '2', '3'] as const).map((floor) => (
            <button
              key={floor}
              type="button"
              role="tab"
              aria-selected={floorFilter === floor}
              onClick={() => setFloorFilter(floor)}
              className={cn(
                'h-full rounded-md px-3.5 text-sm font-semibold transition-colors',
                floorFilter === floor ? STOCK_TAB_ACCENT : 'text-muted-foreground hover:bg-card hover:text-foreground',
              )}
            >
              {floor === 'all' ? '전체' : `${floor}층`}
            </button>
          ))}
        </div>
        <label className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="업체명, 품목, 로트번호 검색..."
            className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"
              aria-label="검색어 지우기"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
        {unitOrder.length > 1 && (
          <div className="flex h-10 items-center gap-1 rounded-lg border bg-muted/30 p-1">
            {unitOrder.map((unit) => (
              <button
                key={unit}
                type="button"
                aria-pressed={activeUnit === unit}
                onClick={() => setUnitView(unit)}
                className={cn(
                  'h-8 rounded-md px-2.5 text-xs font-semibold transition-colors',
                  activeUnit === unit ? STOCK_TAB_ACCENT : 'text-muted-foreground hover:bg-card hover:text-foreground',
                )}
              >
                {unit}
              </button>
            ))}
          </div>
        )}
        <Button
          variant="outline"
          className={cn('h-10', filtersOpen || activeFilterCount ? 'border-foreground/30 bg-muted' : 'bg-background')}
          onClick={() => setFiltersOpen((value) => !value)}
          aria-expanded={filtersOpen}
        >
          <SlidersHorizontal className="mr-2 h-4 w-4" />
          필터
          {activeFilterCount > 0 && (
            <span className="ml-1.5 rounded-full bg-foreground px-1.5 text-[11px] font-bold text-background tabular-nums">{activeFilterCount}</span>
          )}
          <ChevronDown className={cn('ml-1.5 h-4 w-4 transition-transform', filtersOpen && 'rotate-180')} />
        </Button>
        {tab === 'stock' && (
          <span className="hidden text-sm text-muted-foreground tabular-nums lg:inline">
            {groupCount.toLocaleString('ko-KR')}종
          </span>
        )}
        {tab === 'moves' && (
          <span className="hidden text-sm text-muted-foreground tabular-nums lg:inline">{moveCount.toLocaleString('ko-KR')}건</span>
        )}
      </div>

      {filtersOpen && (
        <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterSelect label="업체명" value={activeCompany} onChange={setCompanyFilter} allLabel="전체 업체" options={availableCompanies} counts={companyCounts} />
          <FilterSelect label="품목" value={activeProduct} onChange={setProductFilter} allLabel="전체 품목" options={availableProducts} counts={productCounts} />
          <label className="space-y-1.5 text-sm font-medium lg:col-span-2">
            <span>날짜 범위</span>
            <div className="flex items-center gap-2">
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm" />
              <span className="text-muted-foreground">~</span>
              <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm" />
            </div>
          </label>
        </div>
      )}

      {activeFilterCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
          {companyFilter !== 'all' && <FilterChip label={companyFilter} onClear={() => setCompanyFilter('all')} />}
          {productFilter !== 'all' && <FilterChip label={productFilter} onClear={() => setProductFilter('all')} />}
          {(startDate || endDate) && (
            <FilterChip
              label={`${formatDotDate(startDate, '처음')} ~ ${formatDotDate(endDate, '오늘')}`}
              onClear={() => {
                setStartDate('')
                setEndDate('')
              }}
            />
          )}
          <button
            type="button"
            onClick={() => {
              setCompanyFilter('all')
              setProductFilter('all')
              setStartDate('')
              setEndDate('')
            }}
            className="px-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            모두 지우기
          </button>
        </div>
      )}
    </section>
  )
}
