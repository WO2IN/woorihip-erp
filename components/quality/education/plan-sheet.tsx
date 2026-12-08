'use client'

import { EDU_CATEGORIES, planDateText, type EduCategory, type EduPlanItem, type EduPlanMeta } from '@/lib/education'

/**
 * 교육계획서 인쇄 양식 (A4 가로). 교육관리시스템_우리하이피_2026.html 의 printForm · planTableHTML(forPrint) 을 옮겼다.
 * 항목이 15개보다 적으면 빈 줄을 채워 양식 모양을 맞춘다.
 */

const COMPANY = '우리하이피(주)'
const SIGNS = ['협 조', '작 성', '검 토', '승 인']
const MONTHS = Array.from({ length: 12 }, (_, index) => index)

export function PlanSheet({ year, cat, items, meta }: { year: number; cat: EduCategory; items: EduPlanItem[]; meta: EduPlanMeta }) {
  const info = EDU_CATEGORIES.find((item) => item.id === cat)!
  const blanks = Math.max(0, 15 - items.length)
  return (
    <div className="pf">
      <div className="co">{COMPANY}</div>
      <table>
        <colgroup>
          <col style={{ width: '4%' }} /><col style={{ width: '10%' }} /><col /><col style={{ width: '7%' }} /><col style={{ width: '7%' }} /><col style={{ width: '7%' }} />
          {SIGNS.map((sign) => <col key={sign} style={{ width: '7%' }} />)}
        </colgroup>
        <tbody>
          <tr>
            <td rowSpan={2} className="sm">범<br />례</td>
            <td rowSpan={2} className="sm l">계획 ○<br />진행 ◐<br />실시 ●</td>
            <td rowSpan={2} colSpan={4} className="ttl">{year} 년도 {info.title}</td>
            {SIGNS.map((sign) => <th key={sign}>{sign}</th>)}
          </tr>
          <tr>{SIGNS.map((sign) => <td key={sign} className="sg" />)}</tr>
        </tbody>
      </table>
      <table className="up">
        <tbody>
          <tr>
            <th style={{ width: '10%' }}>계획서 No.</th><td style={{ width: '16%' }}>{meta.docNo}</td>
            <th style={{ width: '8%' }}>작성일자</th><td style={{ width: '12%' }}>{planDateText(meta.date)}</td>
            <th style={{ width: '7%' }}>페이지</th><td style={{ width: '7%' }}>{info.page}</td>
            <th style={{ width: '7%' }}>비 고</th><td className="l">{meta.note}</td>
          </tr>
        </tbody>
      </table>
      <table className="up plan">
        <thead>
          <tr>
            <th rowSpan={2} style={{ width: '8%' }}>교육과정</th>
            <th rowSpan={2} style={{ width: '19%' }}>교 육 과 목</th>
            <th colSpan={3}>교 육 대 상</th>
            <th rowSpan={2} style={{ width: '9%' }}>강 사<br />(교육기관)</th>
            <th rowSpan={2} style={{ width: '4%' }}>시간<br />(Hr)</th>
            {[1, 2, 3, 4].map((quarter) => <th key={quarter} colSpan={3}>{quarter}분기</th>)}
            <th rowSpan={2} style={{ width: '9%' }}>비 고</th>
          </tr>
          <tr>
            <th style={{ width: '5%' }}>부 문</th><th style={{ width: '7%' }}>대 상</th><th style={{ width: '5%' }}>{info.col3}</th>
            {MONTHS.map((month) => <th key={month}>{month + 1}</th>)}
          </tr>
        </thead>
        <tbody>
          {items.flatMap((item) => [
            <tr key={`${item.id}p`}>
              <td rowSpan={2}>{item.course}</td>
              <td rowSpan={2} className="l">{item.subject}</td>
              <td rowSpan={2}>{item.sector}</td>
              <td rowSpan={2}>{item.target}</td>
              <td rowSpan={2}>{item.col3}</td>
              <td rowSpan={2}>{item.inst}</td>
              <td rowSpan={2}>{item.hours}</td>
              {MONTHS.map((month) => <td key={month}>{item.m[month]?.p}</td>)}
              <td rowSpan={2} className="l xs">{item.note}</td>
            </tr>,
            <tr key={`${item.id}a`}>{MONTHS.map((month) => <td key={month}>{item.m[month]?.a}</td>)}</tr>,
          ])}
          {Array.from({ length: blanks }).flatMap((_, index) => [
            <tr key={`b${index}p`}>
              {Array.from({ length: 7 }).map((__, cell) => <td key={cell} rowSpan={2} />)}
              {MONTHS.map((month) => <td key={month} />)}
              <td rowSpan={2} />
            </tr>,
            <tr key={`b${index}a`}>{MONTHS.map((month) => <td key={month} />)}</tr>,
          ])}
        </tbody>
      </table>
    </div>
  )
}

export const PLAN_SHEET_CSS = `
.plan-sheets .pf{width:277mm;max-width:100%;margin:0 auto 14px;padding:6mm;background:#fff;color:#000;box-shadow:0 1px 4px rgba(0,0,0,.2);font-family:"Malgun Gothic","Noto Sans KR",sans-serif;box-sizing:border-box}
.plan-sheets .pf table{width:100%;table-layout:fixed;border-collapse:collapse}
.plan-sheets .pf table.up{margin-top:-1px}
.plan-sheets .pf th,.plan-sheets .pf td{border:1px solid #000;font-size:10.5px;padding:2px 3px;height:20px;text-align:center;vertical-align:middle;color:#000}
.plan-sheets .pf th{background:#f2f2f2;font-weight:500}
.plan-sheets .pf td.l{text-align:left}
.plan-sheets .pf td.sm{font-size:9px}
.plan-sheets .pf td.xs{font-size:9px}
.plan-sheets .pf td.sg{height:42px}
.plan-sheets .pf .ttl{font-size:19px;font-weight:700;letter-spacing:2px}
.plan-sheets .pf .co{font-size:11px;margin-bottom:2px}
@media print{
  @page{size:A4 landscape;margin:10mm}
  body{margin:0}
  .plan-sheets .pf{box-shadow:none;margin:0;padding:0;width:auto;break-after:page}
  .plan-sheets .pf:last-child{break-after:auto}
}
`

/** A4 가로 인쇄 영역 높이 (297×210mm, 여백 10mm → 190mm. 원본처럼 188mm 로 잡는다) */
const PRINT_HEIGHT_PX = Math.floor(188 * 96 / 25.4)

/**
 * 그려 둔 양식을 숨은 창으로 옮겨 인쇄한다. 원본 fitPages 처럼 장마다 높이를 재서 A4 한 장을 넘으면 그만큼 줄인다(zoom).
 * 높이를 재려면 창이 실제 크기여야 해서 화면 밖에 A4 가로 폭으로 띄운다.
 */
export function printPlanSheets(container: HTMLElement | null, title: string) {
  if (!container) return
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;height:900px;border:0;visibility:hidden'
  document.body.appendChild(frame)
  const doc = frame.contentDocument
  if (!doc) return
  doc.open()
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title.replace(/[<>&"]/g, '')}</title><style>${PLAN_SHEET_CSS}</style></head><body><div class="plan-sheets">${container.innerHTML}</div></body></html>`)
  doc.close()
  // 인쇄 때와 같은 모양(여백 · 그림자 없음, 277mm 폭)으로 잰다
  for (const page of doc.querySelectorAll<HTMLElement>('.pf')) {
    page.style.padding = '0'
    page.style.boxShadow = 'none'
    const height = page.getBoundingClientRect().height
    if (height > PRINT_HEIGHT_PX) page.style.zoom = (PRINT_HEIGHT_PX / height).toFixed(3)
    page.style.removeProperty('padding')
    page.style.removeProperty('box-shadow')
  }
  frame.contentWindow?.focus()
  frame.contentWindow?.print()
  setTimeout(() => frame.remove(), 1000)
}
