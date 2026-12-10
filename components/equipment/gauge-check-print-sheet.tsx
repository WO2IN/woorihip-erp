import type { CSSProperties } from 'react'
import { SignatureOrName } from '@/components/shared/signature-or-name'
import { INTERNAL_CHECK_SIGN_STEPS, evaluate, specimenLabel, type CheckFloor, type CheckSigns, type FloorSetup, type InternalCheck } from '@/lib/gauge-internal-check'

/** 종이 양식 '사내 검교정 성적서' (A4 세로 한 장 = 30줄 = 시편 2줄 × 15일). 인쇄할 때만 보인다 (globals.css .gauge-check-sheet). */
export const SHEET_ROWS = 30

const LINE = '0.3mm solid #000'
const cell: CSSProperties = { border: LINE, padding: '0 1mm', textAlign: 'center', verticalAlign: 'middle' }
const head: CSSProperties = { ...cell, background: '#d9d9d9', fontWeight: 700 }
const label: CSSProperties = { ...cell, fontWeight: 700 }
const f3 = (value: number) => value.toFixed(3)
const md = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`

type Line = { check: InternalCheck; firstOfDay: boolean; span: number } | null

/** 날짜 묶음이 쪽 경계에서 잘리지 않게, 30줄씩 쪽을 나눈다. 모자라는 줄은 빈 줄로 채운다. */
export function paginate(rows: InternalCheck[], perPage = SHEET_ROWS): Line[][] {
  const days: InternalCheck[][] = []
  for (const row of rows) {
    const last = days[days.length - 1]
    if (last && last[0].date === row.date) last.push(row)
    else days.push([row])
  }
  const pages: Line[][] = [[]]
  for (const day of days) {
    let page = pages[pages.length - 1]
    if (page.length > 0 && page.length + day.length > perPage) {
      pages.push([])
      page = pages[pages.length - 1]
    }
    day.forEach((check, index) => page.push({ check, firstOfDay: index === 0, span: day.length }))
  }
  for (const page of pages) while (page.length < perPage) page.push(null)
  return pages
}

export function GaugeCheckPrintSheet({ setup, rows, signs, floor, month }: { setup: FloorSetup; rows: InternalCheck[]; signs: CheckSigns; floor: CheckFloor; month: string }) {
  const pages = paginate(rows)
  return (
    <div className="gauge-check-sheet" style={{ color: '#000', background: '#fff', fontFamily: '"Malgun Gothic", "Noto Sans KR", sans-serif', fontSize: '9pt' }}>
      {pages.map((lines, pageIndex) => (
        <div key={pageIndex} style={{ width: '194mm', breakAfter: pageIndex < pages.length - 1 ? 'page' : 'auto', pageBreakAfter: pageIndex < pages.length - 1 ? 'always' : 'auto' }}>
        <section style={{ border: '0.6mm solid #000' }}>
          {/* 제목 · 결재 */}
          <div style={{ display: 'flex', borderBottom: LINE, height: '18mm' }}>
            <div style={{ width: '38mm', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: LINE }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/new-logo.png" alt="WOORI" style={{ height: '12mm', width: 'auto', objectFit: 'contain' }} />
            </div>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '17pt', fontWeight: 800 }}>사내 검교정 성적서</div>
            <table style={{ borderCollapse: 'collapse', width: '48mm', borderLeft: LINE, height: '100%' }}>
              <tbody>
                <tr style={{ height: '5mm' }}>{['작 성', '검 토', '승 인'].map((text) => <td key={text} style={{ ...cell, borderTop: 0, borderBottom: LINE, borderRight: text === '승 인' ? 0 : LINE, fontSize: '8pt' }}>{text}</td>)}</tr>
                <tr>
                  {INTERNAL_CHECK_SIGN_STEPS.map((step, index) => {
                    const signed = signs[step]
                    return (
                      <td key={step} style={{ ...cell, border: 0, borderRight: index === 2 ? 0 : LINE, padding: 0, fontSize: '7pt', background: signed ? undefined : 'linear-gradient(to top right, transparent calc(50% - 0.15mm), #000 50%, transparent calc(50% + 0.15mm))' }}>
                        {signed ? (
                          <>
                            <SignatureOrName src={`/api/gauges/internal-checks/sign?floor=${floor}&month=${month}&step=${encodeURIComponent(step)}&v=${encodeURIComponent(signed.at)}`} name={`${signed.name} 서명`} className="mx-auto h-[8.5mm] w-auto max-w-[90%] object-contain" />
                            <div>{signed.name}</div>
                          </>
                        ) : null}
                      </td>
                    )
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          {/* 계측기 정보 */}
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', borderBottom: LINE }}>
            <tbody>
              <tr style={{ height: '6mm' }}>
                <td rowSpan={2} style={{ ...label, width: '12%', borderTop: 0, borderLeft: 0 }}>계측기명</td>
                <td rowSpan={2} style={{ ...cell, width: '22%', borderTop: 0 }}>{setup.gaugeName}</td>
                <td style={{ ...label, width: '14%', borderTop: 0 }}>사용장소</td>
                <td style={{ ...cell, width: '18%', borderTop: 0 }}>{setup.place}</td>
                <td style={{ ...label, width: '14%', borderTop: 0 }}>제작회사</td>
                <td style={{ ...cell, width: '20%', borderTop: 0, borderRight: 0, whiteSpace: 'nowrap' }}>{setup.maker}</td>
              </tr>
              <tr style={{ height: '6mm' }}>
                <td style={{ ...label, borderBottom: 0 }}>관리번호</td>
                <td style={{ ...cell, borderBottom: 0 }}>{setup.gaugeNo}</td>
                <td style={{ ...label, borderBottom: 0 }}>검교정 담당자</td>
                <td style={{ ...cell, borderBottom: 0, borderRight: 0 }}>{setup.owner}</td>
              </tr>
            </tbody>
          </table>
          <div style={{ borderBottom: LINE, padding: '0.6mm 1mm', fontWeight: 700, color: '#0070c0', fontSize: '8.5pt' }}>-&gt; 관리범위 : 합격 {setup.tolerancePct}%미만</div>
          <div style={{ borderBottom: LINE, padding: '0.6mm 1mm', fontWeight: 700 }}>▶ 측정Data</div>

          {/* 측정 표 */}
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              {[8, 9.4, 5.8, 5.8, 5.8, 5.8, 5.8, 5.8, 5.8, 5.8, 5.8, 5.8, 8, 16.6].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}
            </colgroup>
            <thead>
              <tr style={{ height: '5.5mm' }}>
                <th rowSpan={2} style={{ ...head, borderTop: 0, borderLeft: 0 }}>일자</th>
                <th rowSpan={2} style={{ ...head, borderTop: 0, lineHeight: 1.15, fontSize: '8pt' }}>시편사양<br />(㎛)</th>
                <th colSpan={2} style={{ ...head, borderTop: 0 }}>관리범위</th>
                <th colSpan={9} style={{ ...head, borderTop: 0 }}>두께결과(㎛)</th>
                <th rowSpan={2} style={{ ...head, borderTop: 0, borderRight: 0 }}>비고</th>
              </tr>
              <tr style={{ height: '5.5mm' }}>
                {['Min', 'Max', '#1', '#2', '#3', '#4', '#5', 'Min', 'Max', 'Avr.', '판정'].map((text, index) => <th key={index} style={{ ...head, fontSize: '8pt' }}>{text}</th>)}
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => {
                if (!line) {
                  return (
                    <tr key={index} style={{ height: '6.6mm' }}>
                      {Array.from({ length: 14 }, (_, col) => <td key={col} style={{ ...cell, borderLeft: col === 0 ? 0 : LINE, borderRight: col === 13 ? 0 : LINE, background: col === 12 ? '#f2f2f2' : undefined }} />)}
                    </tr>
                  )
                }
                const { check, firstOfDay, span } = line
                const result = evaluate(check)
                const out = (value: number) => value < result.min || value > result.max
                return (
                  <tr key={index} style={{ height: '6.6mm' }}>
                    {firstOfDay ? <td rowSpan={span} style={{ ...cell, borderLeft: 0, fontWeight: 700 }}>{md(check.date)}</td> : null}
                    <td style={{ ...cell, whiteSpace: 'nowrap', fontSize: '8.5pt', padding: 0 }}>{specimenLabel(check)}</td>
                    <td style={cell}>{f3(result.min)}</td>
                    <td style={cell}>{f3(result.max)}</td>
                    {check.readings.map((value, i) => <td key={i} style={{ ...cell, ...(out(value) ? { fontWeight: 800, textDecoration: 'underline' } : {}) }}>{f3(value)}</td>)}
                    <td style={cell}>{f3(result.low)}</td>
                    <td style={cell}>{f3(result.high)}</td>
                    <td style={cell}>{f3(result.avg)}</td>
                    <td style={{ ...cell, background: '#f2f2f2', fontWeight: result.judge === 'FAIL' ? 800 : 400 }}>{result.judge}</td>
                    <td style={{ ...cell, borderRight: 0, textAlign: 'left', fontSize: '8pt' }}>{check.note}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <div style={{ borderTop: LINE, padding: '1mm 1.5mm', lineHeight: 1.5, fontSize: '9pt' }}>
            <u>특이사항</u>
            <div>1. 측정주기: 1회/1일 (측정기 측면에 유효기간 명시)</div>
            <div>2. 측정값이 관리범위를 벗어난 경우 Calibration 후 2차 측정.</div>
          </div>
        </section>
        <div style={{ textAlign: 'right', fontWeight: 800, padding: '1mm 0.5mm', fontSize: '10pt' }}>우리하이피㈜</div>
        </div>
      ))}
    </div>
  )
}
