/** 공정이동전표: 제품에 붙어 마스킹 → 현장 → 검사실로 따라다니는 표. 위는 제품 정보, 아래는 공정별 손기록 칸. A4 한 장에 가로로 넓은 표(A5) 2장이 들어가 반으로 잘라 쓴다. */
import { barcodeSvg, printHtml } from '@/lib/barcode-label'

export interface MoveTag {
  partner: string
  product: string
  material: string
  barcode: string
  receivedAt: string
  customerLot: string
  materialVendor: string
  seqNo: string
  rollCount: string
  rollWeight: string
  quantity: string
  /** 도금 스펙 (Ni, Au, Sn 중 있는 것) */
  platingSpec: string
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] as string)

/** 공정마다 손으로 적는 줄 */
const PROCESSES = ['입고', '수입검사', '마스킹', '도금', '출하검사', '출하']
const PROCESS_COLUMNS = ['공정명', '인수일자', '인수자', '작업일자', '작업자', '작업수량', '불량수량', '비고']

/** 제품 정보 한 줄: 항목 두 개씩 */
function row(cells: [label: string, value: string][], className = '') {
  return `<tr>${cells.map(([label, value]) => `<th>${label}</th><td class="${className}">${escape(value.trim())}</td>`).join('')}</tr>`
}

function tagHtml(tag: MoveTag) {
  const svg = tag.barcode ? barcodeSvg(tag.barcode) : null
  const roll = [tag.seqNo && `순번 ${tag.seqNo}`, tag.rollCount && `${tag.rollCount}R`].filter(Boolean).join(' / ')
  return `<section class="tag">
  <header><h1>공정이동전표</h1></header>
  <div class="body"><div class="main">
  <table class="info">
    <colgroup><col class="label"><col style="width:59mm"><col class="label"><col></colgroup>
    ${row([['고객', tag.partner], ['품명', tag.product]])}
    ${row([['재질', tag.material], ['도금스펙', tag.platingSpec]])}
    ${row([['고객 LOT', tag.customerLot], ['원자재', tag.materialVendor]], 'big')}
    ${row([['순번 / 롤', roll], ['입고일', tag.receivedAt]])}
    ${row([['해당 롤', tag.rollWeight], ['전체', tag.quantity]], 'big')}
  </table>
  <table class="process">
    <colgroup><col style="width:25mm"><col style="width:22mm"><col style="width:21mm"><col style="width:22mm"><col style="width:21mm"><col style="width:24mm"><col style="width:20mm"><col></colgroup>
    <thead><tr>${PROCESS_COLUMNS.map((name) => `<th>${name}</th>`).join('')}</tr></thead>
    <tbody>${PROCESSES.map((name) => `<tr><th>${name}</th>${'<td></td>'.repeat(PROCESS_COLUMNS.length - 1)}</tr>`).join('')}</tbody>
  </table>
</div>${svg ? `<aside><div class="code">${svg}<p>${escape(tag.barcode)}</p></div></aside>` : ''}</div></section>`
}

export function moveTagDocument(tags: MoveTag[]) {
  const pages: string[] = []
  for (let start = 0; start < tags.length; start += 2) {
    pages.push(`<div class="page">${tags.slice(start, start + 2).map(tagHtml).join('')}</div>`)
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>공정이동전표</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; color: #000; font-family: 'Pretendard', 'Malgun Gothic', sans-serif; }
  .page { display: grid; grid-template-columns: 210mm; grid-auto-rows: 148mm; width: 210mm; height: 296mm; overflow: hidden; break-after: page; }
  .page:last-child { break-after: auto; }
  .tag { display: flex; flex-direction: column; margin: 5mm; border: 0.6mm solid #000; overflow: hidden; }
  .body { flex: 1; min-height: 0; display: flex; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  header { flex: none; display: flex; align-items: center; justify-content: center; height: 14mm; border-bottom: 0.6mm solid #000; }
  h1 { font-size: 7.5mm; letter-spacing: 0.3em; margin-right: -0.3em; }
  /* 바코드는 오른쪽에 세로로: 가로로 만든 것을 90도 돌린다 */
  aside { flex: none; position: relative; width: 24mm; border-left: 0.6mm solid #000; }
  .code { position: absolute; top: 50%; left: 50%; width: 114mm; height: 20mm; display: flex; flex-direction: column; transform: translate(-50%, -50%) rotate(90deg); }
  .code svg { display: block; width: 100%; flex: 1; min-height: 0; }
  .code p { text-align: center; font: 700 3.4mm 'Consolas', 'Courier New', monospace; letter-spacing: 0.16em; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { border: 0.2mm solid #000; vertical-align: middle; white-space: nowrap; overflow: hidden; }
  tr > :first-child { border-left: 0; }
  tr > :last-child { border-right: 0; }
  th { font-size: 3.6mm; font-weight: 600; }
  .info tr:first-child > * { border-top: 0; }
  .info col.label { width: 22mm; }
  .info th, .info td { height: 9.4mm; padding: 0 2.5mm; }
  .info th { text-align: left; }
  .info td { font-size: 4.6mm; font-weight: 700; white-space: normal; line-height: 1.05; word-break: break-all; }
  .info td.big { font-size: 6.6mm; font-weight: 800; }
  .process { border-top: 0.6mm solid #000; }
  .process thead th { height: 7mm; background: #eee; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .process tbody th, .process tbody td { height: 11.4mm; text-align: center; }
  .process tbody th { font-size: 4.2mm; font-weight: 700; }
</style></head><body>${pages.join('')}</body></html>`
}

export function printMoveTags(tags: MoveTag[]) {
  if (tags.length) printHtml(moveTagDocument(tags))
}
