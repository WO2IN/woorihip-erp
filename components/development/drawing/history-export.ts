'use client'

import { dayTime, current } from '@/components/development/drawing/shared'
import { localIsoDate } from '@/lib/date-nav'
import { type Drawing } from '@/lib/drawings'

const HEADS = ['Rev', '상태', '개정사항', '특이사항', '담당자', '개정일자', '재질', '도금스펙', '등록자', '등록일시', '파일']

/** 새것부터 한 줄씩. 표시 순서는 도면 이력 창과 같다. */
function lines(drawing: Drawing) {
  const latest = current(drawing)
  return [...drawing.revisions].reverse().map((revision) => [
    `Rev.${revision.rev}`,
    revision.id === latest.id ? '최신' : '구본',
    revision.note || (revision === drawing.revisions[0] ? '최초 등록' : ''),
    revision.remark ?? '',
    revision.owner ?? '',
    revision.changeDate || '',
    revision.material ?? '',
    revision.platingSpec ?? '',
    revision.registeredBy,
    dayTime(revision.registeredAt),
    revision.fileName,
  ])
}

const fileLabel = (drawing: Drawing) => `도면이력_${drawing.company}_${drawing.product}_${localIsoDate()}`.replace(/[\\/:*?"<>|\s]+/g, '_')

export async function downloadHistoryExcel(drawing: Drawing) {
  const { Workbook } = await import('exceljs')
  const book = new Workbook()
  const sheet = book.addWorksheet('개정 이력')
  const widths = [9, 8, 34, 30, 11, 13, 16, 20, 11, 18, 36]
  widths.forEach((width, index) => { sheet.getColumn(index + 1).width = width })

  sheet.mergeCells(1, 1, 1, HEADS.length)
  const title = sheet.getCell(1, 1)
  title.value = `도면 개정 이력 – ${drawing.company} · ${drawing.product}`
  title.font = { name: '맑은 고딕', size: 14, bold: true }
  sheet.getRow(1).height = 28
  sheet.mergeCells(2, 1, 2, HEADS.length)
  sheet.getCell(2, 1).value = `도면번호 ${drawing.drawingNo || '-'}  /  최신 Rev.${current(drawing).rev}  /  개정 ${drawing.revisions.length - 1}회  /  출력일 ${localIsoDate()}`
  sheet.getCell(2, 1).font = { name: '맑은 고딕', size: 10, color: { argb: 'FF666666' } }

  const head = sheet.getRow(4)
  head.values = HEADS
  head.eachCell((cell) => {
    cell.font = { name: '맑은 고딕', bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
  })
  head.height = 22
  const border = { style: 'thin', color: { argb: 'FFCBD5E1' } } as const
  lines(drawing).forEach((values, index) => {
    const row = sheet.getRow(5 + index)
    row.values = values
    const old = values[1] === '구본'
    row.eachCell((cell, column) => {
      cell.font = { name: '맑은 고딕', size: 10.5, bold: !old && column === 3, color: { argb: old ? 'FF64748B' : 'FF000000' } }
      cell.alignment = { vertical: 'middle', horizontal: column === 3 || column === 4 || column === 8 || column === 11 ? 'left' : 'center', wrapText: true }
      cell.border = { top: border, left: border, bottom: border, right: border }
    })
  })
  sheet.views = [{ state: 'frozen', ySplit: 4 }]
  sheet.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 }

  saveBook(await book.xlsx.writeBuffer(), `${fileLabel(drawing)}.xlsx`)
}

function saveBook(buffer: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

const esc = (value: string) => value.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char)

/** 표 하나만 담은 인쇄용 창을 따로 열어 인쇄한다. dim 은 흐리게 찍을 줄, left 는 왼쪽 정렬 열. */
function printTable(title: string, meta: string, heads: string[], rows: string[][], left: number[], dim: (row: string[]) => boolean) {
  const body = rows.map((values) => `<tr class="${dim(values) ? 'old' : ''}">${values.map((value, index) => `<td class="${left.includes(index) ? 'left' : ''}">${esc(value)}</td>`).join('')}</tr>`).join('')
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
@page { size: A4 landscape; margin: 12mm }
* { box-sizing: border-box }
body { font-family: 'Malgun Gothic', 'Noto Sans KR', sans-serif; color: #111; font-size: 12.5px; margin: 0 }
h1 { font-size: 20px; margin: 0 0 4px }
.meta { color: #555; margin-bottom: 12px }
table { width: 100%; border-collapse: collapse; table-layout: auto }
th { background: #0f766e; color: #fff; padding: 7px 6px; border: 1px solid #0f766e; white-space: nowrap }
td { padding: 7px 6px; border: 1px solid #cbd5e1; text-align: center; vertical-align: middle; word-break: break-all }
td.left { text-align: left }
tr.old td { color: #64748b }
tr { page-break-inside: avoid }
thead { display: table-header-group }
</style></head><body>
<h1>${esc(title)}</h1>
<div class="meta">${esc(meta)}</div>
<table><thead><tr>${heads.map((head) => `<th>${head}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
</body></html>`
  // 새 창을 띄우지 않고, 화면에 안 보이는 틀 안에서 인쇄한다.
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  frame.srcdoc = html
  frame.onload = () => {
    const view = frame.contentWindow
    if (!view) return
    const cleanup = () => frame.remove()
    view.addEventListener('afterprint', cleanup)
    window.setTimeout(cleanup, 120_000)
    view.focus()
    view.print()
  }
  document.body.appendChild(frame)
  return true
}

export function printHistory(drawing: Drawing) {
  return printTable(
    `도면 개정 이력 – ${drawing.company} · ${drawing.product}`,
    `도면번호 ${drawing.drawingNo || '-'}  |  최신 Rev.${current(drawing).rev}  |  개정 ${drawing.revisions.length - 1}회  |  출력일 ${localIsoDate()}`,
    HEADS, lines(drawing), [2, 3], (row) => row[1] === '구본',
  )
}

// ── 목록 (메인 화면) ─────────────────────────────────────────────

const LIST_HEADS = ['업체명', '품명', '도면번호', '최신 Rev', '개정일자', '재질', '도금스펙', '담당자', '개정사항', '특이사항', '개정 횟수', '최초 등록']

function listLines(rows: Drawing[]) {
  return rows.map((drawing) => {
    const now = current(drawing)
    return [drawing.company, drawing.product, drawing.drawingNo, `Rev.${now.rev}`, now.changeDate || '', now.material ?? '', now.platingSpec ?? '', now.owner ?? '', now.note, now.remark ?? '', `${drawing.revisions.length - 1}회`, dayTime(drawing.revisions[0].registeredAt)]
  })
}

export async function downloadListExcel(rows: Drawing[]) {
  const { Workbook } = await import('exceljs')
  const book = new Workbook()
  const sheet = book.addWorksheet('도면 목록')
  ;[16, 22, 14, 10, 13, 16, 20, 11, 30, 26, 10, 18].forEach((width, index) => { sheet.getColumn(index + 1).width = width })
  sheet.mergeCells(1, 1, 1, LIST_HEADS.length)
  sheet.getCell(1, 1).value = '도면 이력관리 목록'
  sheet.getCell(1, 1).font = { name: '맑은 고딕', size: 14, bold: true }
  sheet.getRow(1).height = 28
  sheet.mergeCells(2, 1, 2, LIST_HEADS.length)
  sheet.getCell(2, 1).value = `${rows.length}건  /  출력일 ${localIsoDate()}`
  sheet.getCell(2, 1).font = { name: '맑은 고딕', size: 10, color: { argb: 'FF666666' } }
  const head = sheet.getRow(4)
  head.values = LIST_HEADS
  head.eachCell((cell) => {
    cell.font = { name: '맑은 고딕', bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
  })
  head.height = 22
  const border = { style: 'thin', color: { argb: 'FFCBD5E1' } } as const
  listLines(rows).forEach((values, index) => {
    const row = sheet.getRow(5 + index)
    row.values = values
    row.eachCell((cell, column) => {
      cell.font = { name: '맑은 고딕', size: 10.5 }
      cell.alignment = { vertical: 'middle', horizontal: column === 9 || column === 10 ? 'left' : 'center', wrapText: true }
      cell.border = { top: border, left: border, bottom: border, right: border }
    })
  })
  sheet.views = [{ state: 'frozen', ySplit: 4 }]
  sheet.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  saveBook(await book.xlsx.writeBuffer(), `도면목록_${localIsoDate()}.xlsx`)
}

export function printList(rows: Drawing[]) {
  return printTable('도면 이력관리 목록', `${rows.length}건  |  출력일 ${localIsoDate()}`, LIST_HEADS, listLines(rows), [8, 9], () => false)
}
