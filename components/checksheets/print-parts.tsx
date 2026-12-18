import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * 점검표(설비 일상점검 · 3정 5S · 온/습도) 인쇄 양식의 공통 틀. A4 가로 한 장.
 * 화면 표와 따로 그린다: 가운데 표가 남는 높이를 채우므로 항목이 많아도 잘리지 않는다.
 */
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
export const weekdayOf = (year: number, month: number, day: number) => WEEKDAYS[new Date(year, month - 1, day).getDay()]

export const line = 'border border-slate-500'
export const head = cn(line, 'bg-slate-100 font-bold')
/** '한광열 차장' → '한광열' */
export const nameOnly = (name: string) => name.trim().split(/\s+/)[0] ?? ''

export type SheetApproval = { writer?: string | null; reviewer?: string | null; approver?: string | null }

export function PrintSheet({ title, sub, approval, children }: { title: string; sub: ReactNode; approval: SheetApproval; children: ReactNode }) {
  return (
    <section className="checksheet-print-form hidden h-[198mm] w-[288mm] flex-col gap-[2mm] bg-white text-[8pt] leading-tight text-black [print-color-adjust:exact] print:flex">
      <header className="flex h-[17mm] shrink-0 items-stretch justify-between border-b-[0.6mm] border-black pb-[1.5mm]">
        <div className="flex items-center gap-[4mm]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/new-logo.png" alt="WOORI" className="h-[14mm] w-auto" />
          <div>
            <h1 className="text-[17pt]! font-black leading-none">{title}</h1>
            <p className="mt-[2mm] text-[10pt]!">{sub}</p>
          </div>
        </div>
        {/* 결재란: 둥근 테두리, 어두운 '결재' 띠, 옅은 머리글, 넉넉한 서명 칸 */}
        <div className="overflow-hidden rounded-[1.5mm] border border-slate-500">
          <table className="h-full border-collapse text-center">
            <tbody>
              <tr className="h-[5mm]">
                <th rowSpan={2} className="w-[6mm] bg-slate-800 text-[8pt] font-bold leading-tight tracking-widest text-white">결<br />재</th>
                {['작성', '검토', '승인'].map((label) => <th key={label} className="w-[21mm] border-l border-slate-300 bg-slate-100 text-[8pt] font-bold tracking-[0.3em]">{label}</th>)}
              </tr>
              <tr>{[approval.writer, approval.reviewer, approval.approver].map((name, index) => <td key={index} className="border-l border-t border-slate-300 bg-white text-[9.5pt] font-semibold">{name}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </header>
      {children}
    </section>
  )
}

/** 날짜 · 요일 두 줄. leading: 앞쪽 제목 칸들 (rowSpan 2) */
export function PrintDayHead({ year, month, days, off, leading }: { year: number; month: number; days: number[]; off: (day: number) => boolean; leading: ReactNode }) {
  return (
    <thead>
      <tr className="h-[4.5mm]">
        {leading}
        {days.map((day) => <th key={day} className={cn(head, off(day) && 'bg-slate-300')}>{day}</th>)}
      </tr>
      <tr className="h-[3.8mm]">
        {days.map((day) => <th key={day} className={cn(line, 'text-[6.5pt] font-normal', off(day) ? 'bg-slate-300' : 'bg-slate-100')}>{weekdayOf(year, month, day)}</th>)}
      </tr>
    </thead>
  )
}

/** 같은 사람이 이어서 한 날을 한 덩어리로 묶는다. 이름이 없는 날은 하루씩 따로 둔다. */
export function nameRuns(days: number[], nameOf: (day: number) => string) {
  const runs: { day: number; name: string; span: number }[] = []
  for (const day of days) {
    const name = nameOf(day)
    const last = runs[runs.length - 1]
    if (name && last?.name === name) last.span += 1
    else runs.push({ day, name, span: 1 })
  }
  return runs
}

/** 날짜별 이름 칸들. 이어진 날은 칸을 합쳐 이름을 한 번만 적는다. */
export function PrintNameCells({ days, nameOf, off }: { days: number[]; nameOf: (day: number) => string; off: (day: number) => boolean }) {
  return nameRuns(days, nameOf).map((run) => (
    <td key={run.day} colSpan={run.span} className={cn(line, 'whitespace-nowrap p-0 text-center font-semibold', run.span > 1 ? 'text-[8.5pt]' : 'text-[5.2pt]', run.span === 1 && off(run.day) && 'bg-slate-200')}>{run.name}</td>
  ))
}

export const PrintOffLegend = () => <span><span className="mr-[1mm] inline-block h-[2.4mm] w-[4mm] border border-slate-500 bg-slate-200 align-middle" />휴무</span>

export function PrintRemarks({ value }: { value: string }) {
  return (
    <div className="flex min-h-[13mm] shrink-0 overflow-hidden rounded-[2mm] border border-slate-400">
      <b className="flex w-[20mm] shrink-0 items-center justify-center border-r border-slate-300 bg-slate-100">특기사항</b>
      <p className="whitespace-pre-line px-[2mm] py-[1.2mm] text-[8.5pt]">{value}</p>
    </div>
  )
}
