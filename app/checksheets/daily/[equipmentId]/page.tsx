import { notFound } from 'next/navigation'
import {
  getEquipmentById,
  getEquipmentPhotos,
  getDailyCheckItems,
  getEquipmentEmergencyGuides,
  getEquipmentEmergencyHistories,
  updateEquipment,
} from '@/app/actions/equipment'
import {
  getOrCreateDailyCheckSheet,
  getDailyCheckEntries,
  updateDailyCheckSheetFields,
  toggleDailyCheckHoliday,
} from '@/app/actions/daily-check'
import { ChecksheetBackLink } from '@/components/checksheets/checksheet-back-link'
import { PageHeader } from '@/components/shared/page-header'
import { NextCheckLink } from '@/components/checksheets/next-check-link'
import { YearMonthPicker } from '@/components/shared/year-month-picker'
import { FloatingHeaderBar } from '@/components/shared/floating-header-bar'
import { SheetHead } from '@/components/checksheets/sheet-parts'
import { PrintButton } from '@/components/shared/print-button'
import { DailyCheckGrid } from '@/components/checksheets/daily/daily-check-grid'
import { DailyPrintSheet } from '@/components/checksheets/daily/daily-print-sheet'
import { DailyPhotoEditPanel } from '@/components/checksheets/daily/daily-sheet-editor'
import { EmergencyActionCard } from '@/components/equipment/emergency-action-card'
import { currentYearMonth } from '@/lib/date-utils'
import { SheetHeaderEditor } from '@/components/shared/sheet-header-editor'
import { canManageChecksheets, canUseFloor, currentActor } from '@/lib/check-access'

export default async function DailyCheckDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ equipmentId: string }>
  searchParams: Promise<{ year?: string; month?: string }>
}) {
  const { equipmentId } = await params
  const sp = await searchParams
  const equipId = Number(equipmentId)
  const equip = await getEquipmentById(equipId)
  if (!equip) notFound()
  const actor = await currentActor()
  const canManage = canManageChecksheets(actor) && canUseFloor(actor, equip.floor, equip.name)

  const { year: curYear, month: curMonth } = currentYearMonth()
  const year = sp.year ? Number(sp.year) : curYear
  const month = sp.month ? Number(sp.month) : curMonth

  const [photos, items, sheet, guides, histories] = await Promise.all([
    getEquipmentPhotos(equipId),
    getDailyCheckItems(equipId),
    getOrCreateDailyCheckSheet(equipId, year, month),
    getEquipmentEmergencyGuides(equipId),
    getEquipmentEmergencyHistories(equipId),
  ])
  const entries = await getDailyCheckEntries(sheet.id)
  const holidays: number[] = sheet.holidays ?? []

  async function saveApproval(fields: { writer?: string; reviewer?: string; approver?: string }) {
    'use server'
    await updateDailyCheckSheetFields(sheet.id, fields)
  }

  async function toggleHoliday(day: number) {
    'use server'
    await toggleDailyCheckHoliday(sheet.id, day)
  }

  return (
    <div className="checksheet-page min-h-dvh">
      <main className="print-page checksheet-print-page mx-auto flex w-full max-w-[1500px] flex-col gap-5 p-4 sm:p-6 print:max-w-none print:gap-1 print:p-0">
        <PageHeader
          className="no-print"
          tone="amber"
          icon="wrench"
          eyebrow="설비 일상점검 · 일일 점검"
          title={equip.name}
          description={`${year}년 ${month}월 · ${equip.department || '부서 미지정'} · ${equip.manager || '담당자 미지정'}`}
          leading={<ChecksheetBackLink floor={equip.floor} name={equip.name} tab="daily" />}
          actions={
            <>
              <YearMonthPicker year={year} month={month} />
              <PrintButton />
              <NextCheckLink kind="daily" id={equipId} floor={equip.floor} name={equip.name} />
            </>
          }
        />
        <FloatingHeaderBar
          left={<ChecksheetBackLink floor={equip.floor} name={equip.name} tab="daily" />}
          right={<YearMonthPicker year={year} month={month} />}
        />
        {!canManage && (
          <p className="no-print text-sm text-muted-foreground">
            {actor?.role === 'viewer' ? '일반 계정은 점검 기록을 보기만 할 수 있습니다.' : '이 층 점검은 조회만 가능합니다.'}
          </p>
        )}

        <SheetHead
          title={`${year}년 ${month}월 설비 일상점검 체크시트`}
          editor={canManage && (
            <SheetHeaderEditor
              id={equipId}
              name={equip.name}
              floor={equip.floor || ''}
              department={equip.department || ''}
              manager={equip.manager || ''}
              updateAction={updateEquipment}
            />
          )}
          sub={`${equip.name} · ${equip.department || '부서 미지정'} · 담당 ${equip.manager || '미지정'}`}
          approval={sheet}
          onSaveApproval={saveApproval}
          readOnly={!canManage}
        />

        <div className="no-print contents">
        <DailyCheckGrid
          sheetId={sheet.id}
          equipmentId={equipId}
          year={year}
          month={month}
          items={items}
          entries={entries}
          holidays={holidays}
          workdays={sheet.workdays ?? []}
          onToggleHoliday={canManage ? toggleHoliday : undefined}
          canManage={canManage}
          photoView={photos.length > 0 && (
          <div className="no-print flex gap-2 overflow-x-auto rounded-xl border bg-card p-3 shadow-sm">
            {[...photos].sort((a, b) => Number(b.label === '전체 전경') - Number(a.label === '전체 전경')).map((photo) => {
              const overview = photo.label === '전체 전경'
              return (
                <figure key={photo.id} className={`relative h-36 overflow-hidden rounded-lg border ${overview ? 'w-60 shrink-0' : 'min-w-28 max-w-56 flex-1'}`}>
                  <img src={photo.url || '/placeholder.svg'} alt={photo.label || equip.name} className="h-full w-full object-cover" />
                  {photo.label && <figcaption className="absolute left-0 top-0 min-w-6 rounded-br-lg bg-black/75 px-2 py-0.5 text-center text-xs font-bold text-white">{overview ? '전경' : photo.label}</figcaption>}
                </figure>
              )
            })}
          </div>
        )}
          photoEdit={<DailyPhotoEditPanel equipmentId={equipId} photos={photos} />}
          markLog={sheet.markLog ?? []}
          inspector={{
            name: equip.inspectorName ?? '',
            desc: equip.inspectorDesc ?? '',
            cycle: equip.inspectorCycle ?? '',
          }}
          manager={{
            name: equip.managerName ?? '',
            desc: equip.managerDesc ?? '',
            cycle: equip.managerCycle ?? '',
          }}
          inspectorMarks={sheet.inspectorMarks ?? []}
          managerMarks={sheet.managerMarks ?? []}
        />

        <EmergencyActionCard equipmentId={equipId} equipment={equip} guides={guides} histories={histories} canManage={canManage} />
        </div>

        {/* 인쇄할 때만 나오는 양식 */}
        <DailyPrintSheet
          year={year}
          month={month}
          equipment={{ name: equip.name, department: equip.department ?? '', manager: equip.manager ?? '' }}
          approval={sheet}
          photos={photos}
          items={items}
          entries={entries}
          holidays={holidays}
          workdays={sheet.workdays ?? []}
          inspector={{ name: equip.inspectorName ?? '', cycle: equip.inspectorCycle || '1회/일', marks: sheet.inspectorMarks ?? [] }}
          manager={{ name: equip.managerName ?? '', cycle: equip.managerCycle || '1회/주', marks: sheet.managerMarks ?? [] }}
          markLog={sheet.markLog ?? []}
          guides={guides}
          histories={histories}
          escalationNote={equip.escalationNote ?? ''}
        />
      </main>
    </div>
  )
}
