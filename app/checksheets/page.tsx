import { getEquipmentList } from '@/app/actions/equipment'
import { getFiveSTargets } from '@/app/actions/five-s'
import { getTempHumidityTargets } from '@/app/actions/temp-humidity'
import { getTodayCheckStatuses } from '@/app/actions/today-status'
import { FloorHome } from '@/components/checksheets/floor-home'
import { FLOOR_OPTIONS, detectFloor } from '@/lib/floor'
import { lineName } from '@/lib/production-lines'
import { currentActor } from '@/lib/check-access'
import { currentYearMonth } from '@/lib/date-utils'
import { recordFloor, recordLineId, type ProcessCheckRecord, type ProcessTemplate } from '@/lib/process-checklist'
import { readHiddenProcessLines, readProcessChecks, readProcessTemplates } from '@/lib/storage'
import { todayStatusLabel, uncheckedDaysLabel, type TodayStatus } from '@/lib/today-check'

const TAB_TO_CARD_TITLE: Record<string, string> = {
  process: '공정 점검',
  daily: '설비 일상점검',
  '5s': '3정 5S',
  temp: '온/습도',
  liquid: '액분석',
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ floor?: string; tab?: string; m?: string }> }) {
  const { floor: rawFloor, tab: rawTab, m } = await searchParams
  const initialTabTitle = rawTab ? TAB_TO_CARD_TITLE[rawTab] : undefined
  const actor = await currentActor()
  const home = actor?.floor && actor.role !== 'admin' ? String(actor.floor) : null
  const requestedFloor =
    rawFloor === '미지정' || FLOOR_OPTIONS.some((option) => option.value === rawFloor)
      ? rawFloor
      : null
  const selectedFloor = requestedFloor ?? home ?? FLOOR_OPTIONS[0].value
  const { year, month } = currentYearMonth()
  const todayDate = `${year}-${String(month).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
  const [list, fiveSTargets, tempHumidityTargets, today, processTemplates, processChecks, hiddenLines] = await Promise.all([
    getEquipmentList(),
    getFiveSTargets(),
    getTempHumidityTargets(),
    getTodayCheckStatuses(),
    readProcessTemplates(),
    readProcessChecks(),
    readHiddenProcessLines(),
  ])
  const hidden = new Set(hiddenLines)
  const processLines = processTemplates.filter((template) => !hidden.has(template.id))
  // 공정 점검은 점검표(라인)마다 따로 본다. 같은 층의 다른 점검표를 썼다고 완료가 되지 않는다.
  const lineCovered = (template: ProcessTemplate) => processChecks.some(
    (record: ProcessCheckRecord) =>
      record.writtenDate === todayDate &&
      String(recordFloor(record)) === String(template.floor) &&
      recordLineId(record) === template.id,
  )
  // 공정 점검은 그 품목을 생산한 날만 한다. 오늘 점검한 라인만 '오늘 완료'로 보이고, 안 한 라인은 아무 표시도 하지 않는다.
  const processStatusOf = (template: ProcessTemplate) =>
    lineCovered(template) ? statusOf('done') : { status: 'off' as TodayStatus, statusLabel: '' }
  const statusOf = (status: TodayStatus | undefined) => {
    const value = status ?? 'off'
    return { status: value, statusLabel: todayStatusLabel(value, today.weekend) }
  }

  const matchesFloor = (item: { floor?: string | null; name: string }, floor: string) =>
    detectFloor(item.floor, item.name) === floor

  const hasUnassigned =
    selectedFloor === '미지정' ||
    [...list, ...fiveSTargets, ...tempHumidityTargets].some((item) => detectFloor(item.floor, item.name) === '미지정')
  const floorChoices = [
    ...FLOOR_OPTIONS.map((option) => ({ floor: option.value, label: option.label })),
    ...(hasUnassigned ? [{ floor: '미지정', label: '층 미지정' }] : []),
  ]

  const visibleChoices = floorChoices

  const floorStats = visibleChoices.map((option) => {
    const fiveSItems = fiveSTargets.filter((item) => matchesFloor(item, option.floor))
    const dailyItems = list.filter((item) => matchesFloor(item, option.floor))
    const tempItems = tempHumidityTargets.filter((item) => matchesFloor(item, option.floor))
    const processItems = processLines.filter((item) => String(item.floor) === option.floor)
    const missing =
      fiveSItems.filter((item) => today.fiveS[item.id] === 'missing').length +
      dailyItems.filter((item) => today.daily[item.id] === 'missing').length +
      tempItems.filter((item) => today.temp[item.id] === 'missing').length
    return {
      floor: option.floor,
      label: option.label,
      fiveS: fiveSItems.length,
      daily: dailyItems.length,
      tempHumidity: tempItems.length,
      process: processItems.length,
      total: fiveSItems.length + dailyItems.length + tempItems.length + processItems.length,
      missing,
    }
  })

  const filteredList = selectedFloor ? list.filter((item) => matchesFloor(item, selectedFloor)) : []
  const filteredFiveSTargets = selectedFloor
    ? fiveSTargets.filter((item) => matchesFloor(item, selectedFloor))
    : []
  const filteredTempHumidityTargets = selectedFloor
    ? tempHumidityTargets.filter((item) => matchesFloor(item, selectedFloor))
    : []
  const filteredProcessLines = selectedFloor
    ? processLines.filter((item) => String(item.floor) === selectedFloor)
    : []

  const summaryCards = [
    {
      href: `/checksheets/5s?floor=${encodeURIComponent(selectedFloor ?? '')}`,
      title: '3정 5S',
      description: '정리·정돈·청소·표준화 점검',
      count: filteredFiveSTargets.length,
      icon: 'clipboard' as const,
      tone: 'sky' as const,
      items: filteredFiveSTargets.map((target) => ({
        id: target.id,
        name: target.name,
        meta: `${target.department || ''}`.trim() || undefined,
        inspector: target.manager || undefined,
        href: `/checksheets/5s/${target.id}`,
        gap: uncheckedDaysLabel(today.gaps.fiveS[target.id] ?? []),
        ...statusOf(today.fiveS[target.id]),
      })),
    },
    {
      href: `/checksheets/daily?floor=${encodeURIComponent(selectedFloor ?? '')}`,
      title: '설비 일상점검',
      description: '설비별 일상 점검 항목과 기록',
      count: filteredList.length,
      icon: 'wrench' as const,
      tone: 'amber' as const,
      items: filteredList.map((equipment) => ({
        id: equipment.id,
        name: equipment.name,
        meta: equipment.department || undefined,
        inspector: equipment.inspectorName || undefined,
        href: `/checksheets/daily/${equipment.id}`,
        gap: uncheckedDaysLabel(today.gaps.daily[equipment.id] ?? []),
        ...statusOf(today.daily[equipment.id]),
      })),
    },
    {
      href: `/checksheets/temp-humidity?floor=${encodeURIComponent(selectedFloor ?? '')}`,
      title: '온/습도',
      description: '온도·습도 측정 기록과 추이',
      count: filteredTempHumidityTargets.length,
      icon: 'thermometer' as const,
      tone: 'violet' as const,
      items: filteredTempHumidityTargets.map((target) => ({
        id: target.id,
        name: target.name,
        meta: target.department || undefined,
        inspector: target.manager || undefined,
        href: `/checksheets/temp-humidity/${target.id}`,
        gap: uncheckedDaysLabel(today.gaps.temp[target.id] ?? []),
        ...statusOf(today.temp[target.id]),
      })),
    },
    {
      href: `/process-check?floor=${encodeURIComponent(selectedFloor ?? '')}`,
      title: '공정 점검',
      description: '라인별 공정 조건 점검 기록',
      count: filteredProcessLines.length,
      icon: 'factory' as const,
      tone: 'emerald' as const,
      missingCount: 0,
      // 라인 순서대로 묶는다. 라인을 정하지 않은 점검표는 맨 뒤.
      items: [...filteredProcessLines]
        .sort((a, b) => a.floor - b.floor || (a.lineNo ?? 99) - (b.lineNo ?? 99))
        .map((template) => ({
          id: template.id,
          // 층을 고르지 않고 모두 볼 때는 층이 섞이므로 '1층 5·6 라인' 처럼 층을 붙인다.
          group: `${selectedFloor ? '' : `${template.floor}층 `}${lineName(template.floor, template.lineNo) || '라인 미지정'}`,
          name: template.name,
          meta: template.department?.trim() || undefined,
          inspector: template.inspector?.trim() || undefined,
          href: `/process-check?floor=${template.floor}&line=${encodeURIComponent(template.id)}`,
          ...processStatusOf(template),
        })),
    },
  ]

  return (
    <div className="min-h-dvh">
      <FloorHome
        key={`${selectedFloor}-${initialTabTitle ?? ''}`}
        selectedFloor={selectedFloor}
        floorStats={floorStats}
        cards={summaryCards}
        year={year}
        month={month}
        todayLabel={`${today.month}월 ${today.day}일`}
        initialTabTitle={initialTabTitle}
        phone={m === '1'}
      />
    </div>
  )
}
