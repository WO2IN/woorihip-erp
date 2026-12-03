/** 한빛 엑셀 양식을 화면에 그대로 그리기 위한 모양 정보 (서버 lib/hanbit-excel.ts 가 만들고 화면이 그린다). */

export type HanbitBorder = 'thin' | 'medium' | 'thick' | 'double' | 'dotted' | 'dashed' | 'hair'

export type HanbitLayoutCell = {
  address: string
  /** 0부터 센 줄·칸 (인쇄 영역 기준) */
  row: number
  col: number
  rowSpan: number
  colSpan: number
  text: string
  font: { name: string; size: number; bold: boolean; italic: boolean; underline: boolean; color: string }
  align: { horizontal: string; vertical: string; wrap: boolean }
  border: { top?: HanbitBorder; right?: HanbitBorder; bottom?: HanbitBorder; left?: HanbitBorder }
}

/** 그림. crop 은 엑셀에서 잘라 쓴 비율 (0~1) */
export type HanbitLayoutImage = { src: string; x: number; y: number; width: number; height: number; crop: { l: number; t: number; r: number; b: number } }

export type HanbitLayout = {
  /** 모델 폭(mm). 폭을 못 읽으면 빈 글자 */
  sheet: string
  /** 모델 목록에 있는 품명인지 (없으면 모델 · 모델 NO 가 비어 있다) */
  registered: boolean
  /** 도면 자리(A9:R21) — 화면에서 눌러 도면을 넣는 곳 (px) */
  drawingArea: { x: number; y: number; width: number; height: number }
  hasDrawing: boolean
  /** 화면에서 넣은 도면인지 */
  drawingUploaded: boolean
  /** 칸 폭·줄 높이 (px, 엑셀 100% 화면 기준) */
  cols: number[]
  rows: number[]
  /** 인쇄 여백 (mm) */
  margins: { left: number; right: number; top: number; bottom: number }
  cells: HanbitLayoutCell[]
  images: HanbitLayoutImage[]
}
