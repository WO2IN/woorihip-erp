import { HANBIT_CLASSIFICATIONS, type HanbitData, type HanbitItem, type Mark, type Report } from '@/components/shipment/outgoing-forms/sheet-parts'

/*
 * 한빛티앤아이 검사 성적서: 고객 엑셀 양식(templates/hanbit-outgoing.xlsx)의 어느 칸에 무엇을 채우는지.
 * 화면(양식을 그대로 그린 미리보기)과 엑셀 파일 출력이 같은 규칙을 써서 늘 같은 값이 나온다.
 * 양식 문구·규격·도면은 건드리지 않고, 성적서마다 바뀌는 칸만 채운다.
 */

/** 검사항목 줄 (한 항목에 두 줄, 윗줄이 우리하이피 값. 아랫줄은 고객 기록란) */
export const HANBIT_ITEM_ROWS = [26, 28, 30, 32, 34, 36, 38, 40]
export const HANBIT_SAMPLE_COLUMNS = ['R', 'T', 'V', 'X', 'Z']

/** 양식 칸 글자를 읽는 함수 (주소 → 글자). 화면은 받아 온 양식에서, 엑셀은 시트에서 읽는다. */
export type TemplateText = (address: string) => string

/** 우리가 수치를 직접 적는 측정 항목. 나머지(외관 · 에너지펜 · CROSS Cutting)는 OK 로 나간다. */
const MEASURED_ITEMS = /도금두께|Reflection/i

/** 수량에서 단위(EA·pcs·개)를 뗀 값. 양식에 'pcs' 가 따로 붙어 있다. */
export function hanbitLotCount(lotSize: string) {
  return lotSize.trim().replace(/\s*(?:EA|pcs|개)\s*$/i, '')
}

const OK_ITEMS = /외관|에너지펜|CROSS/i

function emptyItem(): HanbitItem {
  return { name: '', spec: '', tool: '', samples: Array(HANBIT_SAMPLE_COLUMNS.length).fill(''), sampleSize: '', judge: '' }
}

/**
 * 검사항목 8줄의 지금 값. 아직 손대지 않은 성적서는 합부 항목(외관·에너지펜·CROSS Cutting)을 OK 로,
 * 측정 항목(도금두께·반사농도)은 빈 칸으로 시작한다. 항목 이름은 양식(B열)에서 읽는다.
 */
export function hanbitItems(report: Report, text: TemplateText): HanbitItem[] {
  return HANBIT_ITEM_ROWS.map((row, index) => {
    const name = text(`B${row}`).trim()
    const saved = report.hanbit?.items?.[index]
    if (saved) {
      return { ...emptyItem(), ...saved, name, samples: HANBIT_SAMPLE_COLUMNS.map((_, sample) => saved.samples?.[sample] ?? '') }
    }
    const ok = OK_ITEMS.test(name)
    return { ...emptyItem(), name, samples: HANBIT_SAMPLE_COLUMNS.map(() => (ok ? 'OK' : '')), judge: ok ? 'OK' : '' }
  })
}

/**
 * 외관 Sample SIZE: 양식 옆에 적힌 기준대로 수량에서 정한다. 1~10000 ea → 125, 10001~35000 ea → 500.
 * (35000 을 넘으면 기준이 없어 500 으로 둔다.) 수량을 모르면 빈 값 = 양식 값 그대로. 다른 항목은 양식 값 그대로.
 */
export function hanbitSampleSize(item: HanbitItem, lotSize: string) {
  if (!/외관/.test(item.name)) return ''
  const count = Number(hanbitLotCount(lotSize).replace(/,/g, ''))
  if (!Number.isFinite(count) || count <= 0) return ''
  return count <= 10000 ? '125' : '500'
}

/** 규격 글자 '3.0 ~ 6.0 ㎛', '0.65 ~ 0.95' 에서 하한·상한을 읽는다. */
function specRange(spec: string) {
  const match = spec.match(/(-?\d+(?:\.\d+)?)\s*[~～]\s*(-?\d+(?:\.\d+)?)/)
  return match ? { low: Number(match[1]), high: Number(match[2]) } : null
}

/**
 * 측정 항목 판정: 적은 값이 모두 규격 안이면 OK, 하나라도 벗어나면 NG, 아무것도 안 적었으면 빈 칸.
 * 규격을 읽지 못하면 값이 있을 때 OK.
 */
export function hanbitMeasuredJudge(samples: string[], spec: string): Mark {
  const values = samples.map((value) => value.trim()).filter(Boolean)
  if (!values.length) return ''
  const range = specRange(spec)
  if (!range) return 'OK'
  return values.every((value) => {
    const number = Number(value.replace(/,/g, ''))
    return Number.isFinite(number) && number >= range.low && number <= range.high
  }) ? 'OK' : 'NG'
}

export function hanbitData(report: Report, text: TemplateText): HanbitData {
  const saved = report.hanbit
  return {
    partName: '', model: '', modelNo: '', orderNo: '', reportNo: '', drawingRev: '', stage: '', classification: '양산중', comment: '',
    ...saved,
    items: hanbitItems(report, text),
  }
}

const dotDate = (date: string) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.replace(/-/g, '.')}.` : date)

/** '■양산중 ㅁ설변 …' 양식 문구에서 고른 항목만 ■ 로 바꾼다. 문구 자체는 그대로 둔다. */
function markClassification(source: string, selected: string) {
  let next = source
  for (const option of HANBIT_CLASSIFICATIONS) next = next.replace(new RegExp(`[■□ㅁ](${option})`), `${option === selected ? '■' : 'ㅁ'}$1`)
  return next
}

/**
 * 채울 칸들 (주소 → 글자). 빈 글자는 그 칸을 비운다는 뜻이다 (양식에 남아 있던 예전 측정값을 지운다).
 * 여기 없는 칸은 양식 그대로다.
 */
export function hanbitCells(report: Report, writerName: string, text: TemplateText): Record<string, string> {
  const data = hanbitData(report, text)
  const writer = writerName || report.ourWriter
  const cells: Record<string, string> = {}

  // 머리: 작성자 · 모델 · 모델 NO (적었을 때만, 아니면 양식 값) · 납품서 NO · 관리번호 · 도면 REV · 구분 · 특기사항 · 종합판정
  if (writer) cells.B3 = writer
  // 재질은 성적서 값(도금 정보 설정)
  cells.H7 = report.material.trim()
  const own = hanbitOwnModel(report)
  if (own.model) cells.H6 = own.model
  if (own.modelNo) cells.P6 = own.modelNo
  if (data.orderNo.trim()) cells.AC5 = data.orderNo
  if (data.reportNo.trim()) cells.AC6 = data.reportNo
  if (data.drawingRev.trim()) cells.X7 = data.drawingRev
  const classification = text('S8')
  if (classification) cells.S8 = markClassification(classification, data.classification)
  if (data.comment.trim()) cells.W9 = data.comment
  if (report.judgment === '불합격' && text('W11')) cells.W11 = text('W11').replace('■적합품', '□적합품').replace('□부적합품', '■부적합품')

  // 수량 · 검사일 · 검사원
  cells.X12 = hanbitLotCount(report.lotSize)
  cells.W13 = dotDate(report.issuedOn)
  cells.W14 = writer ? `우리하이피  ${writer}` : ''

  // 검사항목 윗줄: x1~x5 · Sample SIZE · 판정. 항목 이름·규격·측정기는 양식 그대로.
  // 측정 항목(도금두께 · Reflection Density)의 판정은 적은 값과 양식의 규격(J열)으로 정한다.
  HANBIT_ITEM_ROWS.forEach((row, index) => {
    const item = data.items[index]
    HANBIT_SAMPLE_COLUMNS.forEach((column, sample) => { cells[`${column}${row}`] = item.samples[sample] ?? '' })
    const sampleSize = hanbitSampleSize(item, report.lotSize)
    if (sampleSize) cells[`AB${row}`] = sampleSize
    cells[`AD${row}`] = MEASURED_ITEMS.test(item.name) ? hanbitMeasuredJudge(item.samples, text(`J${row}`)) : item.judge
  })
  return cells
}

/** 우리가 수치를 적는 측정 항목 줄 (도금두께 · Reflection Density): 항목 순번 · 양식 줄 · 이름 · 규격 */
export function hanbitMeasuredRows(text: TemplateText) {
  return HANBIT_ITEM_ROWS
    .map((row, item) => ({ item, row, name: text(`B${row}`).trim(), spec: text(`J${row}`).trim() }))
    .filter((entry) => MEASURED_ITEMS.test(entry.name))
}

/** 직접 적은 모델 · 모델 NO. 적을 때의 품명과 지금 품명이 다르면 쓰지 않는다 (품명에 맞는 모델 값이 나간다). */
export function hanbitOwnModel(report: Report) {
  const saved = report.hanbit
  const product = (report.product || report.spec).trim()
  if (!saved || (saved.modelProduct ?? '').trim() !== product) return { model: '', modelNo: '' }
  return { model: saved.model?.trim() ?? '', modelNo: saved.modelNo?.trim() ?? '' }
}

/** 앞의 0 을 빼고 적은 소수를 채운다: '.94' → '0.94', '-.5' → '-0.5'. 다른 글자는 그대로. */
export function hanbitNumber(value: string) {
  return value.trim().replace(/^(-?)\.(\d)/, '$10.$2')
}

/**
 * 측정값 입력 창에서 저장할 한빛 값: 모델 · 모델 NO, 항목 순번 → x1~x5.
 * 측정값은 '.94' 처럼 적어도 '0.94' 로 고쳐 저장한다.
 * 모델 · 모델 NO 가 양식 값과 같으면 비워 저장해서 양식 값을 그대로 쓴다.
 */
export function withHanbitSamples(report: Report, text: TemplateText, samples: Record<number, string[]>, model: { model: string; modelNo: string }): HanbitData {
  const data = hanbitData(report, text)
  const own = (value: string, address: string) => (value.trim() === text(address).trim() ? '' : value.trim())
  return {
    ...data,
    model: own(model.model, 'H6'),
    modelNo: own(model.modelNo, 'P6'),
    modelProduct: (report.product || report.spec).trim(),
    items: data.items.map((item, index) => (samples[index] ? { ...item, samples: HANBIT_SAMPLE_COLUMNS.map((_, sample) => hanbitNumber(samples[index][sample] ?? '')) } : item)),
  }
}
