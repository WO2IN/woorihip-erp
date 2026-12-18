import type { EmergencyGuide, EmergencyHistory } from '@/components/equipment/emergency-flow-table'
import { PrintSheet, nameOnly, weekdayOf, type SheetApproval } from '@/components/checksheets/print-parts'
import { getDayRange, isDayOffDate } from '@/lib/date-utils'
import { cn } from '@/lib/utils'

type MarkLog = { role: 'inspector' | 'manager'; day: number; name: string; at: string }
type Staff = { name: string; cycle: string; marks: number[] }

// 화면의 점검표와 같은 동그란 표시: 양호 ✓ 초록, 주의 ! 주황, 불량 ✕ 빨강
const SYMBOL: Record<string, { text: string; className: string }> = {
  O: { text: '✓', className: 'bg-emerald-500' },
  '△': { text: '!', className: 'bg-amber-500' },
  X: { text: '✕', className: 'bg-red-600' },
}
// 가로줄 위주의 열린 표: 세로선은 옅게, 한 주가 시작하는 월요일 앞만 진하게 긋는다
const row = 'border-b border-slate-300'
const th = 'border-b-[0.4mm] border-black pb-[0.8mm] text-left text-[7.5pt] font-bold'

/** 설비 일상점검 인쇄 양식 */
export function DailyPrintSheet({ year, month, equipment, approval, photos, items, entries, holidays, workdays, inspector, manager, markLog, guides, histories, escalationNote }: {
  year: number
  month: number
  equipment: { name: string; department: string; manager: string }
  approval: SheetApproval
  photos: { id: number; url: string; label?: string | null }[]
  items: { id: number; itemNo: number; content: string; method: string | null; cycle: string | null }[]
  entries: { itemId: number; day: number; value: string | null }[]
  holidays: number[]
  workdays: number[]
  inspector: Staff
  manager: Staff
  markLog: MarkLog[]
  guides: EmergencyGuide[]
  histories: EmergencyHistory[]
  escalationNote: string
}) {
  const days = getDayRange(year, month)
  const off = (day: number) => isDayOffDate(year, month, day, holidays, workdays)
  const monday = (day: number) => weekdayOf(year, month, day) === '월'
  const dayCell = (day: number) => cn('border-l p-0 text-center', monday(day) ? 'border-l-slate-500' : 'border-l-slate-200', off(day) && 'bg-slate-100')
  const values = new Map(entries.map((entry) => [`${entry.itemId}-${entry.day}`, entry.value ?? '']))
  const overview = photos.find((photo) => photo.label === '전체 전경')
  const ordered = [...(overview ? [overview] : []), ...photos.filter((photo) => photo !== overview)]

  const staffRow = (label: string, role: MarkLog['role'], staff: Staff) => {
    const nameOf = (day: number) => (staff.marks.includes(day) ? nameOnly(markLog.find((log) => log.role === role && log.day === day)?.name || staff.name) || '✓' : '')
    return (
      <tr className="h-[7.5mm]">
        <td className={row} />
        <td className={cn(row, 'text-[9pt]')}><span className="mr-[3mm] text-slate-600">{label}</span><b>{staff.name || '미지정'}</b></td>
        <td className={cn(row, 'text-slate-600')}>{staff.cycle}</td>
        {days.map((day) => <td key={day} className={cn(row, dayCell(day), 'overflow-hidden whitespace-nowrap text-[5pt] font-bold tracking-[-0.03em]')}>{nameOf(day)}</td>)}
      </tr>
    )
  }

  return (
    <PrintSheet
      title="설비 일상점검 체크시트"
      sub={<><b>{year}년 {month}월</b> · {equipment.name} · {equipment.department || '부서 미지정'} · 담당 {equipment.manager || '미지정'}</>}
      approval={approval}
    >
      {ordered.length > 0 && (
        <div className="flex h-[25mm] shrink-0 gap-[1.2mm]">
          {ordered.map((photo) => (
            <figure key={photo.id} className={cn('relative min-w-0 overflow-hidden rounded-[1mm]', photo === overview ? 'w-[42mm] shrink-0' : 'max-w-[40mm] flex-1')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="" className="h-full w-full object-cover" />
              {photo.label && <figcaption className="absolute bottom-[1mm] left-[1mm] min-w-[4.5mm] rounded-full bg-white px-[1.2mm] py-[0.5mm] text-center text-[7.5pt] font-black leading-none">{photo === overview ? '전경' : photo.label}</figcaption>}
            </figure>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 pt-[1mm]">
        <table className="h-full w-full table-fixed border-collapse">
          <colgroup><col style={{ width: '7mm' }} /><col style={{ width: '62mm' }} /><col style={{ width: '20mm' }} />{days.map((day) => <col key={day} />)}</colgroup>
          <thead>
            <tr className="h-[8.5mm] align-bottom">
              <th className={cn(th, 'text-center')}>No</th>
              <th className={th}>점검 부위</th>
              <th className={th}>방법 · 주기</th>
              {days.map((day) => (
                <th key={day} className={cn(dayCell(day), 'border-b-[0.4mm] border-b-black pb-[0.8mm] leading-[1.15]', off(day) && 'text-slate-500')}>
                  <span className="block text-[8pt] font-bold">{day}</span><span className="block text-[6pt] font-normal">{weekdayOf(year, month, day)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const bottom = index === items.length - 1 ? 'border-b border-b-black' : row
              return (
                <tr key={item.id}>
                  <td className={cn(bottom, 'text-center text-[9pt] font-black')}>{item.itemNo}</td>
                  <td className={cn(bottom, 'break-keep pr-[2mm] text-[9.5pt] font-semibold')}>{item.content}</td>
                  <td className={cn(bottom, 'text-slate-600')}>{item.method || '육안'} · {item.cycle || '일'}</td>
                  {days.map((day) => {
                    const value = values.get(`${item.id}-${day}`) ?? ''
                    const symbol = SYMBOL[value]
                    return (
                      <td key={day} className={cn(bottom, dayCell(day))}>
                        {symbol ? <span className={cn('mx-auto flex size-[4.2mm] items-center justify-center rounded-full text-[7pt] font-black leading-none text-white', symbol.className)}>{symbol.text}</span> : value}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            {staffRow('점검자', 'inspector', inspector)}
            {staffRow('관리자', 'manager', manager)}
          </tbody>
        </table>
      </div>

      <p className="flex shrink-0 justify-end gap-[4mm] text-[7.5pt] text-slate-700">
        <span><i className="mr-[1mm] inline-block size-[3mm] rounded-full align-middle bg-emerald-500" />양호</span><span><i className="mr-[1mm] inline-block size-[3mm] rounded-full align-middle bg-amber-500" />주의</span><span><i className="mr-[1mm] inline-block size-[3mm] rounded-full align-middle bg-red-600" />불량</span><span><i className="mr-[1mm] inline-block h-[2.4mm] w-[4mm] bg-slate-200 align-middle" />휴무</span>
      </p>

      <div className="grid h-[29mm] shrink-0 grid-cols-[78mm_minmax(0,1fr)] gap-[6mm]">
        <section className="flex min-h-0 flex-col">
          <h2 className="flex h-[4mm] items-baseline justify-between pb-[0.8mm] text-[9pt]! font-black">이상 발생 시 응급조치{escalationNote && <span className="text-[6.5pt] font-semibold text-red-700">{escalationNote}</span>}</h2>
          <table className="min-h-0 w-full flex-1 table-fixed border-collapse">
            <colgroup><col style={{ width: '34mm' }} /><col /></colgroup>
            <thead>
              <tr className="h-[5mm]"><th className={th}>이상 발생</th><th className={cn(th, 'border-l border-l-slate-200 pl-[1.5mm]')}>조치사항</th></tr>
            </thead>
            <tbody>
              {Array.from({ length: Math.max(3, guides.length) }, (_, index) => guides[index]).map((guide, index) => (
                <tr key={index}><td className={cn(row, 'break-keep font-bold')}>{guide?.emergencyType?.trim()}</td><td className={cn(row, 'break-keep border-l border-l-slate-200 pl-[1.5mm]')}>{guide?.emergencyAction?.trim()}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="flex min-h-0 flex-col">
          <h2 className="flex h-[4mm] items-baseline pb-[0.8mm] text-[9pt]! font-black">이상 발생 조치 내역{histories.length > 3 && <span className="ml-[2mm] font-normal text-slate-500">(전체 {histories.length}건 중 최근 3건)</span>}</h2>
          <table className="min-h-0 w-full flex-1 table-fixed border-collapse">
            <colgroup><col style={{ width: '24mm' }} /><col /><col /><col style={{ width: '24mm' }} /><col style={{ width: '32mm' }} /></colgroup>
            <thead>
              <tr className="h-[5mm]">{['발생일', '고장 원인', '조치 내용', '처리일', '비고 (조치자)'].map((label, index) => <th key={label} className={cn(th, index > 0 && 'border-l border-l-slate-200 pl-[1.5mm]')}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {[0, 1, 2].map((index) => {
                const log = histories.slice(-3)[index]
                return <tr key={index}>{[log?.occurredDate, log?.cause, log?.action, log?.processedDate, log?.note].map((value, cell) => <td key={cell} className={cn(row, cell > 0 && 'border-l border-l-slate-200 pl-[1.5mm]')}>{value}</td>)}</tr>
              })}
            </tbody>
          </table>
        </section>
      </div>
    </PrintSheet>
  )
}
