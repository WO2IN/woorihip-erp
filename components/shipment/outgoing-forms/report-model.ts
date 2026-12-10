import { type DimRow, type Mark, type Report } from '@/components/shipment/outgoing-forms/sheet-parts'
import { normalizeThicknessSheets } from '@/lib/plating-thickness'
import { DEFAULT_FORM_ID, OUTGOING_DEFAULT_FORM_ID } from '@/lib/doc-forms'

export const ADHESION_SPEC = '1.제품은 스카치 Tape에 완전\n밀착후 45도 각도로 순간적으로\n떼어낸다.(돌림 및 벗겨짐)\n2.테이프 시험이 안되는 제품은\n니퍼로 90도로 상,하측으로 도금면을\n깎아 벗겨짐이 없을것.'

export function emptyDim(): DimRow[] {
  // 보통 전폭만 측정한다. 간격·도금폭은 필요할 때 치수검사 창에서 고른다.
  const names = ['전폭']
  return Array.from({ length: 15 }, (_, index) => ({
    name: names[index] ?? '',
    spec: '',
    lower: '',
    upper: '',
    cycle: names[index] ? 'Reel/Lot' : '',
    lotNo: '',
    qty: '',
    our: '',
    ourJudge: '',
    cust: '',
    custJudge: '',
  }))
}

/** DATA 를 적으면 판정은 OK 로 시작한다(NG 로 바꿀 수 있다). DATA 가 비면 판정도 비운다. */
export function dimJudge(data: string, current: Mark): Mark {
  if (!data.trim()) return ''
  return current === 'NG' ? 'NG' : 'OK'
}

export function normalizeDim(value: unknown): DimRow[] {
  const rows = Array.isArray(value) ? value : []
  return emptyDim().map((base, index) => {
    const row = rows[index]
    if (!row || typeof row !== 'object') return base
    // 예전 양식(우리 1·2차, 고객 1·2차, 판정 하나)은 1차 값과 판정을 새 칸으로 옮긴다.
    const item = row as Partial<DimRow> & { our1?: string; our2?: string; cust1?: string; cust2?: string; judge?: Mark }
    const text = (value: unknown) => (typeof value === 'string' ? value : '')
    const mark = (value: unknown): Mark => (value === 'NG' ? 'NG' : value === 'OK' ? 'OK' : '')
    // 예전에 자동으로 넣던 간격·도금폭 줄은, 직접 적은 값이 없으면 비운다. (이제 전폭만 기본으로 넣는다)
    const autoFilled = index > 0 && (item.name === '간격' || item.name === '도금폭')
      && ![item.lower, item.upper, item.lotNo, item.qty, item.our ?? item.our1, item.our2, item.cust ?? item.cust1, item.cust2].some((v) => text(v).trim())
    if (autoFilled) return base
    return {
      ...base,
      name: typeof item.name === 'string' ? item.name : base.name,
      spec: typeof item.spec === 'string' ? item.spec : '',
      lower: typeof item.lower === 'string' ? item.lower : '',
      upper: typeof item.upper === 'string' ? item.upper : '',
      cycle: typeof item.cycle === 'string' ? item.cycle : base.cycle,
      lotNo: text(item.lotNo),
      qty: text(item.qty),
      our: text(item.our ?? item.our1),
      ourJudge: dimJudge(text(item.our ?? item.our1), mark(item.ourJudge ?? item.judge)),
      cust: text(item.cust ?? item.cust1),
      custJudge: dimJudge(text(item.cust ?? item.cust1), mark(item.custJudge)),
    }
  })
}

export function emptyReport(): Report {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    floor: '1',
    done: false,
    createdAt: now,
    updatedAt: now,
    customer: '',
    product: '',
    lotNo: '',
    lotRange: '',
    issuedOn: '',
    spec: '',
    material: '',
    platingSpec: '',
    sourceLotCardId: '',
    barcode: '',
    lotSize: '',
    visual: Array.from({ length: 10 }, () => 'OK'),
    dimensions: emptyDim(),
    platingResult: 'OK',
    adhesionSpec: ADHESION_SPEC,
    adhesionResult: 'OK',
    ourWriter: '',
    ourApprover: '',
    customerWriter: '',
    customerApprover: '',
    judgment: '',
  }
}

export function normalizeReport(saved: Partial<Report> | null): Report {
  const base = emptyReport()
  if (!saved) return base
  const visual = Array.isArray(saved.visual) ? saved.visual : []
  return {
    ...base,
    ...saved,
    id: saved.id || base.id,
    floor: saved.floor === '2' || saved.floor === '3' ? saved.floor : '1',
    done: saved.done === true,
    // 양식을 아직 안 골랐으면 고객에 맞춰 고른다 (이력카드에서 넘어온 한빛 성적서 등). 직접 고른 양식은 그대로.
    formId: saved.formId && saved.formId !== DEFAULT_FORM_ID ? saved.formId : formForCustomer(saved.customer ?? '', undefined),
    judgment: saved.judgment === '합격' || saved.judgment === '불합격' ? saved.judgment : '',
    visual: Array.from({ length: 10 }, (_, index) => (visual[index] === 'NG' ? 'NG' : 'OK')),
    dimensions: normalizeDim(saved.dimensions),
    platingResult: saved.platingResult === 'NG' ? 'NG' : 'OK',
    adhesionResult: saved.adhesionResult === 'NG' ? 'NG' : 'OK',
    adhesionSpec: saved.adhesionSpec || ADHESION_SPEC,
    sourceLotCardId: typeof saved.sourceLotCardId === 'string' ? saved.sourceLotCardId : '',
    barcode: typeof saved.barcode === 'string' ? saved.barcode : '',
    thickness: normalizeThicknessSheets(saved.thickness),
  }
}

/** 한빛티앤아이는 한빛 양식으로. 다른 업체로 바꾸면 한빛 양식만 기본 양식(양식 2)으로 되돌리고, 고른 다른 양식은 그대로 둔다. */
export function formForCustomer(customer: string, current: string | undefined) {
  if (customer.includes('한빛')) return 'hanbit'
  return current && current !== 'hanbit' && current !== DEFAULT_FORM_ID ? current : OUTGOING_DEFAULT_FORM_ID
}

/** 로트 번호 끝자리는 두 자리로 맞춘다: 4 → 04 (이미 두 자리 이상이거나 숫자가 아니면 그대로) */
export function padLotNumber(value: string) {
  const trimmed = value.trim()
  return /^\d$/.test(trimmed) ? `0${trimmed}` : trimmed
}

export function joinLotRange(start: string, end: string) {
  const from = start.trim()
  const to = end.trim()
  if (from && to) return `${from}~${to}`
  return from || to
}

export function uniqueNames(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'))
}

export function sortDimensions(values: string[]) {
  return [...values].sort((a, b) => {
    const left = a.match(/^(\d+(?:\.\d+)?)\s*[*x×X]\s*(\d+(?:\.\d+)?)/)
    const right = b.match(/^(\d+(?:\.\d+)?)\s*[*x×X]\s*(\d+(?:\.\d+)?)/)
    if (left && right) {
      const thickness = Number(left[1]) - Number(right[1])
      if (thickness) return thickness
      return Number(left[2]) - Number(right[2])
    }
    return a.localeCompare(b, 'ko')
  })
}

export function parseSizeSpec(spec: string) {
  const match = spec.trim().match(/^(\d+(?:\.\d+)?)\s*[*x×X]\s*(\d+(?:\.\d+)?)/)
  if (!match) return { thickness: '', fullWidth: '' }
  return { thickness: match[1], fullWidth: match[2] }
}

export function configNames(body: { data?: unknown } | null) {
  if (!Array.isArray(body?.data)) return []
  return body.data.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
}
