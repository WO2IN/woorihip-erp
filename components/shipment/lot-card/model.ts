import { getSession } from '@/lib/auth-client'

export const STORAGE_KEY = 'woorihip-lot-card-draft'
export const LIST_KEY = 'woorihip-lot-cards'
export const FLOORS = ['1', '2', '3'] as const

export type Floor = (typeof FLOORS)[number]

export type Judge = '' | '합격' | '불합격' | '특채'

/** 문서탐색기 수량 칸 값: 도금 후 수량, 비어 있으면 해당 롤 무게 (이력카드의 전체 무게와 같은 EA 단위). */
export function explorerQuantity(card: { platedQuantity: string; rollWeight: string }): { quantity?: number; quantityUnit?: 'EA' } {
  const toNumber = (value: string) => Number((value ?? '').replace(/[^0-9.]/g, ''))
  const quantity = toNumber(card.platedQuantity) || toNumber(card.rollWeight)
  return quantity > 0 ? { quantity, quantityUnit: 'EA' } : {}
}

/** 예전 기록의 OK/NG 판정을 합격/불합격으로 읽는다. */
export function judgeOf(value: unknown): Judge {
  if (value === 'OK' || value === '합격') return '합격'
  if (value === 'NG' || value === '불합격') return '불합격'
  return value === '특채' ? '특채' : ''
}

export type PlatedItem = { name: string; value: string }

export type Card = {
  id: string
  /** 고른 양식 id (lib/doc-forms.ts). 없으면 기본 양식. */
  formId?: string
  /** 같은 입고 카드 목록에서의 순서. 없으면 만든 순서 뒤에 붙는다. */
  sortOrder?: number
  floor: Floor
  done: boolean
  /** 불량 표시 (부적합 등록함) */
  defect?: boolean
  createdAt: string
  updatedAt: string
  partner: string
  product: string
  spec: string
  material: string
  sourceIncomingId: string
  lotNo: string
  receivedAt: string
  seqNo: string
  rollCount: string
  /** 전체 수량(무게). 수입검사 성적서의 LOT 중량에서 가져온다. */
  quantity: string
  /** 이 이력카드(롤)가 맡은 무게. 복사한 카드마다 따로 적는다. */
  rollWeight: string
  /** 고객(협력업체) 쪽 LOT 번호 */
  customerLot: string
  platedQuantity: string
  materialVendor: string
  /** 분리 NO (원래 종이 양식 항목) */
  splitNo?: string
  barcode: string
  incomingDate: string
  incomingJudge: Judge
  niSpec: string
  niDate: string
  niFirst: string
  niLast: string
  niJudge: Judge
  maskDate: string
  workDate: string
  maskFullWidth: string
  maskGap: string
  maskPlateWidth: string
  /** 도금 후 전폭·간격·도금폭 */
  platedFullWidth: string
  platedGap: string
  platedPlateWidth: string
  /** 도금 부위가 여러 개인 품목의 두 번째·세 번째 간격과 두 번째 도금폭 */
  platedGap2?: string
  platedPlateWidth2?: string
  platedGap3?: string
  /** 도금 후 칸 목록 (이름·값). 없으면 도금 정보 설정의 간격·도금폭 개수로 만든다. 손으로 더하고 뺄 수 있다. */
  platedItems?: PlatedItem[]
  /** 마스킹 칸 목록 (도금 후와 같은 방식) */
  maskItems?: PlatedItem[]
  /** 도금 후 칸의 작업일자와 판정 */
  platedDate: string
  platedJudge: Judge
  maskJudge: Judge
  /** 마스킹 작업 조건과 확인 (원래 종이 양식 항목) */
  maskHeat?: string
  maskSpeed?: string
  maskPressure?: string
  maskTape?: string
  maskWear?: string
  /** 도금 공정별 TAPE 잔여물 확인·밀착검사 OK/NG */
  niTape?: string
  niStrip?: string
  auTape?: string
  auStrip?: string
  snTape?: string
  snStrip?: string
  auDate: string
  auSpec: string
  auFirst: string
  auLast: string
  auJudge: Judge
  snDate: string
  snSpec: string
  snFirst: string
  snLast: string
  snJudge: Judge
  shipDate: string
  niThickness: string
  auThickness: string
  snThickness: string
  adhesion: string
  solder: string
  salt: string
  shipJudge: Judge
}

export function emptyCard(): Card {
  return {
    id: crypto.randomUUID(),
    floor: '1',
    done: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    partner: '', product: '', spec: '', material: '', sourceIncomingId: '',
    lotNo: '', receivedAt: '', seqNo: '', rollCount: '', quantity: '', rollWeight: '', customerLot: '', platedQuantity: '', materialVendor: '',
    barcode: '',
    incomingDate: '',
    incomingJudge: '',
    niSpec: '', niDate: '', niFirst: '', niLast: '', niJudge: '',
    maskDate: '', workDate: '', maskFullWidth: '', maskGap: '', maskPlateWidth: '', platedFullWidth: '', platedGap: '', platedPlateWidth: '', platedDate: '', platedJudge: '', maskJudge: '',
    auDate: '', auSpec: '', auFirst: '', auLast: '', auJudge: '',
    snDate: '', snSpec: '', snFirst: '', snLast: '', snJudge: '',
    shipDate: '', niThickness: '', auThickness: '', snThickness: '', adhesion: '', solder: '', salt: '', shipJudge: '',
  }
}

export function normalizeCard(saved: (Partial<Card> & { rollSeq?: string }) | null, fallbackFloor: Floor = '1'): Card {
  const base = emptyCard()
  const legacy = String(saved?.rollSeq ?? '')
  const [legacySeq, ...legacyRoll] = legacy.split(/[\/|]/).map((part) => part.trim())
  const floor = saved?.floor === '2' || saved?.floor === '3' ? saved.floor : fallbackFloor
  return {
    ...base,
    ...saved,
    id: saved?.id || base.id,
    floor,
    done: saved?.done === true,
    createdAt: saved?.createdAt || saved?.updatedAt || base.createdAt,
    updatedAt: saved?.updatedAt || base.updatedAt,
    workDate: saved?.workDate || saved?.maskDate || saved?.niDate || saved?.auDate || saved?.snDate || saved?.shipDate || '',
    incomingDate: saved?.incomingDate || saved?.workDate || '',
    maskDate: saved?.maskDate || saved?.workDate || '',
    niDate: saved?.niDate || saved?.workDate || '',
    auDate: saved?.auDate || saved?.workDate || '',
    snDate: saved?.snDate || saved?.workDate || '',
    shipDate: saved?.shipDate || saved?.workDate || '',
    material: typeof saved?.material === 'string' ? saved.material : '',
    sourceIncomingId: typeof saved?.sourceIncomingId === 'string' ? saved.sourceIncomingId : '',
    incomingJudge: judgeOf(saved?.incomingJudge),
    niJudge: judgeOf(saved?.niJudge),
    maskJudge: judgeOf(saved?.maskJudge),
    auJudge: judgeOf(saved?.auJudge),
    snJudge: judgeOf(saved?.snJudge),
    platedJudge: judgeOf(saved?.platedJudge),
    shipJudge: judgeOf(saved?.shipJudge),
    seqNo: saved?.seqNo ?? legacySeq ?? '',
    rollCount: saved?.rollCount ?? legacyRoll.join('/') ?? '',
  }
}

export function readLocalCards(): Card[] {
  try {
    const raw = localStorage.getItem(LIST_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed) && parsed.length > 0) return parsed.map((item) => normalizeCard(item))
  } catch {
    // 저장된 목록이 깨져 있으면 이전 초안을 본다.
  }
  try {
    const old = localStorage.getItem(STORAGE_KEY)
    if (old) return [normalizeCard(JSON.parse(old))]
  } catch {
    // 이전 초안이 없으면 빈 목록이다.
  }
  return []
}

export function clearLocalCards() {
  localStorage.removeItem(LIST_KEY)
  localStorage.removeItem(STORAGE_KEY)
}


export const SPEC_KINDS = ['범위', '이상', '이하', '초과', '미만'] as const

export function specNumber(value: string) {
  return value.match(/\d+(?:\.\d+)?/)?.[0] ?? ''
}

export function metalChunk(raw: string, metal: 'Ni' | 'Au' | 'Sn', allowPlain: boolean) {
  const text = raw.trim()
  if (!text) return ''
  const alias = metal === 'Ni' ? /^(?:ni|니켈)\s*[:：]/i : metal === 'Au' ? /^(?:au|금)\s*[:：]/i : /^(?:sn|주석)\s*[:：]/i
  const parts = text.split(/\s*[/／]\s*/).map((part) => part.trim()).filter(Boolean)
  const labeled = parts.find((part) => alias.test(part))
  if (labeled) return labeled.replace(alias, '').trim()
  if (/(?:ni|au|sn|니켈|주석|금)\s*[:：]/i.test(text)) return ''
  return allowPlain ? text : ''
}

export function parseSpec(value: string) {
  const raw = value.trim()
  if (raw === '~' || raw === '범위') return { kind: '범위', from: '', to: '' }
  if (raw === '이상' || raw === '이하' || raw === '미만' || raw === '초과') return { kind: raw, from: '', to: '' }
  const text = raw.replace(/μm|㎛|um/gi, '').trim()
  const marked = text.match(/^(.*?)(이상|이하|미만|초과)$/)
  if (marked) return { kind: marked[2], from: marked[1].trim(), to: '' }
  if (text.includes('~') || text.includes('～')) {
    const [from, to = ''] = text.split(/[~～]/)
    return { kind: '범위', from: from.trim(), to: to.trim() }
  }
  return { kind: '', from: text, to: '' }
}

export function formatSpec(kind: string, from: string, to: string) {
  const left = from.trim()
  const right = to.trim()
  if (kind === '범위') return left || right ? `${left} ~ ${right}μm` : '~'
  if (kind) return left ? `${left}μm ${kind}` : kind
  return left ? `${left}μm` : ''
}

export function platingToSpec(raw: string) {
  const parsed = parseSpec(raw)
  const from = specNumber(parsed.from)
  const to = specNumber(parsed.to)
  if (!from && !to) return ''
  const kind = (SPEC_KINDS as readonly string[]).includes(parsed.kind) ? parsed.kind : ''
  return formatSpec(kind, from, to)
}


export type JudgeKey = 'maskJudge' | 'platedJudge' | 'niJudge' | 'auJudge' | 'snJudge' | 'shipJudge'

/** 공정 판정을 자동으로 정할 때 보는 칸들 */
export const JUDGED_FIELDS: Record<JudgeKey, (keyof Card)[]> = {
  maskJudge: ['maskItems', 'maskHeat', 'maskSpeed', 'maskPressure', 'maskTape', 'maskWear'],
  platedJudge: ['platedItems'],
  niJudge: ['niFirst', 'niLast', 'niTape', 'niStrip'],
  auJudge: ['auFirst', 'auLast', 'auTape', 'auStrip'],
  snJudge: ['snFirst', 'snLast', 'snTape', 'snStrip'],
  shipJudge: ['niThickness', 'auThickness', 'snThickness', 'adhesion', 'solder', 'salt'],
}

export const PLATED_CELLS = 6
export const PLATED_CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧']

/** 간격·도금폭이 두 개 이상이면 간격 ①, 간격 ② 처럼 번호를 붙이고, 하나만 남으면 번호를 뗀다. */
export function renumberPlated(items: PlatedItem[]): PlatedItem[] {
  let next = items
  for (const base of ['간격', '도금폭']) {
    const same = (name: string) => new RegExp(`^${base}(?: [①-⑧])?$`).test(name)
    const count = next.filter((item) => same(item.name)).length
    let no = 0
    next = next.map((item) => (same(item.name) ? { ...item, name: count > 1 ? `${base} ${PLATED_CIRCLED[(no += 1) - 1]}` : base } : item))
  }
  return next
}

/**
 * 도금 후 기본 칸: 전폭 + 도금 정보 설정의 간격·도금폭 개수만큼 (간격 → 도금폭 → 간격 … 순서).
 * 설정이 없으면 전폭·간격·도금폭. 예전에 칸마다 따로 적어 둔 값은 같은 자리에 넣는다.
 */
export function dimensionDefaults(old: { full: string; gaps: string[]; plates: string[] }, setting?: { gap?: string; plateWidth?: string }): PlatedItem[] {
  const split = (value?: string) => (value ?? '').split(/[\/,]/).map((part) => part.trim()).filter(Boolean)
  const gapCount = Math.max(split(setting?.gap).length, 1)
  const plateCount = Math.max(split(setting?.plateWidth).length, 1)
  const oldGaps = old.gaps
  const oldPlates = old.plates
  const items: PlatedItem[] = [{ name: '전폭', value: old.full }]
  for (let index = 0; index < Math.max(gapCount, plateCount); index += 1) {
    if (index < gapCount) items.push({ name: '간격', value: oldGaps[index] ?? '' })
    if (index < plateCount) items.push({ name: '도금폭', value: oldPlates[index] ?? '' })
  }
  return renumberPlated(items).slice(0, PLATED_CELLS)
}

/**
 * 도금 후 6칸 (3칸 × 2줄). 칸 이름도 값처럼 바로 지우고 고쳐 쓸 수 있다.
 * 이름이 빈 칸은 화면에서 흐린 안내 글씨만 보이고, 인쇄에는 빈칸으로 나온다.
 */

export function canWriteLotCards() {
  const role = getSession()?.role
  return role === 'editor' || role === 'admin'
}

/**
 * 복사한 카드의 LOT 번호. 같은 묶음에서 가장 큰 꼬리 번호 + 1.
 * 예) 20261126-01 → 20261126-02. 꼬리 번호가 없으면 원본을 01 로 보고 -02 를 붙인다.
 * 지운 번호는 다시 쓰지 않는다. LOT 가 비어 있으면 비워 둔다.
 */
/** 복사한 카드의 순번: 같은 입고 카드들의 순번 중 가장 큰 수 + 1 (자릿수 유지). 숫자가 아니면 그대로 둔다. */
export function nextSeqNo(seq: string, siblingSeqs: string[]) {
  const trimmed = (seq ?? '').trim()
  if (!/^\d+$/.test(trimmed)) return seq
  const max = Math.max(Number(trimmed), ...siblingSeqs.map((value) => (value ?? '').trim()).filter((value) => /^\d+$/.test(value)).map(Number))
  return String(max + 1).padStart(trimmed.length, '0')
}

export function nextLotNo(lot: string, siblingLots: string[]) {
  const trimmed = lot.trim()
  if (!trimmed) return ''
  const match = trimmed.match(/^(.*)-(\d+)$/)
  const base = match ? match[1] : trimmed
  const width = match ? match[2].length : 2
  let max = 1
  for (const other of siblingLots) {
    const value = other.trim()
    if (value.startsWith(`${base}-`) && /^\d+$/.test(value.slice(base.length + 1))) {
      max = Math.max(max, Number(value.slice(base.length + 1)))
    }
  }
  return `${base}-${String(max + 1).padStart(width, '0')}`
}

/** 목록에 보일 카드 이름. 우리 LOT 번호 뒤 괄호에 고객 LOT 번호. 예) 20261126-01 (ABCDEFG1264) */
export function cardName(card: Card, index: number) {
  const lot = card.lotNo.trim()
  const customer = card.customerLot.trim()
  if (lot) return customer ? `${lot} (${customer})` : lot
  return customer ? `(${customer})` : `${index + 1}번 카드 · LOT 미입력`
}
