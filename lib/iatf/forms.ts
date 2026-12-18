/*
 * 내부심사 서식(A4) 8종에 쓰는 자동 문구·집계와 서식 CSS.
 * 서식 화면은 components/quality/iatf/form-views.tsx 가 그리고, form-doc.tsx 가 입력을 받는다.
 */

import { deptsOf, isCar, paScored, paSum, gradeOf, stats, type Audit, type Find, type IatfState } from './model'

export function autoOpinion(S: IatfState, a: Audit) {
  const s = stats(a)
  const C = a.finds.filter(isCar)
  return `${a.checks.length}개 프로세스 ${s.done}개 항목을 심사한 결과, 적합률 ${s.rate ?? '-'}%이며 부적합 ${C.length}건(중 ${C.filter((f) => f.grade === '중부적합').length}, 경 ${C.filter((f) => f.grade === '경부적합').length}), 관찰사항 ${a.finds.filter((f) => f.grade === '관찰사항').length}건이 확인됨.`
    + (paScored(a) ? ` 공정·제품 심사 ${paSum(a)}점(${gradeOf(S, paSum(a))}).` : '')
    + ` 품질경영시스템은 ${C.some((f) => f.grade === '중부적합') ? '중부적합 사항에 대한 즉각적인 시정조치가 필요함.' : '전반적으로 효과적으로 실행·유지되고 있으며, 지적사항은 시정조치 후 유효성을 확인함.'}`
}
export const autoOFI = (a: Audit) => a.finds.filter((f) => !isCar(f)).map((f, i) => `${i + 1}) [${f.dept}/${f.cl}] ${f.txt || f.req}`).join('\n')
export function deptRows(a: Audit) {
  const ds = [...new Set([...a.checks.flatMap((g) => deptsOf(g)), ...a.finds.map((f) => f.dept)])].filter(Boolean)
  return ds.map((d) => {
    const F = a.finds.filter((f: Find) => f.dept === d)
    const c = (g: string) => F.filter((f) => f.grade === g).length
    return { d, maj: c('중부적합'), min: c('경부적합'), obs: c('관찰사항'), ofi: c('개선기회(OFI)') }
  })
}

/** 서식 CSS (예전 HTML 과 같은 값). .iatf-doc 안에서만 쓴다. */
export const FORM_CSS = `
.iatf-doc{font-family:"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif;color:#000}
.iatf-doc img{display:inline-block;max-width:none}
.iatf-doc p{margin:1em 0}
.iatf-doc .page{width:210mm;min-height:297mm;margin:0 auto 18px;background:#fff;color:#000;padding:12mm 12mm 14mm;box-shadow:0 2px 12px rgba(20,30,60,.15);position:relative;font-size:9.5pt;line-height:1.4;display:flex;flex-direction:column}
.iatf-doc .page .body{flex:1}
.iatf-doc table.f{width:100%;border-collapse:collapse;margin-bottom:3mm;table-layout:fixed}
.iatf-doc table.f th,.iatf-doc table.f td{border:1px solid #000;padding:3px 5px;vertical-align:middle;word-break:keep-all;overflow-wrap:anywhere}
.iatf-doc table.f th{background:#e9edf4;font-weight:700;text-align:center}
.iatf-doc table.f td.c{text-align:center}
.iatf-doc table.f thead{display:table-header-group}
.iatf-doc table.f tr{page-break-inside:avoid}
.iatf-doc .hd td{height:16mm}
.iatf-doc .hd .ttl{font-size:17pt;font-weight:700;text-align:center;letter-spacing:2px}
.iatf-doc .hd .fno{display:block;font-size:8pt;font-weight:400;letter-spacing:0;color:#333;margin-top:2px}
.iatf-doc .hd .ap{width:17mm;text-align:center;font-weight:700;background:#e9edf4;height:6mm}
.iatf-doc .hd .sg{height:13mm}
.iatf-doc .pf{display:flex;justify-content:space-between;font-size:8pt;border-top:1px solid #000;padding-top:2mm;margin-top:3mm}
.iatf-doc .ce{outline:none;min-height:1.4em;white-space:pre-wrap}
.iatf-doc .page .ce{background:#fffbe6;border-radius:2px}
.iatf-doc .page .ce:focus{background:#fff3c4;box-shadow:inset 0 0 0 1px #ef8a00}
.iatf-doc .ce.i{display:inline-block;min-width:3em}
.iatf-doc .ce.tall{min-height:18mm}.iatf-doc .ce.xl{min-height:30mm}
.iatf-doc .ck{cursor:pointer;white-space:nowrap;margin-right:8px;user-select:none}
.iatf-doc .dot{font-size:11pt;line-height:1}
.iatf-doc .vb{display:flex;align-items:flex-end;gap:5mm;height:34mm;padding:0 3mm;border-bottom:1px solid #000}
.iatf-doc .vb div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:8pt}
.iatf-doc .vb i{display:block;width:60%;background:#16357a}
.iatf-doc .vbl{display:flex;gap:5mm;padding:1mm 3mm 0}
.iatf-doc .vbl span{flex:1;text-align:center;font-size:8pt}
.iatf-doc .sec{font-weight:700;font-size:11pt;margin:3mm 0 1.5mm;color:#16357a}
.iatf-doc .imgbox{width:100%;height:100%;display:flex;align-items:center;justify-content:center;border:1px dashed #9aa3b2;cursor:pointer;color:#8a93a3;font-size:9pt;overflow:hidden;background:#fafbfd}
.iatf-doc .imgbox img{max-width:100%;max-height:100%;object-fit:contain}
#iatf-print-area{display:none}
@page iatf-a4{size:A4;margin:0}
@media print{
 body.iatf-printing{page:iatf-a4;background:#fff!important;margin:0!important}
 body.iatf-printing>*:not(#iatf-print-area){display:none!important}
 body.iatf-printing #iatf-print-area{display:block}
 #iatf-print-area .page{box-shadow:none;margin:0;width:210mm;min-height:296mm;page-break-after:always}
 #iatf-print-area .page:last-child{page-break-after:auto}
 #iatf-print-area .page .ce{background:none!important;box-shadow:none!important}
 #iatf-print-area table.f th,#iatf-print-area .hd .ap{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 #iatf-print-area .vb i{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 #iatf-print-area .imgbox{border:0;background:none}#iatf-print-area .imgbox span{visibility:hidden}
}
`

/** Word(.doc) 파일용 CSS: .iatf-doc 범위 없이 예전과 같은 규칙 */
export const WORD_CSS = FORM_CSS.split('\n').filter((line) => line.startsWith('.iatf-doc ')).map((line) => line.replace(/\.iatf-doc /g, '')).join('\n')
