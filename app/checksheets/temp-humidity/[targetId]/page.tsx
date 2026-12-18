import {
  getOrCreateTempHumiditySheet,
  getTempHumidityEntries,
  getTempHumidityIssues,
  updateTempHumiditySheetFields,
  getTempHumidityTargetById,
  updateTempHumidityTarget,
  toggleTempHumidityHoliday,
} from '@/app/actions/temp-humidity'
import { ChecksheetBackLink } from '@/components/checksheets/checksheet-back-link'
import { PageHeader } from '@/components/shared/page-header'
import { NextCheckLink } from '@/components/checksheets/next-check-link'
import { YearMonthPicker } from '@/components/shared/year-month-picker'
import { FloatingHeaderBar } from '@/components/shared/floating-header-bar'
import { SheetHead } from '@/components/checksheets/sheet-parts'
import { TempHumidityPrintSheet } from '@/components/checksheets/temp-humidity/temp-humidity-print-sheet'
import { RemarksField } from '@/components/shared/remarks-field'
import { PrintButton } from '@/components/shared/print-button'
import { TempHumidityTable } from '@/components/checksheets/temp-humidity/temp-humidity-table'
import { TempHumidityChart } from '@/components/checksheets/temp-humidity/temp-humidity-chart'
import { TempHumidityIssueDialog } from '@/components/checksheets/temp-humidity/temp-humidity-issue-dialog'
import { currentYearMonth } from '@/lib/date-utils'
import { notFound } from 'next/navigation'
import { canManageChecksheets, canUseFloor, currentActor } from '@/lib/check-access'
import { SheetHeaderEditor } from '@/components/shared/sheet-header-editor'

export default async function TempHumidityPage({
  params,
  searchParams,
}: {
  params: Promise<{ targetId: string }>
  searchParams: Promise<{ year?: string; month?: string }>
}) {
  const { targetId } = await params
  const tId = Number(targetId)
  const target = await getTempHumidityTargetById(tId)
  if (!target) notFound()
  const actor = await currentActor()
  const canManage = canManageChecksheets(actor) && canUseFloor(actor, target.floor, target.name)

  const sp = await searchParams
  const { year: curYear, month: curMonth } = currentYearMonth()
  const year = sp.year ? Number(sp.year) : curYear
  const month = sp.month ? Number(sp.month) : curMonth

  const sheet = await getOrCreateTempHumiditySheet(tId, year, month)
  const entries = await getTempHumidityEntries(sheet.id)
  const issues = await getTempHumidityIssues(sheet.id)
  const placeName = target.floor && !String(target.name).includes(`${target.floor}층`) ? `${target.floor}층 ${target.name}` : target.name
  const holidays: number[] = sheet.holidays ?? []

  const tempLower = target.tempLower ?? 10
  const tempUpper = target.tempUpper ?? 30
  const humidityLower = target.humidityLower ?? 0
  const humidityUpper = target.humidityUpper ?? 60
  const limits = { temperature: { lower: tempLower, upper: tempUpper }, humidity: { lower: humidityLower, upper: humidityUpper } }
  const limitsLabel = `관리기준: 온도 ${tempLower}~${tempUpper}℃ (LCL ${tempLower} / UCL ${tempUpper}) · 습도 ${humidityLower}~${humidityUpper}% (LCL ${humidityLower} / UCL ${humidityUpper})`

  async function saveApproval(fields: { writer?: string; reviewer?: string; approver?: string }) {
    'use server'
    await updateTempHumiditySheetFields(sheet.id, fields)
  }

  async function saveRemarks(value: string) {
    'use server'
    await updateTempHumiditySheetFields(sheet.id, { remarks: value })
  }

  async function toggleHoliday(day: number) {
    'use server'
    await toggleTempHumidityHoliday(sheet.id, day)
  }

  return (
    <div className="checksheet-page min-h-dvh">
      <main className="print-page checksheet-print-page mx-auto flex w-full max-w-[1500px] flex-col gap-5 p-4 sm:p-6 print:max-w-none print:gap-1 print:p-0">
        <PageHeader
          className="no-print"
          tone="amber"
          icon="thermometer"
          eyebrow="온/습도 · 일일 점검"
          title={target.name}
          description={`${year}년 ${month}월 · ${target.department || '부서 미지정'} · ${target.manager || '담당자 미지정'}`}
          leading={<ChecksheetBackLink floor={target.floor} name={target.name} tab="temp" />}
          actions={
            <>
              <YearMonthPicker year={year} month={month} />
              <PrintButton />
              <NextCheckLink kind="temp" id={tId} floor={target.floor} name={target.name} />
            </>
          }
        />
        <FloatingHeaderBar
          left={<ChecksheetBackLink floor={target.floor} name={target.name} tab="temp" />}
          right={<YearMonthPicker year={year} month={month} />}
        />
        {!canManage && (
          <p className="no-print text-sm text-muted-foreground">
            {actor?.role === 'viewer' ? '일반 계정은 점검 기록을 보기만 할 수 있습니다.' : '이 층 점검은 조회만 가능합니다.'}
          </p>
        )}

        <SheetHead
          title={`${year}년 ${month}월 온/습도 체크시트`}
          editor={canManage && (
            <SheetHeaderEditor
              id={tId}
              name={target.name}
              floor={target.floor || ''}
              department={target.department || ''}
              manager={target.manager || ''}
              updateAction={updateTempHumidityTarget}
              numberFields={[
                { key: 'tempLower', label: '온도 하한선(LCL, ℃)', defaultValue: target.tempLower ?? 10 },
                { key: 'tempUpper', label: '온도 상한선(UCL, ℃)', defaultValue: target.tempUpper ?? 30 },
                { key: 'humidityLower', label: '습도 하한선(LCL, %)', defaultValue: target.humidityLower ?? 0 },
                { key: 'humidityUpper', label: '습도 상한선(UCL, %)', defaultValue: target.humidityUpper ?? 60 },
              ]}
            />
          )}
          sub={`${target.name} · ${target.department || '부서 미지정'} · 담당 ${target.manager || '미지정'}`}
          note={limitsLabel}
          approval={sheet}
          onSaveApproval={saveApproval}
          readOnly={!canManage}
        />

        <div className="no-print flex flex-col gap-4">
          <TempHumidityChart
            year={year}
            month={month}
            entries={entries}
            limits={limits}
            action={
              <TempHumidityIssueDialog
                key={sheet.id}
                sheetId={sheet.id}
                placeName={placeName}
                year={year}
                month={month}
                entries={entries}
                issues={issues}
                tempLower={tempLower}
                tempUpper={tempUpper}
                humidityLower={humidityLower}
                humidityUpper={humidityUpper}
                canManage={canManage}
              />
            }
          />
          <TempHumidityTable
            sheetId={sheet.id}
            year={year}
            month={month}
            entries={entries}
            manager={target.manager || ''}
            limits={limits}
            holidays={holidays}
            workdays={sheet.workdays ?? []}
            onToggleHoliday={canManage ? toggleHoliday : undefined}
            canManage={canManage}
          />
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <RemarksField defaultValue={sheet.remarks ?? ''} onSave={saveRemarks} readOnly={!canManage} />
          </div>
        </div>

        {/* 인쇄할 때만 나오는 양식 */}
        <TempHumidityPrintSheet
          year={year}
          month={month}
          target={{ name: target.name, department: target.department ?? '', manager: target.manager ?? '' }}
          approval={sheet}
          entries={entries}
          holidays={holidays}
          workdays={sheet.workdays ?? []}
          remarks={sheet.remarks ?? ''}
          {...limits}
        />
      </main>
    </div>
  )
}
