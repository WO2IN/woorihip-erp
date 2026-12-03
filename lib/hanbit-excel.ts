import path from 'node:path'
import { readFile } from 'node:fs/promises'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import type { Report } from '@/components/shipment/outgoing-forms/sheet-parts'
import sharp from 'sharp'
import { hanbitCells } from '@/lib/hanbit-cells'
import { findHanbitModel, hanbitDrawingKey, hanbitWidth, type HanbitModel } from '@/lib/hanbit-models'
import { getSetting, setSetting } from '@/lib/records'
import { getStoredFile, putStoredFile, readStoredFileBytes, softDeleteStoredFile } from '@/lib/stored-files'
import type { HanbitBorder, HanbitLayout, HanbitLayoutCell, HanbitLayoutImage } from '@/lib/hanbit-layout'

/*
 * 한빛티앤아이 검사 성적서. 양식은 templates/hanbit-outgoing.xlsx 의 기본 시트(BASE_SHEET) 하나만 쓰고,
 * 모델마다 다른 도면 그림 · 모델 · 모델 NO · 측정 규격은 lib/hanbit-models.ts 에서 넣는다.
 * - buildHanbitWorkbook: 기본 시트에 모델 정보와 이번 성적서 값을 채운 엑셀 파일
 * - loadHanbitLayout: 화면에 양식을 그대로 그리기 위한 칸 크기·글자·테두리·병합·그림
 */

const TEMPLATE = path.join(process.cwd(), 'templates', 'hanbit-outgoing.xlsx')
const DRAWINGS = path.join(process.cwd(), 'templates', 'hanbit-drawings')
/** 고객 양식 원본 시트 중 기본으로 쓰는 것 (모든 모델이 같은 양식) */
const BASE_SHEET = '18.6'
/** 도면이 들어가는 자리: A9:R21 (0부터 센 칸 0~17, 줄 8~20) */
const DRAWING_BOX = { col: 0, colEnd: 18, row: 8, rowEnd: 21 }
/** 인쇄 여백 (mm). 양식 원래 여백(좌우 15 · 위 30 · 아래 18)은 아래가 많이 비어 조금 줄였다. A4 한 장에 맞춤은 그대로. */
const PRINT_MARGINS = { left: 10, right: 10, top: 20, bottom: 10 }
/**
 * A4 한 장에 맞추면 폭이 먼저 차서 아래가 빈다. 검사항목 줄(ITEM_ROWS)은 조금만(ITEM_STRETCH) 늘리고,
 * 남는 높이를 위쪽 줄(GROW_ROWS: 제목 · 결재 · 정보 칸 · 측정기 범례)에 나눠 높인다. 한 줄이 MAX_ROW_STRETCH 배를 넘지는 않는다.
 * 글씨는 양식 전체를 FONT_SCALE 배로 키운다. (칸 폭은 그대로)
 */
const GROW_ROWS = { from: 1, to: 23 }
const ITEM_ROWS = { from: 24, to: 41 }
const ITEM_STRETCH = 1.05
const MAX_ROW_STRETCH = 1.5
const FONT_SCALE = 1.1
const PX_PER_MM = 96 / 25.4

/** 기본 시트의 줄 높이 · 글씨 크기를 키운다 (엑셀 파일 · 화면 같게). */
function enlargeSheet(sheet: ExcelJS.Worksheet) {
  const area = parseRange(sheet.pageSetup.printArea ?? '') ?? { left: 1, top: 1, right: sheet.columnCount, bottom: sheet.rowCount }
  const height = (row: number) => sheet.getRow(row).height ?? sheet.properties.defaultRowHeight ?? 15
  const width = Array.from({ length: area.right - area.left + 1 }, (_, index) => columnPx(sheet.getColumn(area.left + index).width ?? 8.38)).reduce((sum, size) => sum + size, 0)
  const rows = Array.from({ length: area.bottom - area.top + 1 }, (_, index) => area.top + index)
  const inRange = (row: number, range: { from: number; to: number }) => row >= range.from && row <= range.to
  const sum = (list: number[]) => list.reduce((total, row) => total + rowPx(height(row)), 0)

  for (const row of rows.filter((row) => inRange(row, ITEM_ROWS))) sheet.getRow(row).height = Math.round(height(row) * ITEM_STRETCH * 100) / 100
  // 폭으로 정해지는 배율에서 쓸 수 있는 높이(px) 중 남는 것을 위쪽 줄에 나눈다.
  const scale = ((210 - PRINT_MARGINS.left - PRINT_MARGINS.right) * PX_PER_MM) / width
  const available = ((297 - PRINT_MARGINS.top - PRINT_MARGINS.bottom) * PX_PER_MM) / scale
  const grow = rows.filter((row) => inRange(row, GROW_ROWS))
  const factor = Math.max(1, Math.min(MAX_ROW_STRETCH, 1 + (available - sum(rows)) / sum(grow)))
  for (const row of grow) sheet.getRow(row).height = Math.round(height(row) * factor * 100) / 100

  // 같은 서식의 칸들은 글씨 설정을 함께 쓰므로, 원래 크기를 먼저 모두 읽고 나서 바꾼다 (두 번 키워지지 않게).
  const fonts: { cell: ExcelJS.Cell; font: Partial<ExcelJS.Font> }[] = []
  for (const row of rows) {
    for (let col = area.left; col <= area.right; col += 1) {
      const cell = sheet.getCell(row, col)
      fonts.push({ cell, font: { ...(cell.font ?? {}) } })
    }
  }
  for (const { cell, font } of fonts) cell.font = { ...font, size: Math.round((font.size ?? 11) * FONT_SCALE * 2) / 2 }
}

/** 제목 칸(H1)의 두 번째 줄 'Inspection Report' 글자색 (엑셀 기본 파랑) */
export const HANBIT_TITLE_BLUE = '#0070C0'

/** 이 줄보다 위 그림(로고)만 양식에서 그대로 쓰고, 아래 그림(예전 도면)은 모델 도면으로 바꾼다. */
const DRAWING_FROM_ROW = 5

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') {
    if ('richText' in value) return value.richText.map((part) => part.text).join('')
    if ('result' in value) return value.result === undefined || value.result === null ? '' : String(value.result)
    if (value instanceof Date) return value.toISOString().slice(0, 10)
    return ''
  }
  return String(value)
}

/** 품명에 맞는 모델. 목록에 없으면 모델 · 모델 NO · 도면이 빈 모델 (양식은 그대로, 도면은 화면에서 넣는다). */
function modelFor(report: Pick<Report, 'product' | 'spec'>): HanbitModel {
  const product = report.product || report.spec
  return findHanbitModel(product) ?? { width: hanbitWidth(product) ?? 0, model: '', modelNo: '', drawing: '' }
}

/** 화면에서 넣은 도면: 설정에 (도면 열쇠 → 저장 파일 id) 로 둔다. HIDDEN 은 '도면 없음'으로 지운 것 (모델 기본 도면도 숨긴다). */
const UPLOADED_DRAWINGS = 'hanbitDrawings'
const HIDDEN = 'none'

async function uploadedDrawings() {
  return getSetting<Record<string, string>>(UPLOADED_DRAWINGS, {})
}

/** 화면에서 넣은 도면 그림을 저장한다. PNG 로 바꾸고 너무 크면 줄인다. 같은 열쇠의 예전 그림은 지운다. */
export async function saveHanbitDrawing(product: string, file: Buffer, user: { id: string; displayName: string }) {
  const key = hanbitDrawingKey(product)
  if (!key) throw new Error('품명을 먼저 고르세요.')
  const png = await sharp(file).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).png().toBuffer()
  const stored = await putStoredFile({
    domain: 'shipment',
    category: 'hanbit-drawing',
    buffer: png,
    mime: 'image/png',
    ext: 'png',
    originalName: `한빛도면_${key}.png`,
    ownerType: 'hanbit-drawing',
    ownerId: key,
    uploadedBy: user.id,
    uploadedByName: user.displayName,
  })
  const map = await uploadedDrawings()
  const previous = map[key]
  await setSetting(UPLOADED_DRAWINGS, { ...map, [key]: stored.id })
  if (previous && previous !== HIDDEN) await softDeleteStoredFile(previous)
  return key
}

/** 도면 지우기: 화면에서 넣은 그림은 지우고, 모델 기본 도면도 이 폭에서는 숨겨 도면 자리를 비운다. */
export async function deleteHanbitDrawing(product: string) {
  const key = hanbitDrawingKey(product)
  if (!key) throw new Error('품명을 먼저 고르세요.')
  const map = await uploadedDrawings()
  const previous = map[key]
  await setSetting(UPLOADED_DRAWINGS, { ...map, [key]: HIDDEN })
  if (previous && previous !== HIDDEN) await softDeleteStoredFile(previous)
  return key
}

/** 기본 양식 시트에 모델 정보(모델 · 모델 NO · 다른 규격)를 넣는다. */
function baseSheet(book: ExcelJS.Workbook, model: HanbitModel) {
  const sheet = book.worksheets.find((item) => item.name.trim() === BASE_SHEET)
  if (!sheet) throw new Error(`한빛 양식 파일에 기본 시트 '${BASE_SHEET}'가 없습니다.`)
  sheet.getCell('H6').value = model.model || null
  sheet.getCell('P6').value = model.modelNo || null
  if (model.specs?.plating) sheet.getCell('J28').value = model.specs.plating
  if (model.specs?.density) sheet.getCell('J30').value = model.specs.density
  enlargeSheet(sheet)
  return sheet
}

/** 도면 그림: 화면에서 넣은 것이 있으면 그것, 없으면 모델 목록의 도면, 둘 다 없으면 없음(빈 도면 자리). */
async function drawingOf(report: Pick<Report, 'product' | 'spec'>, model: HanbitModel) {
  const fileId = (await uploadedDrawings())[hanbitDrawingKey(report.product || report.spec)]
  if (fileId === HIDDEN) return null
  const row = fileId ? await getStoredFile(fileId) : null
  const uploaded = row ? await readStoredFileBytes(row).catch(() => null) : null
  const buffer = uploaded?.length ? uploaded : model.drawing ? await readFile(path.join(DRAWINGS, model.drawing)).catch(() => null) : null
  if (!buffer) return null
  const meta = await sharp(buffer).metadata()
  return { buffer, width: meta.width ?? 1, height: meta.height ?? 1, version: uploaded?.length ? `u${fileId}` : `m${buffer.length}`, uploaded: !!uploaded?.length }
}

/** 도면 자리(A9:R21) 전체 (px) */
function drawingArea(cols: number[], rows: number[]) {
  const sum = (sizes: number[], from: number, to: number) => sizes.slice(from, to).reduce((total, size) => total + size, 0)
  return { x: sum(cols, 0, DRAWING_BOX.col), y: sum(rows, 0, DRAWING_BOX.row), width: sum(cols, DRAWING_BOX.col, DRAWING_BOX.colEnd), height: sum(rows, DRAWING_BOX.row, DRAWING_BOX.rowEnd) }
}

/** 도면 자리(A9:R21) 안에 비율을 지켜 가운데 놓는다. 값은 px (엑셀 100% 기준). */
function fitDrawing(cols: number[], rows: number[], image: { width: number; height: number }) {
  const pad = 6
  const area = drawingArea(cols, rows)
  const box = { x: area.x, y: area.y, w: area.width, h: area.height }
  const scale = Math.min((box.w - pad * 2) / image.width, (box.h - pad * 2) / image.height)
  const width = image.width * scale
  const height = image.height * scale
  return { x: box.x + (box.w - width) / 2, y: box.y + (box.h - height) / 2, width, height }
}

/** px 위치를 엑셀 칸 좌표(0부터, 소수점은 칸 안 위치)로 */
function toCell(sizes: number[], px: number) {
  let left = px
  for (let index = 0; index < sizes.length; index += 1) {
    if (left < sizes[index]) return index + left / sizes[index]
    left -= sizes[index]
  }
  return sizes.length
}

function sheetSizes(sheet: ExcelJS.Worksheet, columns: number, rowCount: number) {
  return {
    cols: Array.from({ length: columns }, (_, index) => columnPx(sheet.getColumn(index + 1).width ?? 8.38)),
    rows: Array.from({ length: rowCount }, (_, index) => rowPx(sheet.getRow(index + 1).height ?? sheet.properties.defaultRowHeight ?? 15)),
  }
}

/** 숫자로 읽히면 숫자로 (엑셀 칸 서식이 숫자라서), 아니면 글자로 */
function cellValue(value: string): ExcelJS.CellValue {
  const text = value.trim()
  if (!text) return null
  const plain = text.replace(/,/g, '')
  return /^-?\d+(?:\.\d+)?$/.test(plain) ? Number(plain) : value
}

export async function buildHanbitWorkbook(report: Report, writerName: string) {
  const model = modelFor(report)
  const book = new ExcelJS.Workbook()
  await book.xlsx.readFile(TEMPLATE)
  const sheet = baseSheet(book, model)
  for (const other of [...book.worksheets]) if (other !== sheet) book.removeWorksheet(other.id)

  // 예전 도면 그림을 빼고 모델 도면을 도면 자리에 넣는다 (로고는 그대로).
  const media = sheet as unknown as { _media: { type: string; range?: { tl?: { nativeRow?: number; row?: number } } }[] }
  media._media = media._media.filter((item) => item.type !== 'image' || (item.range?.tl?.nativeRow ?? item.range?.tl?.row ?? 0) < DRAWING_FROM_ROW)
  const drawing = await drawingOf(report, model)
  if (drawing) {
    const { cols, rows } = sheetSizes(sheet, 40, 60)
    const place = fitDrawing(cols, rows, drawing)
    const imageId = book.addImage({ buffer: drawing.buffer as unknown as ExcelJS.Buffer, extension: 'png' })
    sheet.addImage(imageId, {
      tl: { col: toCell(cols, place.x), row: toCell(rows, place.y) },
      ext: { width: place.width, height: place.height },
      editAs: 'oneCell',
    } as unknown as ExcelJS.ImageRange)
  }

  // 지운 시트들의 그림이 파일 안에 남지 않게, 이 시트가 쓰는 그림만 남기고 번호를 다시 매긴다.
  const store = book as unknown as { media: unknown[] }
  const items = media._media as { type: string; imageId?: number | string }[]
  const used = [...new Set(items.filter((item) => item.type === 'image').map((item) => Number(item.imageId)))]
  store.media = used.map((id) => store.media[id])
  for (const item of items) if (item.type === 'image') item.imageId = String(used.indexOf(Number(item.imageId)))

  const cells = hanbitCells(report, writerName, (address) => cellText(sheet.getCell(address).value))
  for (const [address, value] of Object.entries(cells)) sheet.getCell(address).value = cellValue(value)

  // 제목: 'Inspection Report' 줄만 파란 글씨
  const title = sheet.getCell('H1')
  const [korean, ...english] = cellText(title.value).split('\n')
  if (english.length) {
    const font = { ...(title.font ?? {}) }
    title.value = { richText: [{ text: `${korean}\n`, font }, { text: english.join('\n'), font: { ...font, color: { argb: `FF${HANBIT_TITLE_BLUE.slice(1)}` } } }] }
  }

  // 인쇄 여백 (화면 인쇄와 같게)
  const inch = (mm: number) => mm / 25.4
  sheet.pageSetup.margins = {
    ...(sheet.pageSetup.margins ?? { header: 0, footer: 0 }),
    left: inch(PRINT_MARGINS.left), right: inch(PRINT_MARGINS.right), top: inch(PRINT_MARGINS.top), bottom: inch(PRINT_MARGINS.bottom),
  } as ExcelJS.Margins

  const buffer = Buffer.from(await book.xlsx.writeBuffer())
  const lot = [report.lotNo.trim(), report.lotRange.trim()].filter(Boolean).join('-')
  const filename = `한빛티앤아이_검사성적서_${model.width ? `${model.width}mm` : hanbitDrawingKey(report.product || report.spec)}_${lot || report.issuedOn || 'draft'}.xlsx`
  return { buffer, filename }
}

// ─── 화면에 그리기 위한 양식 모양 ──────────────────────────────────────────────

/** 엑셀 열 폭(글자 수) → px. 맑은 고딕 11 기준 숫자 폭 8px + 여백 5px */
const columnPx = (width: number) => Math.round(width * 8 + 5)
/** 줄 높이 pt → px */
const rowPx = (height: number) => (height * 96) / 72
const EMU_PER_PX = 9525

type Range = { left: number; top: number; right: number; bottom: number }

function columnIndex(letters: string) {
  return letters.split('').reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0)
}

function parseRange(range: string): Range | null {
  const match = range.replace(/\$/g, '').match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/)
  if (!match) return null
  return { left: columnIndex(match[1]), top: Number(match[2]), right: columnIndex(match[3]), bottom: Number(match[4]) }
}

function borderOf(side: Partial<ExcelJS.Border> | undefined): HanbitBorder | undefined {
  const style = side?.style
  if (!style) return undefined
  if (style === 'double') return 'double'
  if (style === 'medium' || style === 'mediumDashed' || style === 'mediumDashDot' || style === 'mediumDashDotDot') return 'medium'
  if (style === 'thick') return 'thick'
  if (style === 'dotted') return 'dotted'
  if (style === 'hair') return 'hair'
  if (style === 'dashed' || style === 'dashDot' || style === 'dashDotDot' || style === 'slantDashDot') return 'dashed'
  return 'thin'
}

/** 숫자 칸 서식 중 양식에 쓰인 것들 (0.000 · #,##0 · 0.0 등) */
function formatNumber(value: number, numFmt: string | undefined) {
  const format = (numFmt ?? '').split(';')[0]
  const decimals = format.match(/0\.(0+)/)?.[1].length
  const text = decimals !== undefined ? value.toFixed(decimals) : String(value)
  return format.includes('#,##') ? Number(text).toLocaleString('en-US', { minimumFractionDigits: decimals ?? 0 }) : text
}

function displayText(cell: ExcelJS.Cell) {
  const value = cell.value
  if (typeof value === 'number') return formatNumber(value, cell.numFmt)
  if (value && typeof value === 'object' && 'result' in value && typeof value.result === 'number') return formatNumber(value.result, cell.numFmt)
  return cellText(value)
}

function colorOf(color: Partial<ExcelJS.Color> | undefined) {
  const argb = color?.argb
  return argb && argb.length === 8 ? `#${argb.slice(2)}` : '#000000'
}

/** 시트의 그림: 엑셀 안의 drawing XML 을 직접 읽는다 (잘라 쓴 그림의 자르기 비율까지). */
async function sheetImages(zip: JSZip, sheetName: string, cols: number[], rows: number[]): Promise<HanbitLayoutImage[]> {
  const read = async (file: string) => (await zip.file(file)?.async('string')) ?? ''
  const rels = (xml: string) => new Map([...xml.matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map((match) => [match[1], match[2]]))
  const resolve = (base: string, target: string) => path.posix.normalize(path.posix.join(path.posix.dirname(base), target)).replace(/^\//, '')
  const relsFile = (file: string) => file.replace(/([^/]+)$/, '_rels/$1.rels')

  const workbook = await read('xl/workbook.xml')
  const sheetRid = [...workbook.matchAll(/<sheet [^>]*name="([^"]*)"[^>]*r:id="([^"]+)"/g)].find((match) => match[1].trim() === sheetName.trim())?.[2]
  const sheetTarget = sheetRid ? rels(await read('xl/_rels/workbook.xml.rels')).get(sheetRid) : undefined
  if (!sheetTarget) return []
  const sheetFile = resolve('xl/workbook.xml', sheetTarget)
  const drawingRid = (await read(sheetFile)).match(/<drawing r:id="([^"]+)"/)?.[1]
  const drawingTarget = drawingRid ? rels(await read(relsFile(sheetFile))).get(drawingRid) : undefined
  if (!drawingTarget) return []
  const drawingFile = resolve(sheetFile, drawingTarget)
  const drawing = await read(drawingFile)
  const drawingRels = rels(await read(relsFile(drawingFile)))

  const colLeft = (index: number) => cols.slice(0, index).reduce((sum, width) => sum + width, 0)
  const rowTop = (index: number) => rows.slice(0, index).reduce((sum, height) => sum + height, 0)
  const images: HanbitLayoutImage[] = []
  // 그림은 두 칸 사이(twoCellAnchor)나 한 칸 + 크기(oneCellAnchor)로 붙어 있다.
  for (const anchor of drawing.match(/<xdr:(?:twoCellAnchor|oneCellAnchor)[\s\S]*?<\/xdr:(?:twoCellAnchor|oneCellAnchor)>/g) ?? []) {
    if (!anchor.includes('<xdr:pic>')) continue
    const point = (tag: 'from' | 'to') => {
      const block = anchor.match(new RegExp(`<xdr:${tag}>([\\s\\S]*?)</xdr:${tag}>`))?.[1] ?? ''
      const num = (name: string) => Number(block.match(new RegExp(`<xdr:${name}>(\\d+)</xdr:${name}>`))?.[1] ?? 0)
      return { col: num('col'), colOff: num('colOff'), row: num('row'), rowOff: num('rowOff') }
    }
    const from = point('from')
    const to = point('to')
    // 인쇄 영역 밖(오른쪽 메모 칸 등)의 그림과 예전 도면은 뺀다 (도면은 모델 도면으로 넣는다).
    if (from.col >= cols.length || from.row >= rows.length || from.row >= DRAWING_FROM_ROW) continue
    const media = drawingRels.get(anchor.match(/r:embed="([^"]+)"/)?.[1] ?? '')
    const bytes = media ? await zip.file(resolve(drawingFile, media))?.async('base64') : undefined
    if (!media || !bytes) continue
    const rect = anchor.match(/<a:srcRect([^/]*)\/>/)?.[1] ?? ''
    const crop = (side: string) => Number(rect.match(new RegExp(`\\b${side}="(-?\\d+)"`))?.[1] ?? 0) / 100000
    const x = colLeft(from.col) + from.colOff / EMU_PER_PX
    const y = rowTop(from.row) + from.rowOff / EMU_PER_PX
    const ext = anchor.match(/<xdr:ext cx="(\d+)" cy="(\d+)"/)
    const right = ext ? x + Number(ext[1]) / EMU_PER_PX : to.col < cols.length ? colLeft(to.col) + to.colOff / EMU_PER_PX : colLeft(cols.length)
    const bottom = ext ? y + Number(ext[2]) / EMU_PER_PX : to.row < rows.length ? rowTop(to.row) + to.rowOff / EMU_PER_PX : rowTop(rows.length)
    images.push({
      src: `data:${media.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'};base64,${bytes}`,
      x,
      y,
      width: right - x,
      height: bottom - y,
      crop: { l: crop('l'), t: crop('t'), r: crop('r'), b: crop('b') },
    })
  }
  return images
}

const layoutCache = new Map<string, HanbitLayout>()

export async function loadHanbitLayout(report: Pick<Report, 'product' | 'spec'>): Promise<HanbitLayout> {
  const model = modelFor(report)
  const bytes = await readFile(TEMPLATE)
  const drawing = await drawingOf(report, model)
  // 양식이나 도면이 바뀌면 다시 읽는다.
  const key = `${hanbitDrawingKey(report.product || report.spec)}:${model.model}:${bytes.length}:${drawing?.version ?? 'none'}`
  const cached = layoutCache.get(key)
  if (cached) return cached
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(bytes as unknown as ExcelJS.Buffer)
  const sheet = baseSheet(book, model)

  const area = parseRange(sheet.pageSetup.printArea ?? '') ?? { left: 1, top: 1, right: sheet.columnCount, bottom: sheet.rowCount }
  const cols = Array.from({ length: area.right - area.left + 1 }, (_, index) => columnPx(sheet.getColumn(area.left + index).width ?? 8.38))
  const rows = Array.from({ length: area.bottom - area.top + 1 }, (_, index) => rowPx(sheet.getRow(area.top + index).height ?? sheet.properties.defaultRowHeight ?? 15))

  // 병합 범위: 왼쪽 위 칸이 대표, 나머지 칸은 그리지 않는다.
  const merges = ((sheet.model as unknown as { merges?: string[] }).merges ?? []).map(parseRange).filter((range): range is Range => !!range)
  const covered = new Set<string>()
  const mergeAt = new Map<string, Range>()
  for (const range of merges) {
    mergeAt.set(`${range.top}:${range.left}`, range)
    for (let r = range.top; r <= range.bottom; r += 1) for (let c = range.left; c <= range.right; c += 1) if (r !== range.top || c !== range.left) covered.add(`${r}:${c}`)
  }

  const cells: HanbitLayoutCell[] = []
  for (let r = area.top; r <= area.bottom; r += 1) {
    for (let c = area.left; c <= area.right; c += 1) {
      if (covered.has(`${r}:${c}`)) continue
      const range = mergeAt.get(`${r}:${c}`)
      const bottom = Math.min(range?.bottom ?? r, area.bottom)
      const right = Math.min(range?.right ?? c, area.right)
      const cell = sheet.getCell(r, c)
      // 병합 칸의 바깥 테두리는 가장자리 칸들에 나뉘어 있다: 위·왼쪽은 대표 칸, 아래는 맨 아래 줄, 오른쪽은 맨 오른쪽 칸.
      const border = {
        top: borderOf(cell.border?.top),
        left: borderOf(cell.border?.left),
        bottom: borderOf(sheet.getCell(bottom, c).border?.bottom),
        right: borderOf(sheet.getCell(r, right).border?.right),
      }
      const text = displayText(cell)
      const font = cell.font ?? {}
      cells.push({
        address: cell.address,
        row: r - area.top,
        col: c - area.left,
        rowSpan: bottom - r + 1,
        colSpan: right - c + 1,
        text,
        font: {
          name: font.name ?? '맑은 고딕',
          size: font.size ?? 11,
          bold: font.bold === true,
          italic: font.italic === true,
          underline: !!font.underline,
          color: colorOf(font.color),
        },
        align: {
          horizontal: cell.alignment?.horizontal ?? (typeof cell.value === 'number' ? 'right' : 'left'),
          vertical: cell.alignment?.vertical ?? 'bottom',
          wrap: cell.alignment?.wrapText === true,
        },
        border,
      })
    }
  }

  const layout: HanbitLayout = {
    sheet: model.width ? String(model.width) : '',
    registered: !!model.model,
    drawingArea: drawingArea(cols, rows),
    drawingUploaded: drawing?.uploaded ?? false,
    cols,
    rows,
    margins: PRINT_MARGINS,
    cells,
    images: [
      ...await sheetImages(await JSZip.loadAsync(bytes), sheet.name, cols, rows),
      ...(drawing ? [{ src: `data:image/png;base64,${drawing.buffer.toString('base64')}`, ...fitDrawing(cols, rows, drawing), crop: { l: 0, t: 0, r: 0, b: 0 } }] : []),
    ],
    hasDrawing: !!drawing,
  }
  layoutCache.set(key, layout)
  return layout
}
