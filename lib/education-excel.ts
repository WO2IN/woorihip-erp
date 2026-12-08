import ExcelJS from 'exceljs'
import { columnLetter } from './excel-utils'

/** 교육일지 목록 엑셀 한 줄 (원본 교육관리시스템의 '목록 엑셀' 칸) */
export interface EduJournalExcelRow {
  no: string
  date: string
  dateEnd: string
  cat: string
  type: string
  subject: string
  instType: string
  inst: string
  target: string
  hours: number | ''
  attend: string
  place: string
  content: string
}

const FONT = '맑은 고딕'
const INDIGO = 'FF4338CA'
const INDIGO_SOFT = 'FFEEF2FF'
const BODY = 'FF1E293B'
const MUTED = 'FF64748B'
const LINE = 'FFD1D5DB'
const ZEBRA = 'FFF8FAFC'
const thin = { style: 'thin' as const, color: { argb: LINE } }

const COLUMNS: { header: string; key: keyof EduJournalExcelRow; width: number; align: 'left' | 'center' | 'right'; wrap?: boolean }[] = [
  { header: 'No.', key: 'no', width: 15, align: 'center' },
  { header: '교육일자', key: 'date', width: 12, align: 'center' },
  { header: '종료일', key: 'dateEnd', width: 12, align: 'center' },
  { header: '구분', key: 'cat', width: 12, align: 'center' },
  { header: '교육구분', key: 'type', width: 14, align: 'center' },
  { header: '교육과목', key: 'subject', width: 30, align: 'center', wrap: true },
  { header: '강사구분', key: 'instType', width: 12, align: 'center' },
  { header: '강사', key: 'inst', width: 18, align: 'center', wrap: true },
  { header: '교육대상', key: 'target', width: 18, align: 'center', wrap: true },
  { header: '교육시간(h)', key: 'hours', width: 14, align: 'center' },
  { header: '참석인원', key: 'attend', width: 12, align: 'center' },
  { header: '장소', key: 'place', width: 14, align: 'center' },
  { header: '교육내용', key: 'content', width: 60, align: 'left', wrap: true },
]

export async function buildEduJournalWorkbook(rows: EduJournalExcelRow[], subtitle: string, exportedAt = new Date()) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'WOORI-HIP'
  workbook.created = exportedAt
  const count = COLUMNS.length
  const lastColumn = columnLetter(count)
  const sheet = workbook.addWorksheet('교육일지', {
    views: [{ state: 'frozen', ySplit: 3, showGridLines: false }],
    properties: { tabColor: { argb: INDIGO }, defaultRowHeight: 22 },
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:3' },
  })
  sheet.columns = COLUMNS.map((column) => ({ key: column.key, width: column.width }))

  sheet.mergeCells(1, 1, 1, count)
  const title = sheet.getCell(1, 1)
  title.value = '교육일지 목록'
  title.font = { name: FONT, size: 16, bold: true, color: { argb: INDIGO } }
  title.alignment = { vertical: 'middle', indent: 1 }
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INDIGO_SOFT } }
  sheet.getRow(1).height = 34

  sheet.mergeCells(2, 1, 2, count)
  const meta = sheet.getCell(2, 1)
  meta.value = `출력 ${exportedAt.toLocaleString('ko-KR', { hour12: false })}    ${rows.length.toLocaleString('ko-KR')}건    ${subtitle}`
  meta.font = { name: FONT, size: 9, color: { argb: MUTED } }
  meta.alignment = { vertical: 'middle', indent: 1 }

  const header = sheet.getRow(3)
  header.height = 26
  COLUMNS.forEach((column, index) => {
    const cell = header.getCell(index + 1)
    cell.value = column.header
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INDIGO } }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
  })

  rows.forEach((data, rowIndex) => {
    const row = sheet.getRow(rowIndex + 4)
    COLUMNS.forEach((column, columnIndex) => {
      const cell = row.getCell(columnIndex + 1)
      const raw = data[column.key]
      cell.value = raw === '' ? '' : raw
      cell.border = { top: thin, left: thin, bottom: thin, right: thin }
      cell.alignment = { vertical: column.key === 'content' ? 'top' : 'middle', horizontal: column.align, indent: column.align === 'left' ? 1 : 0, wrapText: column.wrap }
      cell.font = { name: FONT, size: 10, bold: column.key === 'subject', color: { argb: BODY } }
      if (rowIndex % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA } }
      if (column.key === 'hours' && typeof raw === 'number') cell.numFmt = '0.0#'
    })
  })

  const lastRow = Math.max(3, rows.length + 3)
  sheet.autoFilter = `A3:${lastColumn}${lastRow}`
  return workbook.xlsx.writeBuffer()
}
