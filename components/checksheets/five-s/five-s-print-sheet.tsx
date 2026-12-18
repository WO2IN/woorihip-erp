import type { FiveSCheckItem } from '@/components/checksheets/five-s/five-s-grid'
import { PrintRemarks, PrintSheet, weekdayOf, type SheetApproval } from '@/components/checksheets/print-parts'
import { categoriesOf } from '@/lib/constants/five-s-catalog'
import { getDayRange, isDayOffDate } from '@/lib/date-utils'
import { cn } from '@/lib/utils'

const TONE: Record<string, string> = { '△': 'font-bold text-amber-700', V: 'bg-red-100 font-bold text-red-700', '×': 'bg-red-100 font-bold text-red-700' }

/** 3정 5S 인쇄 양식 */
export function FiveSPrintSheet({ year, month, target, approval, items, entries, holidays, workdays, remarks }: {
  year: number
  month: number
  target: { name: string; department: string; manager: string }
  approval: SheetApproval
  items: FiveSCheckItem[]
  entries: { itemCode: string; day: number; value: string | null; checkedBy?: string | null }[]
  holidays: number[]
  workdays: number[]
  remarks: string
}) {
  const days = getDayRange(year, month)
  const off = (day: number) => isDayOffDate(year, month, day, holidays, workdays)
  const values = new Map(entries.map((entry) => [`${entry.itemCode}-${entry.day}`, entry.value ?? '']))

  return (
    <PrintSheet
      title="3정 5S 체크시트"
      sub={<><b>{year}년 {month}월</b> · {target.name} · {target.department || '부서 미지정'} · 담당 {target.manager || '미지정'}</>}
      approval={approval}
    >
      {/* 화면의 표와 같은 모양: 둥근 테두리, 옅은 칸 선, 구분마다 굵은 선 */}
      <div className="min-h-0 flex-1 overflow-hidden rounded-[2mm] border border-slate-400">
        <table className="h-full w-full table-fixed border-collapse">
          <colgroup><col style={{ width: '13mm' }} /><col style={{ width: '7mm' }} /><col style={{ width: '82mm' }} /><col style={{ width: '9mm' }} />{days.map((day) => <col key={day} />)}</colgroup>
          <thead>
            <tr className="h-[5mm] bg-slate-100">
              {['구분', 'No', '점검 내용', '주기'].map((label) => <th key={label} rowSpan={2} className="border-r border-slate-300 font-bold">{label}</th>)}
              {days.map((day) => <th key={day} className={cn('border-l border-slate-300 text-[8pt] font-bold', off(day) && 'bg-slate-200')}>{day}</th>)}
            </tr>
            <tr className="h-[4mm] bg-slate-100">
              {days.map((day) => <th key={day} className={cn('border-l border-slate-300 text-[6.5pt] font-normal text-slate-600', off(day) && 'bg-slate-200')}>{weekdayOf(year, month, day)}</th>)}
            </tr>
          </thead>
          <tbody>
            {categoriesOf(items).flatMap((category) => {
              const rows = items.filter((item) => item.category === category)
              return rows.map((item, index) => {
                const row = days.map((day) => values.get(`${item.code}-${day}`) ?? '')
                // 해당 없음만 적힌 항목은 칸을 합쳐 한 번만 적는다
                const none = row.includes('N/A') && row.every((value) => !value || value === 'N/A')
                return (
                  <tr key={item.code} className={index === 0 ? 'border-t-[0.5mm] border-t-slate-500' : 'border-t border-slate-300'}>
                    {index === 0 && <th rowSpan={rows.length} className="break-keep border-r border-slate-300 bg-slate-100 text-[9pt] font-bold">{category === '청소청결' ? <>청소<br />청결</> : category}</th>}
                    <td className="border-r border-slate-300 text-center text-slate-600">{item.no}</td>
                    <td className="break-keep border-r border-slate-300 px-[1.5mm] font-medium">{item.content}</td>
                    <td className="border-r border-slate-300 text-center font-semibold">{item.cycle || '일'}</td>
                    {none
                      ? <td colSpan={days.length} className="bg-slate-100 text-center text-slate-600">해당 없음 (N/A)</td>
                      : days.map((day, cell) => <td key={day} className={cn('border-l border-slate-300 p-0 text-center text-[8.5pt]', off(day) && 'bg-slate-200', TONE[row[cell]], row[cell] === 'N/A' && 'text-[5.5pt]')}>{row[cell]}</td>)}
                  </tr>
                )
              })
            })}
          </tbody>
        </table>
      </div>
      <p className="flex shrink-0 gap-[4mm] text-[7.5pt]">
        <span>◎ 매우 잘함</span><span>○ 잘함</span><b className="text-amber-700">△ 보통</b><b className="text-red-700">V 미흡</b><b className="text-red-700">× 대단히 미흡</b>
      </p>
      <PrintRemarks value={remarks} />
    </PrintSheet>
  )
}
