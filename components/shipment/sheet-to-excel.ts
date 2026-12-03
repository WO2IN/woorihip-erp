'use client'

/*
 * 화면에 그려진 A4 서식(표 · 글자 · 그림)을 같은 모양의 엑셀 시트로 바꾼다.
 * 칸 위치는 화면에서 잰 좌표로 정한다: 모든 칸의 왼쪽·오른쪽 끝을 엑셀 열 경계로, 위·아래 끝을 행 경계로 쓰고
 * 칸마다 그 범위를 병합해 글자 · 굵기 · 정렬 · 배경 · 테두리를 옮긴다.
 */

import type { Borders, Cell, Worksheet } from 'exceljs'

/** 화면 서식 폭: 210mm (96dpi) */
const SHEET_PX = (210 / 25.4) * 96
/** 화면 서식은 글자가 작다 (인쇄 때 키운다). 엑셀에서는 이만큼 키운다. */
const FONT_SCALE = 1.4
/** 이보다 가까운 경계는 하나로 본다 (px) */
const SNAP = 3

type Box = { left: number; top: number; right: number; bottom: number }
type TextBox = Box & { el: HTMLElement; text: string }

function rectOf(el: Element, origin: DOMRect, scale: number): Box {
  const rect = el.getBoundingClientRect()
  return {
    left: (rect.left - origin.left) / scale,
    top: (rect.top - origin.top) / scale,
    right: (rect.right - origin.left) / scale,
    bottom: (rect.bottom - origin.top) / scale,
  }
}

function visible(el: Element) {
  const style = getComputedStyle(el)
  return style.display !== 'none' && style.visibility !== 'hidden' && !el.closest('.no-print')
}

/** 가까운 값끼리 묶어 경계 목록을 만든다. */
function edges(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const out: number[] = []
  for (const value of sorted) {
    if (out.length === 0 || value - out[out.length - 1] > SNAP) out.push(value)
  }
  return out
}

function nearest(list: number[], value: number) {
  let best = 0
  for (let index = 1; index < list.length; index += 1) {
    if (Math.abs(list[index] - value) < Math.abs(list[best] - value)) best = index
  }
  return best
}

function argb(color: string): string | null {
  const match = color.match(/rgba?\(([^)]+)\)/)
  if (!match) return null
  const [r, g, b, a = '1'] = match[1].split(/[,\s/]+/).filter(Boolean)
  if (Number(a) === 0) return null
  return `FF${[r, g, b].map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

function borderStyle(width: string, style: string) {
  const px = parseFloat(width)
  if (!px || style === 'none' || style === 'hidden') return null
  if (style === 'double') return 'double' as const
  if (style === 'dashed') return 'dashed' as const
  if (style === 'dotted') return 'dotted' as const
  return px >= 2 ? ('medium' as const) : ('thin' as const)
}

/** 셀 글자: 입력칸은 값을, 그 밖에는 화면에 보이는 글자를 쓴다. */
function textOf(el: HTMLElement) {
  const field = el.querySelector('input, textarea, select') as HTMLInputElement | null
  if (field && !el.innerText.trim()) return field.value
  return el.innerText.replace(/ /g, ' ').trim()
}

/** 표 밖의 글자 덩어리 (제목 등): 직접 글자를 가진 가장 바깥 요소 */
function looseTextBoxes(root: HTMLElement, origin: DOMRect, scale: number): TextBox[] {
  const out: TextBox[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node as HTMLElement
    if (el.closest('table') || !visible(el)) continue
    if (out.some((box) => box.el.contains(el))) continue
    const ownText = [...el.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim())
    if (!ownText) continue
    out.push({ ...rectOf(el, origin, scale), el, text: el.innerText.trim() })
  }
  return out
}

async function imageBase64(img: HTMLImageElement) {
  const response = await fetch(img.currentSrc || img.src)
  const blob = await response.blob()
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
  const extension = blob.type.includes('jpeg') || blob.type.includes('jpg') ? 'jpeg' : blob.type.includes('gif') ? 'gif' : 'png'
  return { base64: data, extension } as const
}

export async function sheetToExcel(root: HTMLElement, filename: string, sheetName = '성적서') {
  // 브라우저 번들은 default 없이 올 때가 있다.
  const mod = await import('exceljs')
  const ExcelJS = (mod.default ?? mod) as typeof mod.default
  const origin = root.getBoundingClientRect()
  // 화면 확대(zoom)와 상관없이 서식 기준 px 로 잰다.
  const scale = origin.width / SHEET_PX
  const rootStyle = getComputedStyle(root)
  const padLeft = parseFloat(rootStyle.paddingLeft) || 0
  const padTop = parseFloat(rootStyle.paddingTop) || 0

  const cells = [...root.querySelectorAll<HTMLElement>('td, th')].filter(visible)
  const loose = looseTextBoxes(root, origin, scale)
  const framed = [...root.querySelectorAll<HTMLElement>('div, section, header, footer')].filter((el) => {
    if (el.closest('table') || !visible(el)) return false
    const style = getComputedStyle(el)
    return ['Top', 'Right', 'Bottom', 'Left'].some((side) => borderStyle(style.getPropertyValue(`border-${side.toLowerCase()}-width`), style.getPropertyValue(`border-${side.toLowerCase()}-style`)))
  })
  const images = [...root.querySelectorAll<HTMLImageElement>('img')].filter((img) => visible(img) && img.complete && img.naturalWidth > 0)

  const cellBoxes = cells.map((el) => ({ el, ...rectOf(el, origin, scale) }))
  const framedBoxes = framed.map((el) => ({ el, ...rectOf(el, origin, scale) }))
  const all = [...cellBoxes, ...loose, ...framedBoxes]
  const xs = edges([padLeft, ...all.flatMap((box) => [box.left, box.right])])
  const ys = edges([padTop, ...all.flatMap((box) => [box.top, box.bottom])])

  const book = new ExcelJS.Workbook()
  const ws = book.addWorksheet(sheetName, {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, margins: { left: 0.2, right: 0.2, top: 0.3, bottom: 0.3, header: 0, footer: 0 } },
    views: [{ showGridLines: false }],
  })
  for (let index = 0; index < xs.length - 1; index += 1) {
    // 엑셀 열 너비: 대략 (px - 5) / 7
    ws.getColumn(index + 1).width = Math.max(0.5, (xs[index + 1] - xs[index] - 5) / 7)
  }
  for (let index = 0; index < ys.length - 1; index += 1) {
    ws.getRow(index + 1).height = Math.max(3, (ys[index + 1] - ys[index]) * 0.75)
  }

  const range = (box: Box) => {
    const c1 = nearest(xs, box.left)
    const c2 = nearest(xs, box.right) - 1
    const r1 = nearest(ys, box.top)
    const r2 = nearest(ys, box.bottom) - 1
    return c2 < c1 || r2 < r1 ? null : { c1: c1 + 1, c2: c2 + 1, r1: r1 + 1, r2: r2 + 1 }
  }
  const used = new Set<string>()
  const free = (r: { c1: number; c2: number; r1: number; r2: number }) => {
    for (let row = r.r1; row <= r.r2; row += 1) for (let col = r.c1; col <= r.c2; col += 1) if (used.has(`${row}:${col}`)) return false
    return true
  }
  const take = (r: { c1: number; c2: number; r1: number; r2: number }) => {
    for (let row = r.r1; row <= r.r2; row += 1) for (let col = r.c1; col <= r.c2; col += 1) used.add(`${row}:${col}`)
    if (r.c2 > r.c1 || r.r2 > r.r1) ws.mergeCells(r.r1, r.c1, r.r2, r.c2)
  }

  /** 범위 가장자리 셀에 테두리를 긋는다 (이미 있는 선은 지우지 않는다). */
  const outline = (r: { c1: number; c2: number; r1: number; r2: number }, style: CSSStyleDeclaration) => {
    const sides = {
      top: borderStyle(style.borderTopWidth, style.borderTopStyle),
      right: borderStyle(style.borderRightWidth, style.borderRightStyle),
      bottom: borderStyle(style.borderBottomWidth, style.borderBottomStyle),
      left: borderStyle(style.borderLeftWidth, style.borderLeftStyle),
    }
    const paint = (cell: Cell, side: keyof typeof sides) => {
      const kind = sides[side]
      if (!kind) return
      cell.border = { ...(cell.border ?? {}), [side]: { style: kind } } as Partial<Borders>
    }
    for (let col = r.c1; col <= r.c2; col += 1) {
      paint(ws.getCell(r.r1, col), 'top')
      paint(ws.getCell(r.r2, col), 'bottom')
    }
    for (let row = r.r1; row <= r.r2; row += 1) {
      paint(ws.getCell(row, r.c1), 'left')
      paint(ws.getCell(row, r.c2), 'right')
    }
  }

  const write = (r: { c1: number; c2: number; r1: number; r2: number }, el: HTMLElement, text: string, styleSource: HTMLElement) => {
    const cell = ws.getCell(r.r1, r.c1)
    cell.value = text
    const textStyle = getComputedStyle(styleSource)
    const size = parseFloat(textStyle.fontSize) || 8
    cell.font = {
      name: '맑은 고딕',
      size: Math.round(size * 0.75 * FONT_SCALE * 2) / 2,
      bold: Number(textStyle.fontWeight) >= 600,
      italic: textStyle.fontStyle === 'italic',
      color: { argb: argb(textStyle.color) ?? 'FF000000' },
    }
    const align = getComputedStyle(el).textAlign
    cell.alignment = {
      horizontal: align === 'center' ? 'center' : align === 'right' || align === 'end' ? 'right' : 'left',
      vertical: 'middle',
      wrapText: true,
    }
  }

  const fill = (r: { c1: number; c2: number; r1: number; r2: number }, color: string | null) => {
    if (!color || color === 'FFFFFFFF') return
    ws.getCell(r.r1, r.c1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } }
  }

  // 1) 표 칸
  for (const box of cellBoxes) {
    const r = range(box)
    if (!r || !free(r)) continue
    take(r)
    const style = getComputedStyle(box.el)
    // 글자 모양은 칸 안의 첫 글자 요소에서 읽는다 (굵기 · 크기가 안쪽 span 에 있을 때가 많다).
    const inner = [...box.el.querySelectorAll<HTMLElement>('*')].find((child) => child.innerText?.trim()) ?? box.el
    write(r, box.el, textOf(box.el), inner)
    fill(r, argb(style.backgroundColor))
    outline(r, style)
  }
  // 2) 표 밖 글자 (제목 등)
  for (const box of loose) {
    const r = range(box)
    if (!r || !free(r)) continue
    take(r)
    write(r, box.el, box.text, box.el)
  }
  // 3) 표 밖 테두리 상자
  for (const box of framedBoxes) {
    const r = range(box)
    if (r) outline(r, getComputedStyle(box.el))
  }
  // 4) 그림 (로고 · 도면 · 도장)
  const colPx = (index: number) => xs[index + 1] - xs[index]
  const rowPx = (index: number) => ys[index + 1] - ys[index]
  const anchor = (list: number[], size: (index: number) => number, value: number) => {
    let index = 0
    while (index < list.length - 2 && list[index + 1] <= value) index += 1
    return index + Math.max(0, Math.min(1, (value - list[index]) / (size(index) || 1)))
  }
  for (const img of images) {
    try {
      const box = rectOf(img, origin, scale)
      const { base64, extension } = await imageBase64(img)
      const id = book.addImage({ base64, extension })
      ws.addImage(id, {
        tl: { col: anchor(xs, colPx, box.left), row: anchor(ys, rowPx, box.top) } as never,
        ext: { width: box.right - box.left, height: box.bottom - box.top },
      })
    } catch {
      // 그림을 못 읽으면 빼고 만든다.
    }
  }

  ws.pageSetup.printArea = `A1:${ws.getColumn(Math.max(1, xs.length - 1)).letter}${Math.max(1, ys.length - 1)}`
  const buffer = await book.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
