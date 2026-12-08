

const APPEARANCE_SPEC = '① 외관 변형이 없을 것\n② 스크래치가 없을 것\n③ 감김(Winding)이 균일할 것\n④ 제품 변형 및 REEL 파손이 없을 것'
// 예전 기본 문구로 저장된 성적서는 열 때 새 문구로 바꾼다 (직접 고친 문구는 그대로 둔다)
const APPEARANCE_SPEC_PREVIOUS = [
  '1)외관 변형 없을것.\n2)스크래치 없을 것.\n3)감김상태(Widing)는\n균일하고 제품의 변형,\nREEL 파손 등이 없을것.',
  '1) 외관 변형 없을것.\n스크래치 없을것.\n2) 끝말림(Widing) 변형 없을것.\nREEL 파손 등이 없을것.',
  '1)외관 변형 없을것.\n스크래치 없을것.\n2)끝말림(Widing)은\n감김으로 제품의 변형,\nREEL 파손 등이 없을것.',
]

/** 한빛티앤아이는 현미경 검사를 5번으로 더 한다. */
const HANBIT_APPEARANCE_SPEC = `${APPEARANCE_SPEC}\n⑤ 현미경 검사`

/**
 * 업체에 맞는 외관 검사 기준. 지금 문구가 기본 문구(예전 문구 포함)일 때만 바꾸고, 직접 고친 문구는 그대로 둔다.
 */
export function appearanceSpecFor(company: string, current: string) {
  const isDefault = !current || current === APPEARANCE_SPEC || current === HANBIT_APPEARANCE_SPEC || APPEARANCE_SPEC_PREVIOUS.includes(current)
  if (!isDefault) return current
  return company.includes('한빛') ? HANBIT_APPEARANCE_SPEC : APPEARANCE_SPEC
}

export type Judgment = '' | '합격' | '불합격'

/**
 * 새 이력카드의 기본값: OK/NG 칸은 OK. 공정 판정은 비워 두고, 이력카드에서 측정값을 적으면 합격이 자동으로 들어간다.
 * 마스킹 · 도금 공정(Ni·Au·Sn)의 TAPE·마모·밀착검사는 여기서 넣지 않는다: 데이터(마스킹 측정값 · 도금 스펙)가 적힌 공정만 이력카드에서 OK 가 들어간다.
 */
export const NEW_CARD_OK = {
  adhesion: 'OK', solder: 'OK', salt: 'OK',
}

/** 롤 수(R)를 잘못 적었을 때 카드가 한꺼번에 너무 많이 생기지 않게 막는 상한 */
export const MAX_NEW_ROLLS = 30

/** 검사 시료 칸의 '시료 참조' 버튼들. 고른 항목은 remark에 ' · '로 이어 저장한다. */
export const SAMPLE_REFS = ['실물 보관'] as const

/** 시료 사진을 긴 변 1200px JPEG로 줄여 성적서에 같이 저장한다. */
export async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.75)
}
export type Floor = '1' | '2' | '3'

export type Sheet = {
  id: string
  /** 고른 양식 id (lib/doc-forms.ts). 없으면 기본 양식. */
  formId?: string
  floor: Floor
  done: boolean
  /** 불량 표시 (부적합 등록함) */
  defect?: boolean
  createdAt: string
  updatedAt: string
  inspectedOn: string
  inspector: string
  company: string
  model: string
  lotWeight: string
  lotWeightUnit: 'Kg' | 'EA'
  lotRoll: string
  spec: string
  material: string
  appearanceSpec: string
  appearanceResult: string
  thicknessSpec: string
  lengthSpec: string
  thicknessResult: string
  widthResult: string
  /** 실제로 잰 두께·전폭 값 */
  thicknessValue: string
  widthValue: string
  dimensionResult: string
  drawLength: string
  drawThickness: string
  judgment: Judgment
  writer: string
  approver: string
  /** 입고등록에서 발급한 바코드. 이력카드·출하성적서까지 그대로 이어진다. */
  barcode: string
  /** 연동한 입고등록 id (직접 등록한 바코드는 빈 값) */
  inventoryId: string
  /** 입고등록에 적은 로트번호 */
  lotNo: string
  /** 입고일자 (입고등록 기준) */
  receivedAt: string
  /** 시료 참조 (예: 실물 보관 · 입고 바코드 참조) */
  remark: string
  /** 검사 시료 사진 (줄인 JPEG data URL). 없으면 빈칸 */
  samplePhoto: string
}

export function emptySheet(): Sheet {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    floor: '1',
    done: false,
    createdAt: now,
    updatedAt: now,
    inspectedOn: '',
    inspector: '',
    company: '',
    model: '',
    lotWeight: '',
    lotWeightUnit: 'Kg',
    lotRoll: '',
    spec: '',
    material: '',
    appearanceSpec: APPEARANCE_SPEC,
    appearanceResult: 'OK',
    thicknessSpec: '',
    lengthSpec: '',
    thicknessResult: 'OK',
    widthResult: 'OK',
    thicknessValue: '',
    widthValue: '',
    dimensionResult: '',
    drawLength: '',
    drawThickness: '',
    judgment: '합격',
    writer: '',
    approver: '',
    barcode: '',
    inventoryId: '',
    lotNo: '',
    receivedAt: '',
    remark: '',
    samplePhoto: '',
  }
}

export function normalizeSheet(saved: Partial<Sheet> | null): Sheet {
  const base = emptySheet()
  if (!saved) return base
  return {
    ...base,
    ...saved,
    id: saved.id || base.id,
    floor: saved.floor === '2' || saved.floor === '3' ? saved.floor : '1',
    done: saved.done === true,
    judgment: saved.judgment === '합격' || saved.judgment === '불합격' ? saved.judgment : '',
    appearanceSpec: appearanceSpecFor(saved.company ?? '', saved.appearanceSpec ?? ''),
    appearanceResult: saved.appearanceResult === 'NG' ? 'NG' : 'OK',
    // 측정결과는 기본 OK. NG로 고른 것만 NG로 남긴다.
    thicknessResult: saved.thicknessResult === 'NG' ? 'NG' : 'OK',
    widthResult: saved.widthResult === 'NG' ? 'NG' : 'OK',
    dimensionResult: '',
    lotWeightUnit: saved.lotWeightUnit === 'EA' ? 'EA' : 'Kg',
  }
}

export type CatalogRow = { company: string; spec: string; material: string }
export type LinkField = 'company' | 'spec' | 'material'

export function parseSpec(spec: string) {
  const match = spec.trim().match(/^(\d+(?:\.\d+)?)\s*[*x×X]\s*(\d+(?:\.\d+)?)/)
  if (!match) return null
  return { thickness: match[1], length: match[2] }
}

export function thicknessText(value: string) {
  return `${value}±0.01`
}

export function widthText(value: string) {
  return `${value} -0.1`
}

export function catalogValues(rows: CatalogRow[], field: LinkField, picked: Record<LinkField, string>) {
  return [...new Set(rows.filter((row) => (
    (field === 'company' || !picked.company || row.company === picked.company)
    && (field === 'spec' || !picked.spec || row.spec === picked.spec)
    && (field === 'material' || !picked.material || row.material === picked.material)
  )).map((row) => row[field]).filter(Boolean))]
}

export function settleLink(rows: CatalogRow[], picked: Record<LinkField, string>, locked: LinkField) {
  const next = { ...picked }
  for (let pass = 0; pass < 3; pass += 1) {
    let changed = false
    for (const field of ['company', 'spec', 'material'] as const) {
      if (field === locked) continue
      const options = catalogValues(rows, field, { ...next, [field]: '' })
      const resolved = next[field] && options.includes(next[field]) ? next[field] : options.length === 1 ? options[0] : ''
      if (resolved !== next[field]) {
        next[field] = resolved
        changed = true
      }
    }
    if (!changed) break
  }
  return next
}

export function koDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return ''
  const [year, month, day] = value.slice(0, 10).split('-')
  return `${year}년${month}월${day}일`
}

export function stampDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return ''
  return value.slice(0, 10).replaceAll('-', '.')
}
