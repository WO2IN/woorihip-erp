'use client'

import { createPortal } from 'react-dom'
import { STEP_KINDS, type LayoutArea } from '@/lib/process-layout'
import { EQUIP_KINDS, type PlanDoc, type PlanItem } from '@/lib/process-plan'
import { ProcessLayoutPlan } from './process-layout-plan'

const equipKindLabel = (item: PlanItem) => (item.type === 'equip' ? EQUIP_KINDS[item.equip ?? 'bench'].label : STEP_KINDS[item.kind ?? 'pre'].label)

/** 설비 일람표 순서: 설비번호 → 이름 */
const byTag = (a: PlanItem, b: PlanItem) => (a.tag || '~').localeCompare(b.tag || '~', 'ko', { numeric: true }) || a.name.localeCompare(b.name, 'ko')

/** 인쇄할 때만 보이고, 화면의 나머지는 숨긴다. A3 가로 한 장 + 설비 일람표 */
const PRINT_CSS = `
.plan-print-root { display: none; }
@media print {
  @page { size: A3 landscape; margin: 8mm; }
  body > *:not(.plan-print-root) { display: none !important; }
  .plan-print-root { display: block !important; color: #000; font-family: 'Pretendard', 'Malgun Gothic', sans-serif; }
  .plan-print-root * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .plan-print-sheet { border: 1.5px solid #000; padding: 4mm; height: 279mm; display: flex; flex-direction: column; }
  .plan-print-drawing { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
  .plan-print-drawing svg { width: 100%; height: 100%; max-height: 228mm; }
  .plan-print-block { display: grid; grid-template-columns: 1fr 52mm 40mm 40mm 30mm 30mm; border: 1.2px solid #000; font-size: 9pt; margin-top: 3mm; }
  .plan-print-block > div { border-left: 0.8px solid #000; padding: 1.5mm 2.5mm; }
  .plan-print-block > div:first-child { border-left: 0; }
  .plan-print-block b { display: block; font-size: 7pt; color: #444; font-weight: 600; }
  .plan-print-schedule { break-before: page; }
  .plan-print-schedule table { width: 100%; border-collapse: collapse; font-size: 9pt; }
  .plan-print-schedule th, .plan-print-schedule td { border: 0.8px solid #000; padding: 1.2mm 2mm; text-align: left; }
  .plan-print-schedule th { background: #eee; }
}`

/**
 * 도면 출력물: 도면 + 표제란(회사 · 도면명 · 도면번호 · 축척 · 작성 · 날짜). 설비가 있으면 다음 장에 설비 일람표.
 */
export function PlanPrint({ area, doc, author }: { area: LayoutArea; doc: PlanDoc; author: string }) {
  const equips = doc.items.filter((item) => item.type === 'equip').sort(byTag)
  const day = (value?: string) => (value ? new Date(value).toLocaleDateString('ko-KR') : '-')
  return createPortal(
    <div className="plan-print-root">
      <style>{PRINT_CSS}</style>
      <div className="plan-print-sheet">
        <div className="plan-print-drawing">
          <ProcessLayoutPlan
            doc={doc}
            editing={false}
            snapOn={false}
            tool="select"
            view={{ x: 0, y: 0, scale: 1 }}
            onView={() => {}}
            hidden={[]}
            selected={[]}
            onSelect={() => {}}
            onCommit={() => {}}
            onDropEntry={() => {}}
          />
        </div>
        <div className="plan-print-block">
          <div><b>회사</b>우리하이피(주) · PROCESS LAYOUT</div>
          <div><b>도면명</b>{area.floor}F {area.title}</div>
          <div><b>도면번호</b>{area.code}</div>
          <div><b>개정</b>{day(doc.updatedAt)}</div>
          <div><b>작성</b>{doc.updatedBy || author}</div>
          <div><b>축척 · 출력일</b>NTS · {day(new Date().toISOString())}</div>
        </div>
      </div>
      {equips.length > 0 && (
        <div className="plan-print-schedule">
          <h2 style={{ fontSize: '13pt', fontWeight: 800, margin: '0 0 3mm' }}>설비 일람표 · {area.floor}F {area.title}</h2>
          <table>
            <thead><tr><th>설비번호</th><th>이름</th><th>종류</th><th>사양</th><th>라인</th><th>공정 조건</th><th>메모</th></tr></thead>
            <tbody>
              {equips.map((item) => (
                <tr key={item.id}>
                  <td>{item.tag || '-'}</td><td>{item.name}</td><td>{equipKindLabel(item)}</td><td>{item.spec || '-'}</td><td>{item.group || '-'}</td>
                  <td>{item.conditions?.map((row) => `${row.label} ${row.value}`).join(' / ') || '-'}</td><td>{item.note || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>,
    document.body,
  )
}
