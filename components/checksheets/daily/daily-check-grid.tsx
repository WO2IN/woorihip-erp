'use client'

import { useEffect, useMemo, useOptimistic, useState, useTransition, type ReactNode } from 'react'
import { PencilIcon, PlusIcon } from 'lucide-react'
import { useSecretToggle } from '@/hooks/use-secret-toggle'
import { cn } from '@/lib/utils'
import { getDayRange, isDayOffDate, isWeekend, scheduledDaysForCycle, toggleDay } from '@/lib/date-utils'
import { isDueOnDay } from '@/lib/today-check'
import {
  upsertDailyCheckEntry,
  clearDailyCheckSheetEntries,
  toggleDailyCheckMark,
  fillDailyCheckSheet,
} from '@/app/actions/daily-check'
import { createDailyCheckItem, deleteDailyCheckItem, updateDailyCheckItem, updateEquipment } from '@/app/actions/equipment'
import { parseCheckCycle } from '@/lib/date-utils'
import { FilterSelect } from '@/components/shared/list-filters'
import { orgPeople } from '@/lib/organization'
import { CellSelect } from '@/components/shared/cell-select'
import { CHECK_METHODS, ITEM_CYCLES } from '@/lib/constants/check-catalog'
import { useAuth } from '@/components/auth/auth-context'
import { ItemDeleteButton } from '@/components/shared/item-delete-button'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatCheckStamp } from '@/lib/check-stamp'
import { HolidayPickerPopover } from '@/components/shared/holiday-picker-popover'
import { RangeFillPopover } from '@/components/shared/range-fill-popover'
import { ClearSheetDialog } from '@/components/shared/clear-sheet-dialog'
import { MarkName, WrapInput } from '@/components/checksheets/sheet-parts'
import { scrollToTodayColumn } from '@/components/checksheets/scroll-to-today'

interface DailyCheckItem {
  id: number
  itemNo: number
  content: string
  method: string | null
  cycle: string | null
  valueInput?: boolean
}

const CYCLE_TIMES = ['1회', '2회', '3회', '4회', '5회']

interface StaffInfo {
  name: string
  desc: string
  cycle: string
}

interface DailyCheckGridProps {
  sheetId: number
  equipmentId: number
  year: number
  month: number
  items: DailyCheckItem[]
  entries: { itemId: number; day: number; value: string | null; checkedBy?: string | null; checkedAt?: string | null }[]
  holidays?: number[]
  workdays?: number[]
  onToggleHoliday?: (day: number) => void
  inspector?: StaffInfo
  manager?: StaffInfo
  inspectorMarks?: number[]
  managerMarks?: number[]
  markLog?: { role: 'inspector' | 'manager'; day: number; name: string; at: string }[]
  canManage?: boolean
  /** 설비 사진 보기 / 편집 중에 대신 보이는 사진 교체 칸 */
  photoView?: ReactNode
  photoEdit?: ReactNode
}

export function DailyCheckGrid({
  sheetId,
  equipmentId,
  year,
  month,
  items,
  entries,
  holidays = [],
  workdays = [],
  onToggleHoliday,
  inspector,
  manager,
  inspectorMarks = [],
  managerMarks = [],
  markLog = [],
  canManage = false,
  photoView,
  photoEdit,
}: DailyCheckGridProps) {
  const days = getDayRange(year, month)
  const [, startTransition] = useTransition()
  const [adminOpen] = useSecretToggle()
  const isAdmin = useAuth().user?.role === 'admin'
  const [newItem, setNewItem] = useState('')
  const [editing, setEditing] = useState(false)
  const [organization, setOrganization] = useState<unknown>(null)

  useEffect(() => {
    if (!editing || organization) return
    void fetch('/api/organization', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => setOrganization(body?.data ?? null))
      .catch(() => undefined)
  }, [editing, organization])

  const [inspectorInfo, setInspectorInfo] = useState<StaffInfo>({
    name: inspector?.name ?? '',
    desc: inspector?.desc ?? '',
    cycle: inspector?.cycle || '1회/일',
  })
  const [managerInfo, setManagerInfo] = useState<StaffInfo>({
    name: manager?.name ?? '',
    desc: manager?.desc ?? '',
    cycle: manager?.cycle || '1회/주',
  })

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

  const entryMap = useMemo(
    () => new Map(entries.map((e) => [`${e.itemId}-${e.day}`, e.value ?? ''])),
    [entries],
  )
  const stampMap = new Map(
    entries.map((e) => [`${e.itemId}-${e.day}`, formatCheckStamp(e.checkedBy, e.checkedAt)]),
  )

  const [optimisticEntries, setOptimisticEntry] = useOptimistic(
    entryMap,
    (state, update: { key: string; value: string } | { bulk: { key: string; value: string }[] }) => {
      const next = new Map(state)
      if ('bulk' in update) {
        for (const row of update.bulk) next.set(row.key, row.value)
        return next
      }
      next.set(update.key, update.value)
      return next
    },
  )

  const [optimisticInspectorMarks, setOptimisticInspectorMarks] = useOptimistic(
    inspectorMarks,
    (state, update: { day: number; days?: number[] }) => {
      if (update.days) return update.days
      return toggleDay(state, update.day)
    },
  )
  const [optimisticManagerMarks, setOptimisticManagerMarks] = useOptimistic(
    managerMarks,
    (state, update: { day: number; days?: number[] }) => {
      if (update.days) return update.days
      return toggleDay(state, update.day)
    },
  )

  const today = useMemo(() => new Date(), [])
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month
  const todayDay = today.getDate()
  const selectedSymbol = 'O'

  /** 칸을 누르면 양호·주의·불량·지우기 중에서 고른다 */
  function setEntry(itemId: number, day: number, value: string) {
    if (!canManage) return
    startTransition(async () => {
      setOptimisticEntry({ key: `${itemId}-${day}`, value })
      await upsertDailyCheckEntry(sheetId, itemId, day, value)
    })
  }

  function addItem() {
    const content = newItem.trim()
    if (!content) return
    const itemNo = items.length > 0 ? Math.max(...items.map((item) => item.itemNo)) + 1 : 1
    setNewItem('')
    startTransition(async () => { await createDailyCheckItem(equipmentId, { itemNo, content }) })
  }

  function handleMarkClick(role: 'inspector' | 'manager', day: number) {
    if (!canManage) return
    startTransition(async () => {
      if (role === 'inspector') setOptimisticInspectorMarks({ day })
      else setOptimisticManagerMarks({ day })
      await toggleDailyCheckMark(sheetId, role, day)
    })
  }

  function handleBulkFill(fromDay: number, toDay: number) {
    if (!canManage) return
    const fillItems = items.filter((item) => !item.valueInput).map((item) => ({ id: item.id, cycle: item.cycle || '일' }))
    const inspectorDays = scheduledDaysForCycle(
      year,
      month,
      fromDay,
      toDay,
      inspectorInfo.cycle || '1회/일',
      isDayOff,
    )
    const managerDays = scheduledDaysForCycle(year, month, fromDay, toDay, managerInfo.cycle || '1회/주', isDayOff)
    const bulk: { key: string; value: string }[] = []
    for (const item of fillItems) {
      const scheduled = scheduledDaysForCycle(year, month, fromDay, toDay, item.cycle, isDayOff)
      for (const day of scheduled) {
        const key = `${item.id}-${day}`
        if (!optimisticEntries.get(key)) bulk.push({ key, value: selectedSymbol })
      }
    }
    startTransition(async () => {
      setOptimisticEntry({ bulk })
      setOptimisticInspectorMarks({
        day: 0,
        days: Array.from(new Set([...optimisticInspectorMarks, ...inspectorDays])).sort((a, b) => a - b),
      })
      setOptimisticManagerMarks({
        day: 0,
        days: Array.from(new Set([...optimisticManagerMarks, ...managerDays])).sort((a, b) => a - b),
      })
      await fillDailyCheckSheet(
        sheetId,
        year,
        month,
        fromDay,
        toDay,
        selectedSymbol,
        fillItems,
        inspectorInfo.cycle || '1회/일',
        managerInfo.cycle || '1회/주',
      )
    })
  }

  function handleClearAll() {
    startTransition(async () => {
      setOptimisticEntry({
        bulk: items.flatMap((item) => days.map((day) => ({ key: `${item.id}-${day}`, value: '' }))),
      })
      setOptimisticInspectorMarks({ day: 0, days: [] })
      setOptimisticManagerMarks({ day: 0, days: [] })
      await clearDailyCheckSheetEntries(sheetId)
    })
  }

  function handleHolidayToggle(day: number) {
    if (!onToggleHoliday) return
    const weekend = isWeekend(year, month, day)
    if (weekend) {
      const opening = !optimisticWorkdays.includes(day)
      startTransition(async () => {
        toggleOptimisticWorkday(day)
        if (!opening) {
          setOptimisticEntry({
            bulk: items.map((item) => ({ key: `${item.id}-${day}`, value: '' })),
          })
          setOptimisticInspectorMarks({
            day: 0,
            days: optimisticInspectorMarks.filter((d) => d !== day),
          })
          setOptimisticManagerMarks({
            day: 0,
            days: optimisticManagerMarks.filter((d) => d !== day),
          })
        }
        await onToggleHoliday(day)
      })
      return
    }
    const adding = !optimisticHolidays.includes(day)
    startTransition(async () => {
      toggleOptimisticHoliday(day)
      if (adding) {
        setOptimisticEntry({
          bulk: items.map((item) => ({ key: `${item.id}-${day}`, value: '' })),
        })
        setOptimisticInspectorMarks({
          day: 0,
          days: optimisticInspectorMarks.filter((d) => d !== day),
        })
        setOptimisticManagerMarks({
          day: 0,
          days: optimisticManagerMarks.filter((d) => d !== day),
        })
      }
      await onToggleHoliday(day)
    })
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
        점검항목이 없습니다. 설비 관리 페이지에서 점검항목을 먼저 등록하세요.
      </div>
    )
  }

  function staffOptions(current: string) {
    const names = orgPeople(organization).map((person) => person.display)
    return ['', ...(current && !names.includes(current) ? [current] : []), ...names]
  }

  function changeStaffName(role: 'inspector' | 'manager', name: string) {
    const info = role === 'inspector' ? inspectorInfo : managerInfo
    ;(role === 'inspector' ? setInspectorInfo : setManagerInfo)({ ...info, name })
    updateEquipment(equipmentId, { [role === 'inspector' ? 'inspectorName' : 'managerName']: name })
  }

  function changeCycle(role: 'inspector' | 'manager', change: { times?: number; unit?: string }) {
    const info = role === 'inspector' ? inspectorInfo : managerInfo
    const now = parseCheckCycle(info.cycle)
    const cycle = `${change.times ?? now.times}회/${change.unit ?? now.unit}`
    ;(role === 'inspector' ? setInspectorInfo : setManagerInfo)({ ...info, cycle })
    updateEquipment(equipmentId, { [role === 'inspector' ? 'inspectorCycle' : 'managerCycle']: cycle })
  }

  const staff = [
    { role: 'inspector' as const, label: '점검자', info: inspectorInfo, cycle: inspectorInfo.cycle || '1회/일', marks: optimisticInspectorMarks },
    { role: 'manager' as const, label: '관리자', info: managerInfo, cycle: managerInfo.cycle || '1회/주', marks: optimisticManagerMarks },
  ]

  return (
    <div className="flex flex-col gap-4">
      {editing ? photoEdit : photoView}
      {/* 2. 점검표: 칸을 눌러 입력 */}
      <div className="no-print rounded-xl border border-foreground/25 bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
          <h2 className="text-sm font-bold">{month}월 점검표</h2>
          <span className="text-xs text-muted-foreground">빈 칸을 누르면 <b>○ 양호</b>가 바로 들어가고, 값이 있는 칸을 누르면 <b>주의 · 불량 · 지우기</b>를 고를 수 있습니다. 점검자·관리자 줄을 누르면 서명됩니다.</span>
          <div className="ml-auto flex items-center gap-2">
            {adminOpen && (
              <RangeFillPopover
                lastDay={days.length}
                todayDay={todayDay}
                isCurrentMonth={isCurrentMonth}
                description="양호(○)를 빈 칸에만 채웁니다. 항목·점검자·관리자 주기에 맞춰 날짜를 넣고, 휴무일·주말은 건너뜁니다."
                onFillRange={handleBulkFill}
                onFillUpToToday={isCurrentMonth ? () => handleBulkFill(1, todayDay) : undefined}
              />
            )}
            {canManage && onToggleHoliday && (
              <HolidayPickerPopover year={year} month={month} holidays={optimisticHolidays} workdays={optimisticWorkdays} onToggle={handleHolidayToggle} />
            )}
            {canManage && (
              <Button type="button" size="sm" variant={editing ? 'default' : 'outline'} className="h-8 gap-1.5 px-2.5" onClick={() => setEditing(!editing)}>
                <PencilIcon className="size-3.5" />{editing ? '편집 완료' : '편집'}
              </Button>
            )}
            {canManage && (
              <ClearSheetDialog
                title="이번 달 점검 내용을 모두 지울까요?"
                description={`${year}년 ${month}월 일상점검 체크시트에 입력된 모든 표시와 점검자·관리자 서명이 삭제됩니다. 이 작업은 되돌릴 수 없습니다.`}
                onConfirm={handleClearAll}
              />
            )}
          </div>
        </div>
        <div ref={scrollToTodayColumn} className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-foreground/25 bg-muted/60">
                <th className="w-10 py-2 text-center font-semibold">No</th>
                <th className="min-w-56 py-2 text-left font-semibold">점검 부위</th>
                <th className="w-36 py-2 text-center font-semibold">방법 · 주기</th>
                {days.map((day) => {
                  const today = isCurrentMonth && day === todayDay
                  return (
                    <th key={day} className={cn('w-8 min-w-8 border-l border-foreground/15 px-0 py-1.5 text-center leading-tight', isDayOff(day) && 'bg-muted-foreground/10 text-muted-foreground', today && 'today-col')}>
                      <span className="block text-xs font-bold">{day}</span>
                      <span className="block text-[10px] font-normal text-muted-foreground">{['일', '월', '화', '수', '목', '금', '토'][new Date(year, month - 1, day).getDay()]}</span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-foreground/15 last:border-b-0">
                  <td className="text-center text-muted-foreground">{item.itemNo}</td>
                  <td className={cn('break-keep font-medium', editing ? 'p-0' : 'py-2 pr-3')}>
                    {editing ? (
                      <div className="flex items-center gap-1 pr-1">
                        <WrapInput aria-label={`${item.itemNo}번 점검 부위`} value={item.content} readOnly={false} onCommit={(value) => value.trim() && updateDailyCheckItem(item.id, equipmentId, { content: value.trim() })} />
                        {isAdmin && <ItemDeleteButton compact onConfirm={() => deleteDailyCheckItem(item.id, equipmentId)} />}
                      </div>
                    ) : item.content}
                  </td>
                  <td className="whitespace-nowrap text-center text-xs text-muted-foreground">
                    {editing ? <MethodCycle item={item} equipmentId={equipmentId} /> : <>{item.method || '육안'} · {item.cycle || '일'}</>}
                  </td>
                  {days.map((day) => {
                    const value = optimisticEntries.get(`${item.id}-${day}`) ?? ''
                    const off = isDayOff(day)
                    const due = !off && isDueOnDay(year, month, day, item.cycle || '일', isDayOff)
                    const late = due && !value && (isCurrentMonth ? day < todayDay : true)
                    const missingToday = due && !value && isCurrentMonth && day === todayDay
                    return (
                      <td
                        key={day}
                        title={value ? stampMap.get(`${item.id}-${day}`) || undefined : undefined}
                        className={cn('h-10 border-l border-foreground/15 p-0 text-center', off && 'bg-muted-foreground/10', missingToday && 'missing-today')}
                      >
                        {item.valueInput ? (
                          <ValueInput key={value} enabled={canManage} value={value} onCommit={(next) => setEntry(item.id, day, next)} />
                        ) : (<>
                        <EntryPicker enabled={canManage} value={value} onPick={(next) => setEntry(item.id, day, next)}>
                        <span className={cn('mx-auto flex size-5 items-center justify-center rounded-full text-[11px] font-black text-white', value === 'O' && 'bg-emerald-500', value === '△' && 'bg-amber-500', value === 'X' && 'bg-red-600', !value && late && 'border border-dashed border-red-300')}>
                          {value === '△' ? '!' : value === 'X' ? '✕' : value === 'O' ? '✓' : ''}
                        </span>
                        </EntryPicker>
                        </>)}
                      </td>
                    )
                  })}
                </tr>
              ))}
              {editing && (
                <tr className="border-t-2 border-primary/40 bg-primary/10">
                  <td colSpan={3} className="px-2 py-2.5">
                    <div className="flex items-center gap-2">
                      <PlusIcon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                      <Input value={newItem} onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addItem() }} placeholder="새 점검 항목 내용" aria-label="새 점검 항목" className="h-10 min-w-0 flex-1 border-primary/50 bg-background text-sm" />
                      <Button type="button" className="h-10 shrink-0 px-4" onClick={addItem} disabled={!newItem.trim()}>+ 추가</Button>
                    </div>
                  </td>
                  <td colSpan={days.length} />
                </tr>
              )}
              {staff.map((row) => (
                <tr key={row.role} className="border-t-2 border-foreground/25 bg-muted/30">
                  <td />
                  <td className="py-2 font-semibold">
                    {row.label}{' '}
                    {editing ? (
                      <span className="ml-1 inline-block w-44 align-middle">
                        <FilterSelect compact search label={row.label} value={row.info.name} options={staffOptions(row.info.name)} format={(value) => value || '미지정'} onChange={(value) => changeStaffName(row.role, value)} />
                      </span>
                    ) : <span className="font-normal text-muted-foreground">{row.info.name}</span>}
                  </td>
                  <td className="text-center text-xs text-muted-foreground">
                    {editing ? (
                      <div className="flex items-center justify-center">
                        <div className="w-11"><CellSelect aria-label={`${row.label} 횟수`} value={`${parseCheckCycle(row.cycle).times}회`} options={CYCLE_TIMES} onChange={(value) => changeCycle(row.role, { times: parseInt(value) })} /></div>
                        <span>/</span>
                        <div className="w-9"><CellSelect aria-label={`${row.label} 단위`} value={parseCheckCycle(row.cycle).unit} options={ITEM_CYCLES} onChange={(value) => changeCycle(row.role, { unit: value })} /></div>
                      </div>
                    ) : row.cycle}
                  </td>
                  {days.map((day) => {
                    const marked = row.marks.includes(day)
                    const due = isDueOnDay(year, month, day, row.cycle, isDayOff)
                    const missingToday = due && !marked && isCurrentMonth && day === todayDay
                    const log = marked ? markLog.find((entry) => entry.role === row.role && entry.day === day) : undefined
                    return (
                      <td
                        key={day}
                        title={marked ? formatCheckStamp(log?.name || row.info.name, log?.at) : undefined}
                        onClick={() => handleMarkClick(row.role, day)}
                        className={cn('h-10 border-l border-foreground/15 p-0 text-center', isDayOff(day) && 'bg-muted-foreground/10', canManage && 'cursor-pointer hover:bg-accent/60', missingToday && 'missing-today')}
                      >
                        {marked && <MarkName name={log?.name || row.info.name || '✓'} />}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-foreground/25 px-4 py-2 text-xs text-muted-foreground">
          <span><i className="mr-1 inline-block size-3 rounded-full bg-emerald-500 align-middle" />양호</span>
          <span><i className="mr-1 inline-block size-3 rounded-full bg-amber-500 align-middle" />주의</span>
          <span><i className="mr-1 inline-block size-3 rounded-full bg-red-600 align-middle" />불량</span>
          <span><i className="mr-1 inline-block size-3 rounded-full border border-dashed border-red-300 align-middle" />점검했어야 하는데 비어 있음</span>
          {isCurrentMonth && <span><i className="mr-1 inline-block size-3 bg-amber-200 align-middle" />오늘 입력할 칸</span>}
        </p>
      </div>
    </div>
  )
}

const ENTRY_CHOICES = [
  { value: 'O', label: '양호', symbol: '✓', className: 'bg-emerald-500' },
  { value: '△', label: '주의', symbol: '!', className: 'bg-amber-500' },
  { value: 'X', label: '불량', symbol: '✕', className: 'bg-red-600' },
]

/** 점검 칸: 누르면 양호·주의·불량·지우기 버튼이 뜬다 */
function EntryPicker({ enabled, value, onPick, children }: { enabled: boolean; value: string; onPick: (value: string) => void; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  if (!enabled) return <>{children}</>
  // 빈 칸은 누르는 즉시 양호. 값이 있을 때만 고르는 창을 연다.
  if (!value) return <button type="button" onClick={() => onPick('O')} className="flex h-10 w-full cursor-pointer items-center justify-center hover:bg-accent/60">{children}</button>
  const pick = (next: string) => { setOpen(false); onPick(next === value ? '' : next) }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<button type="button" className="flex h-10 w-full cursor-pointer items-center justify-center hover:bg-accent/60" />}>{children}</PopoverTrigger>
      <PopoverContent className="w-auto flex-row items-center gap-1 p-1.5">
        {ENTRY_CHOICES.map((choice) => (
          <button key={choice.value} type="button" onClick={() => pick(choice.value)} className={cn('flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold hover:bg-accent', value === choice.value && 'bg-accent')}>
            <span className={cn('flex size-5 items-center justify-center rounded-full text-[11px] font-black text-white', choice.className)}>{choice.symbol}</span>{choice.label}
          </button>
        ))}
        {value && <button type="button" onClick={() => pick('')} className="rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent">지우기</button>}
      </PopoverContent>
    </Popover>
  )
}

/** 수치·글자를 직접 적는 칸 (항목 편집에서 '값 입력'을 켠 항목). 칸 밖을 누르거나 Enter 를 치면 저장된다 */
function ValueInput({ enabled, value, onCommit }: { enabled: boolean; value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  if (!enabled) return <span className="text-[11px] font-bold tabular-nums">{value}</span>
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { if (draft.trim() !== value) onCommit(draft.trim()) }}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }}
      aria-label="점검 값"
      className="h-10 w-full min-w-0 bg-transparent px-0 text-center text-[11px] font-bold tabular-nums outline-none focus:bg-accent/60"
    />
  )
}

/** 점검방법 · 주기를 목록에서 고른다 */
function MethodCycle({ item, equipmentId }: { item: DailyCheckItem; equipmentId: number }) {
  const [method, setMethod] = useState(item.method || '육안')
  const [cycle, setCycle] = useState(item.cycle || '일')
  const [valueInput, setValueInput] = useState(!!item.valueInput)
  const commit = (field: 'method' | 'cycle', value: string) => updateDailyCheckItem(item.id, equipmentId, { [field]: value })
  return (
    <div className="flex items-center justify-center">
      <div className="w-14"><CellSelect aria-label={`${item.itemNo}번 점검방법`} value={method} options={CHECK_METHODS} onChange={(value) => { setMethod(value); commit('method', value) }} /></div>
      <span>·</span>
      <div className="w-8"><CellSelect aria-label={`${item.itemNo}번 주기`} value={cycle} options={ITEM_CYCLES} onChange={(value) => { setCycle(value); commit('cycle', value) }} /></div>
      <button
        type="button"
        aria-pressed={valueInput}
        title="켜면 ✓ 대신 값을 직접 적습니다"
        onClick={() => { setValueInput(!valueInput); updateDailyCheckItem(item.id, equipmentId, { valueInput: !valueInput }) }}
        className={cn('ml-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium', valueInput ? 'border-primary bg-primary/10 text-primary' : 'border-input text-muted-foreground')}
      >값</button>
    </div>
  )
}
