'use client'

import { PencilIcon, PlusIcon } from 'lucide-react'
import { useMemo, useOptimistic, useState, useTransition } from 'react'
import { useSecretToggle } from '@/hooks/use-secret-toggle'
import { cn } from '@/lib/utils'
import { getDayRange, isDayOffDate, isWeekend, scheduledDaysForCycle, toggleDay } from '@/lib/date-utils'
import { isDueOnDay } from '@/lib/today-check'
import { categoriesOf, FIVE_S_SYMBOLS } from '@/lib/constants/five-s-catalog'
import {
  upsertFiveSEntry,
  bulkFillFiveSEntries,
  clearFiveSSheetEntries,
  createFiveSCheckItem,
  deleteFiveSCheckItem,
  updateFiveSCheckItem,
} from '@/app/actions/five-s'
import { formatCheckStamp } from '@/lib/check-stamp'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/components/auth/auth-context'
import { ItemDeleteButton } from '@/components/shared/item-delete-button'
import { CellSelect } from '@/components/shared/cell-select'
import { HolidayPickerPopover } from '@/components/shared/holiday-picker-popover'
import { RangeFillPopover } from '@/components/shared/range-fill-popover'
import { ClearSheetDialog } from '@/components/shared/clear-sheet-dialog'
import { CheckSymbol, DayHead, WrapInput, headCell } from '@/components/checksheets/sheet-parts'
import { scrollToTodayColumn } from '@/components/checksheets/scroll-to-today'

export interface FiveSCheckItem {
  id: number
  targetId: number
  code: string
  category: string
  no: number
  content: string
  cycle: string
}

interface FiveSGridProps {
  sheetId: number
  targetId: number
  year: number
  month: number
  items: FiveSCheckItem[]
  entries: { itemCode: string; day: number; value: string | null; checkedBy?: string | null; checkedAt?: string | null }[]
  holidays?: number[]
  workdays?: number[]
  onToggleHoliday?: (day: number) => void
  canManage?: boolean
}

const SYMBOL_LABELS: Record<string, string> = {
  '◎': '매우잘함',
  '○': '잘함',
  '△': '보통수준',
  V: '미흡함',
  '×': '대단히 미흡함',
  'N/A': '해당없음',
}

export function FiveSGrid({ sheetId, targetId, year, month, items, entries, holidays = [], workdays = [], onToggleHoliday, canManage = false }: FiveSGridProps) {
  const days = getDayRange(year, month)
  const [, startTransition] = useTransition()
  const [selectedSymbol, setSelectedSymbol] = useState<string>('○')
  const [adminOpen] = useSecretToggle()
  const isAdmin = useAuth().user?.role === 'admin'
  const [editing, setEditing] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [newCategory, setNewCategory] = useState({ name: '', content: '' })
  const [optimisticHolidays, toggleOptimisticHoliday] = useOptimistic(
    holidays,
    toggleDay,
  )
  const [optimisticWorkdays, toggleOptimisticWorkday] = useOptimistic(
    workdays,
    toggleDay,
  )

  function isDayOff(day: number) {
    return isDayOffDate(year, month, day, optimisticHolidays, optimisticWorkdays)
  }
  const entryMap = new Map(entries.map((e) => [`${e.itemCode}-${e.day}`, e.value ?? '']))
  const stampMap = new Map(entries.map((e) => [`${e.itemCode}-${e.day}`, formatCheckStamp(e.checkedBy, e.checkedAt)]))

  const [optimisticEntries, setOptimisticEntry] = useOptimistic(
    entryMap,
    (state, update: { key: string; value: string }) => {
      const next = new Map(state)
      next.set(update.key, update.value)
      return next
    },
  )

  const today = useMemo(() => new Date(), [])
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month
  const todayDay = today.getDate()

  function handleItemFieldBlur(item: FiveSCheckItem, field: 'content' | 'cycle', value: string) {
    if (!canManage || value === item[field]) return
    startTransition(() => {
      updateFiveSCheckItem(item.id, item.targetId, { [field]: value })
    })
  }

  /** 편집 중 구분별 '새 항목' 줄에서 추가 */
  function addItem(category: string) {
    const content = (drafts[category] ?? '').trim()
    if (!content) return
    setDrafts((current) => ({ ...current, [category]: '' }))
    startTransition(async () => { await createFiveSCheckItem(targetId, { category, content, cycle: '일' }) })
  }

  /** 새 구분은 첫 항목과 함께 만든다 (항목이 없는 구분은 저장되지 않으므로) */
  function addCategory() {
    const name = newCategory.name.trim()
    const content = newCategory.content.trim()
    if (!name || !content) return
    setNewCategory({ name: '', content: '' })
    startTransition(async () => { await createFiveSCheckItem(targetId, { category: name, content, cycle: '일' }) })
  }

  function addRow(category: string, first: boolean, rowSpan: number) {
    return (
      <tr key={`add-${category}`} className={cn('bg-primary/10', first && 'border-t-2 border-t-foreground/30')}>
        {first && (
          <td rowSpan={rowSpan} className="border-r border-b border-border bg-muted/60 p-1 text-center align-middle text-sm font-bold">
            {category === '청소청결' ? <>청소<br />청결</> : category}
          </td>
        )}
        <td colSpan={3} className="border-r border-b border-primary/40 px-2 py-1.5">
          <div className="flex items-center gap-2">
            <PlusIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <Input
              value={drafts[category] ?? ''}
              onChange={(e) => setDrafts((current) => ({ ...current, [category]: e.target.value }))}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addItem(category) }}
              placeholder={`새 ${category} 항목 내용`}
              aria-label={`새 ${category} 항목`}
              className="h-9 min-w-0 flex-1 border-primary/50 bg-background text-sm"
            />
            <Button type="button" className="h-9 shrink-0 px-3" onClick={() => addItem(category)} disabled={!(drafts[category] ?? '').trim()}>추가</Button>
          </div>
        </td>
        <td colSpan={days.length} className="border-b border-border" />
      </tr>
    )
  }

  function handleCellClick(item: FiveSCheckItem, day: number) {
    if (!canManage) return
    const key = `${item.code}-${day}`
    const current = optimisticEntries.get(key) ?? ''
  
    const hasNA = days.some(
      (d) => optimisticEntries.get(`${item.code}-${d}`) === 'N/A'
    )
  
    // N/A가 이미 있으면 N/A가 들어있는 칸만 다시 클릭 가능
    if (hasNA && current !== 'N/A') return
  
    const next = current === selectedSymbol ? '' : selectedSymbol
  
    startTransition(() => {
      setOptimisticEntry({ key, value: next })
      upsertFiveSEntry(sheetId, item.code, day, next)
    })
  }

  function isScheduledDay(item: FiveSCheckItem, day: number) {
    if (isDayOff(day)) return false
  
    const scheduledDays = scheduledDaysForCycle(
      year,
      month,
      1,
      days.length,
      item.cycle || '일',
      isDayOff,
    )
  
    return scheduledDays.includes(day)
  }

  function handleBulkFill(fromDay: number, toDay: number) {
    if (!canManage) return
    startTransition(() => {
      for (const item of items) {
        const hasNA = days.some((day) => optimisticEntries.get(`${item.code}-${day}`) === 'N/A')
        if (hasNA) continue

        for (let day = fromDay; day <= toDay; day++) {
          if (!isScheduledDay(item, day)) continue
          const key = `${item.code}-${day}`
          if (!optimisticEntries.get(key)) setOptimisticEntry({ key, value: selectedSymbol })
        }
      }
      bulkFillFiveSEntries(sheetId, year, month, toDay, selectedSymbol, items, fromDay)
    })
  }

  function handleClearAll() {
    startTransition(() => {
      for (const item of items) {
        for (const day of days) {
          setOptimisticEntry({ key: `${item.code}-${day}`, value: '' })
        }
      }
      clearFiveSSheetEntries(sheetId)
    })
  }

  function handleHolidayToggle(day: number) {
    if (!onToggleHoliday) return
    const weekend = isWeekend(year, month, day)
    if (weekend) {
      const opening = !optimisticWorkdays.includes(day)
      startTransition(() => {
        toggleOptimisticWorkday(day)
        if (!opening) {
          for (const item of items) {
            setOptimisticEntry({ key: `${item.code}-${day}`, value: '' })
          }
        }
        onToggleHoliday(day)
      })
      return
    }
    const adding = !optimisticHolidays.includes(day)
    startTransition(() => {
      toggleOptimisticHoliday(day)
      if (adding) {
        for (const item of items) {
          setOptimisticEntry({ key: `${item.code}-${day}`, value: '' })
        }
      }
      onToggleHoliday(day)
    })
  }

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="no-print flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2 shadow-sm">
        <span className="px-1 text-xs font-medium text-muted-foreground">입력할 표시 선택:</span>
        {FIVE_S_SYMBOLS.filter((s) => s !== '').map((symbol) => (
          <Button
            key={symbol}
            type="button"
            size="sm"
            variant={selectedSymbol === symbol ? 'default' : 'outline'}
            onClick={() => setSelectedSymbol(symbol)}
            className="h-8 gap-1.5 px-2.5"
          >
            <span className="text-sm font-semibold">{symbol}</span>
            <span className="text-xs">{SYMBOL_LABELS[symbol]}</span>
          </Button>
        ))}

        <div className="ml-auto flex items-center gap-2">
          {adminOpen && (
            <RangeFillPopover
              lastDay={days.length}
              todayDay={todayDay}
              isCurrentMonth={isCurrentMonth}
              description={`선택한 표시(${selectedSymbol})를 빈 칸에만 채웁니다. 휴무일·주말과 주기 외 날짜는 건너뜁니다.`}
              onFillRange={handleBulkFill}
              onFillUpToToday={isCurrentMonth ? () => handleBulkFill(1, todayDay) : undefined}
            />
          )}
          {canManage && (
            <Button type="button" size="sm" variant={editing ? 'default' : 'outline'} className="h-8 gap-1.5 px-2.5" onClick={() => setEditing(!editing)}>
              <PencilIcon className="size-3.5" />{editing ? '편집 완료' : '편집'}
            </Button>
          )}
          {canManage && onToggleHoliday && (
            <HolidayPickerPopover
              year={year}
              month={month}
              holidays={optimisticHolidays}
              workdays={optimisticWorkdays}
              onToggle={handleHolidayToggle}
            />
          )}

        {canManage && (
          <ClearSheetDialog
            title="이번 달 체크 내용을 모두 지울까요?"
            description={`${year}년 ${month}월 3정 5S Check Sheet에 입력된 모든 표시가 삭제됩니다. 이 작업은 되돌릴 수 없습니다.`}
            onConfirm={handleClearAll}
          />
        )}
        </div>
      </div>
      <p className="no-print px-1 text-xs text-muted-foreground">
        위에서 표시를 선택한 뒤 칸을 클릭하면 바로 입력됩니다. 같은 표시를 다시 클릭하면 지워집니다.
        {isCurrentMonth ? ' 오늘 채워야 하는데 비어 있는 칸은 노란색으로 표시됩니다.' : ''}
      </p>

      <div ref={scrollToTodayColumn} className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
        <table className="checksheet-table w-full border-collapse text-xs">
          <DayHead year={year} month={month} days={days} isDayOff={isDayOff} todayDay={isCurrentMonth ? todayDay : null} leading={
            <>
              <th rowSpan={2} className={cn(headCell, 'w-16')}>구분</th>
              <th rowSpan={2} className={cn(headCell, 'w-9')}>No</th>
              <th rowSpan={2} className={cn(headCell, 'min-w-72')}>점검 내용</th>
              <th rowSpan={2} className={cn(headCell, 'w-12')}>주기</th>
            </>
          } />
          <tbody>
            {categoriesOf(items).map((category) => {
              const rows = items.filter((item) => item.category === category)
              const span = rows.length + (editing ? 1 : 0)
              if (rows.length === 0) return editing ? addRow(category, true, 1) : null
              return [...rows.map((item, rowIdx) => (
                <tr key={item.code} className={cn(rowIdx === 0 && 'border-t-2 border-t-foreground/30')}>
                  {rowIdx === 0 && (
                    <td
                      rowSpan={span}
                      className="border-r border-b border-border bg-muted/60 p-1 text-center align-middle text-sm font-bold"
                    >
                      {category === '청소청결' ? <>청소<br />청결</> : category}
                    </td>
                  )}
                  <td className="border-r border-b border-border p-1 text-center text-muted-foreground">{item.no}</td>
                  <td className="border-r border-b border-border p-0">
                    <div className="flex items-center gap-1 pr-1">
                      <WrapInput aria-label={`${category} ${item.no}번 점검 내용`} value={item.content} readOnly={!editing} onCommit={(value) => handleItemFieldBlur(item, 'content', value)} />
                      {editing && isAdmin && <ItemDeleteButton compact onConfirm={() => startTransition(async () => { await deleteFiveSCheckItem(item.id, targetId) })} />}
                    </div>
                  </td>
                  <td className="border-r border-b border-border p-0 text-center">
                    {editing ? (
                      <CellSelect
                        aria-label={`${category} ${item.no}번 주기`}
                        value={item.cycle || '일'}
                        options={['일', '주', '월']}
                        onChange={(value) => {
                          handleItemFieldBlur(item, 'cycle', value)
                        }}
                      />
                    ) : <span className="font-semibold">{item.cycle || '일'}</span>}
                  </td>
                  {days.map((day) => {
                    const key = `${item.code}-${day}`
                    const value = optimisticEntries.get(key) ?? ''
                    const dayOff = isDayOff(day)

                    const hasNA = days.some(
                      (d) => optimisticEntries.get(`${item.code}-${d}`) === 'N/A'
                    )

                    const isNACell = value === 'N/A'
                    const missing =
                      isCurrentMonth &&
                      day === todayDay &&
                      !value &&
                      !hasNA &&
                      isDueOnDay(year, month, day, item.cycle || '일', isDayOff)

                    return (
                      <td
                        key={day}
                        title={value ? stampMap.get(key) || undefined : undefined}
                        onClick={() => {
                          if (hasNA && !isNACell) return
                          handleCellClick(item, day)
                        }}
                        className={cn(
                          'relative h-9 w-8 border-r border-b border-border p-0 text-center last:border-r-0',
                          dayOff && 'weekend-cell bg-muted-foreground/10',
                          canManage && !(hasNA && !isNACell) && 'cursor-pointer hover:bg-accent/30',
                          missing && 'missing-today',
                          // 해당 없음 항목: 줄을 긋고 다른 칸은 못 누르게 한다
                          hasNA && 'bg-muted after:pointer-events-none after:absolute after:inset-x-0 after:top-1/2 after:h-px after:bg-muted-foreground/50',
                          hasNA && !isNACell && 'cursor-not-allowed',
                        )}
                      >
                        {value && <span className={cn(isNACell && 'relative z-10 bg-muted px-0.5')}><CheckSymbol value={value} /></span>}
                      </td>
                    )
                  })}
                </tr>
              )), ...(editing ? [addRow(category, false, 0)] : [])]
            })}
            {editing && (
              <tr className="border-t-2 border-t-foreground/30 bg-primary/10">
                <td colSpan={4 + days.length} className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <PlusIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="text-sm font-bold">새 구분</span>
                    <Input value={newCategory.name} onChange={(e) => setNewCategory((c) => ({ ...c, name: e.target.value }))} placeholder="구분 이름 (예: 안전)" aria-label="새 구분 이름" className="h-9 w-40 border-primary/50 bg-background text-sm" />
                    <Input value={newCategory.content} onChange={(e) => setNewCategory((c) => ({ ...c, content: e.target.value }))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addCategory() }} placeholder="첫 점검 항목 내용" aria-label="새 구분의 첫 항목" className="h-9 min-w-0 flex-1 border-primary/50 bg-background text-sm sm:max-w-md" />
                    <Button type="button" className="h-9 shrink-0 px-3" onClick={addCategory} disabled={!newCategory.name.trim() || !newCategory.content.trim()}>구분 추가</Button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
