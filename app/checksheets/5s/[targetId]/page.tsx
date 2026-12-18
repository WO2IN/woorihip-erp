import {
  getOrCreateFiveSSheet,
  getFiveSEntries,
  getFiveSCheckItems,
  updateFiveSSheetFields,
  getFiveSTargetById,
  updateFiveSTarget,
  toggleFiveSHoliday,
} from '@/app/actions/five-s'
import { ChecksheetBackLink } from '@/components/checksheets/checksheet-back-link'
import { PageHeader } from '@/components/shared/page-header'
import { NextCheckLink } from '@/components/checksheets/next-check-link'
import { YearMonthPicker } from '@/components/shared/year-month-picker'
import { FloatingHeaderBar } from '@/components/shared/floating-header-bar'
import { SheetHead } from '@/components/checksheets/sheet-parts'
import { FiveSPrintSheet } from '@/components/checksheets/five-s/five-s-print-sheet'
import { RemarksField } from '@/components/shared/remarks-field'
import { PrintButton } from '@/components/shared/print-button'
import { FiveSGrid } from '@/components/checksheets/five-s/five-s-grid'
import { currentYearMonth } from '@/lib/date-utils'
import { notFound } from 'next/navigation'
import { canManageChecksheets, canUseFloor, currentActor } from '@/lib/check-access'
import { SheetHeaderEditor } from '@/components/shared/sheet-header-editor'

export default async function FiveSPage({
  params,
  searchParams,
}: {
  params: Promise<{ targetId: string }>
  searchParams: Promise<{ year?: string; month?: string }>
}) {
  const { targetId } = await params
  const tId = Number(targetId)
  const target = await getFiveSTargetById(tId)
  if (!target) notFound()
  const actor = await currentActor()
  const canManage = canManageChecksheets(actor) && canUseFloor(actor, target.floor, target.name)

  const sp = await searchParams
  const { year: curYear, month: curMonth } = currentYearMonth()
  const year = sp.year ? Number(sp.year) : curYear
  const month = sp.month ? Number(sp.month) : curMonth

  const sheet = await getOrCreateFiveSSheet(tId, year, month)
  const [entries, items] = await Promise.all([getFiveSEntries(sheet.id), getFiveSCheckItems(tId)])
  const holidays: number[] = sheet.holidays ?? []

  async function saveApproval(fields: { writer?: string; reviewer?: string; approver?: string }) {
    'use server'
    await updateFiveSSheetFields(sheet.id, fields)
  }

  async function saveRemarks(value: string) {
    'use server'
    await updateFiveSSheetFields(sheet.id, { remarks: value })
  }

  async function toggleHoliday(day: number) {
    'use server'
    await toggleFiveSHoliday(sheet.id, day)
  }

  return (
    <div className="checksheet-page min-h-dvh">
      <main className="print-page checksheet-print-page mx-auto flex w-full max-w-[1500px] flex-col gap-5 p-4 sm:p-6 print:max-w-none print:gap-1 print:p-0">
        <PageHeader
          className="no-print"
          tone="amber"
          icon="clipboard"
          eyebrow="3정 5S · 일일 점검"
          title={target.name}
          description={`${year}년 ${month}월 · ${target.department || '부서 미지정'} · ${target.manager || '담당자 미지정'}`}
          leading={<ChecksheetBackLink floor={target.floor} name={target.name} tab="5s" />}
          actions={
            <>
              <YearMonthPicker year={year} month={month} />
              <PrintButton />
              <NextCheckLink kind="fiveS" id={tId} floor={target.floor} name={target.name} />
            </>
          }
        />
        <FloatingHeaderBar
          left={<ChecksheetBackLink floor={target.floor} name={target.name} tab="5s" />}
          right={<YearMonthPicker year={year} month={month} />}
        />
        {!canManage && (
          <p className="no-print text-sm text-muted-foreground">
            {actor?.role === 'viewer' ? '일반 계정은 점검 기록을 보기만 할 수 있습니다.' : '이 층 점검은 조회만 가능합니다.'}
          </p>
        )}

        <SheetHead
          title={`${year}년 ${month}월 3정 5S 체크시트`}
          editor={canManage && (
            <SheetHeaderEditor
              id={tId}
              name={target.name}
              floor={target.floor || ''}
              department={target.department || ''}
              manager={target.manager || ''}
              updateAction={updateFiveSTarget}
            />
          )}
          sub={`${target.name} · ${target.department || '부서 미지정'} · 담당 ${target.manager || '미지정'}`}
          approval={sheet}
          onSaveApproval={saveApproval}
          readOnly={!canManage}
        />

        <div className="no-print contents">
        <FiveSGrid
          sheetId={sheet.id}
          targetId={tId}
          year={year}
          month={month}
          items={items}
          entries={entries}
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
        <FiveSPrintSheet
          year={year}
          month={month}
          target={{ name: target.name, department: target.department ?? '', manager: target.manager ?? '' }}
          approval={sheet}
          items={items}
          entries={entries}
          holidays={holidays}
          workdays={sheet.workdays ?? []}
          remarks={sheet.remarks ?? ''}
        />
      </main>
    </div>
  )
}
