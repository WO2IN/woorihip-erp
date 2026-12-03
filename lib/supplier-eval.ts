/*
 * 협력업체평가: 업체 구분별 평가항목 · 점수 계산 · 등급 규칙.
 * (원본: 협력업체평가 프로그램 HTML. 저장 형태도 같다 → 서버 설정 'supplierEvaluation')
 */

export type SupType = '약품' | '프레스' | '기타'
export const TYPES: SupType[] = ['약품', '프레스', '기타']
export const SUP_STATES = ['거래중', '신규검토', '거래중지'] as const
export const CERTS = ['ISO 9001', 'IATF 16949', 'ISO 14001', '기타', '없음'] as const

type LevelItem = { g: string; n: string; lv: string[]; num?: undefined }
type NumItem = { g: string; n: string; num: string; unit: string; dir: 'ge' | 'le'; t: [number, number, number]; lv?: undefined }
export type EvalItem = LevelItem | NumItem
export type EvalSet = { max: number; split: number[]; items: EvalItem[] }

const L = {
  cert: ['ISO 9001 등 유효한 인증 보유', '인증 준비 중(심사 예정)', '자체 품질규정만 있음', '관리 문서 없음'],
  qc: ['품질 전담 2명 이상', '품질 전담 1명', '생산 인원이 겸직', '담당자 없음'],
  nc: ['식별·격리·재발방지 기록', '식별·격리만 함', '구두로 처리', '관리 안 함'],
  imp: ['기한 내 완료(또는 요구 없음)', '지연되었으나 완료', '일부 미완료', '무응답'],
  coop: ['긴급대응·자료 제출 적극', '보통', '지연이 잦음', '비협조'],
}
const N: Record<'ontime' | 'defect' | 'claim', Omit<NumItem, 'g'>> = {
  ontime: { n: '납기 준수율', num: 'ontime', unit: '%', dir: 'ge', t: [98, 95, 90] },
  defect: { n: '수입검사 불량률', num: 'defect', unit: '%', dir: 'le', t: [0.5, 1, 3] },
  claim: { n: '고객 클레임', num: 'claim', unit: '건', dir: 'le', t: [0, 1, 2] },
}

export const SETS: Record<SupType, EvalSet> = {
  약품: {
    max: 10, split: [10], items: [
      { g: '관리체계', n: '품질 인증', lv: L.cert },
      { g: '관리체계', n: '품질 담당 인원', lv: L.qc },
      { g: '관리체계', n: '시험성적서(COA)', lv: ['매 LOT 성적서 동봉', '요청 시 제출', '간헐적으로 제출', '제출 안 함'] },
      { g: '관리체계', n: 'MSDS·유해물질 정보', lv: ['최신 MSDS·유해물질 정보 제공', 'MSDS 있으나 갱신 지연', '일부 품목만 있음', '없음'] },
      { g: '관리체계', n: 'LOT·유효기간 표시', lv: ['LOT·제조일·유효기간 모두 표시', '일부 누락', 'LOT만 표시', '표시 없음'] },
      { g: '실적', ...N.ontime },
      { g: '실적', n: '입고 부적합(성분·농도·용기)', num: 'ng', unit: '건', dir: 'le', t: [0, 1, 2] },
      { g: '실적', n: '고객 클레임(약품 기인)', num: 'claim', unit: '건', dir: 'le', t: [0, 1, 2] },
      { g: '실적', n: '개선요구 대응', lv: L.imp },
      { g: '실적', n: '기술지원·협조성', lv: ['분석·트러블 즉시 지원', '요청 시 지원', '지원이 늦음', '지원 없음'] },
    ],
  },
  프레스: {
    max: 5, split: [10, 10], items: [
      { g: '조직·시스템', n: '품질 인증', lv: L.cert },
      { g: '조직·시스템', n: '품질 조직', lv: ['품질 전담 부서·2명 이상', '품질 전담 1명', '생산 인원이 겸직', '담당자 없음'] },
      { g: '조직·시스템', n: '문서·기록 관리', lv: ['표준 문서와 기록을 체계적으로 보관', '일부 누락', '기록만 일부 있음', '없음'] },
      { g: '조직·시스템', n: '작업자 교육·자격', lv: ['교육계획·기록·자격 인정', '교육 기록만 있음', '구두 교육', '없음'] },
      { g: '조직·시스템', n: '자체 점검', lv: ['정기 자체점검과 개선 실시', '점검만 실시', '비정기 점검', '없음'] },
      { g: '공정관리', n: '작업표준서', lv: ['전 공정 문서화·현장 비치', '문서는 있으나 미비치', '일부 공정만 있음', '없음'] },
      { g: '공정관리', n: '금형 관리', lv: ['타수·보수 이력 관리', '보수 이력만 있음', '고장 시에만 보수', '관리 안 함'] },
      { g: '공정관리', n: '초·중·종물 검사', lv: ['실시하고 기록', '실시, 기록 일부 누락', '초물만 확인', '미실시'] },
      { g: '공정관리', n: '설비 일상점검', lv: ['점검표 기록·이상 시 조치', '점검 기록만 있음', '비정기 점검', '없음'] },
      { g: '공정관리', n: '변경점(4M) 통보', lv: ['사전 통보·승인 후 적용', '사후 통보', '일부만 통보', '통보 없음'] },
      { g: '품질관리', n: '검사기준·출하성적서', lv: ['검사기준서와 출하성적서 제출', '검사기준서만 있음', '성적서만 제출', '없음'] },
      { g: '품질관리', n: '계측기 교정', lv: ['전 계측기 정기 교정', '일부 교정 누락', '교정 없이 자체 확인', '관리 안 함'] },
      { g: '품질관리', n: '부적합품 관리', lv: L.nc },
      { g: '품질관리', n: '추적성(LOT)', lv: ['원자재부터 출하까지 LOT 추적', '출하 LOT만 관리', '일부만 가능', '추적 불가'] },
      { g: '품질관리', n: '보관·포장', lv: ['녹·찍힘 방지 포장, 구분 보관', '포장 양호, 구분 미흡', '손상이 가끔 발생', '관리 안 함'] },
      { g: '실적', ...N.ontime },
      { g: '실적', n: '수입검사 불량률', num: 'defect', unit: 'ppm', dir: 'le', t: [100, 500, 1000] },
      { g: '실적', ...N.claim },
      { g: '실적', n: '개선요구 대응', lv: L.imp },
      { g: '실적', n: '협조성', lv: L.coop },
    ],
  },
  기타: {
    max: 10, split: [10], items: [
      { g: '관리체계', n: '품질 인증', lv: L.cert },
      { g: '관리체계', n: '품질 담당 인원', lv: L.qc },
      { g: '관리체계', n: '검사·측정 설비', lv: ['보유하고 정기 교정', '보유, 교정 일부 누락', '일부만 보유', '보유 안 함'] },
      { g: '관리체계', n: '작업·검사 기준', lv: ['문서화되어 현장에 비치', '문서는 있으나 미비치', '일부 공정만 있음', '없음'] },
      { g: '관리체계', n: '부적합품 관리', lv: L.nc },
      { g: '실적', ...N.ontime },
      { g: '실적', ...N.defect },
      { g: '실적', ...N.claim },
      { g: '실적', n: '개선요구 대응', lv: L.imp },
      { g: '실적', n: '협조성', lv: L.coop },
    ],
  },
}

export const RATE = [1, 0.7, 0.4, 0]

export type Supplier = {
  id: string; type: SupType; name: string; item: string; ceo: string; man: string
  cert: string; certTo: string; qc: string | number; reg: string; st: string; memo: string
}
export type ImpRow = { i: number; text: string; due: string; result: string; done: boolean }
export type Level = number | null | 'na'
export type Evaluation = {
  id: string; sup: string; type: SupType; kind: string; from: string; to: string; date: string; who: string
  lv: Level[]; num: Record<string, string | number>; opinion: string; imp: ImpRow[]; sign: Record<string, string>
}
export type SupplierDb = { sup: Supplier[]; ev: Evaluation[]; sample?: boolean }

/* ---------- 날짜 · 숫자 ---------- */
const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
export const today = () => iso(new Date())
export const addM = (d: string, m: number) => { if (!d) return ''; const x = new Date(`${d}T00:00:00`); x.setMonth(x.getMonth() + m); return iso(x) }
export const addD = (d: string, n: number) => { if (!d) return ''; const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return iso(x) }
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const r1 = (v: number) => Math.round(v * 10) / 10
export const fmt = (v: number | null | undefined | 'NA') => (v == null || v === 'NA' ? '' : String(r1(v)))

/* ---------- 데이터 ---------- */
export function blankEv(sup: string, type: SupType): Evaluation {
  return { id: uid(), sup, type, kind: '정기', from: addM(today(), -6), to: today(), date: today(), who: '', lv: SETS[type].items.map(() => null), num: {}, opinion: '', imp: [], sign: {} }
}

/** 처음 쓸 때 들어 있는 예시 업체 4곳 · 평가 3건 */
export function sampleDb(): SupplierDb {
  const sup: Supplier[] = [
    { id: 's1', type: '약품', name: '대성케미칼', item: '도금 약품(주석·니켈)', ceo: '김대성', man: '박영호 / 031-555-0101', cert: 'ISO 9001', certTo: '2027-08-31', qc: 2, reg: '2024-03-02', st: '거래중', memo: '' },
    { id: 's2', type: '프레스', name: '성진프레스', item: 'BUSBAR 프레스 가공품', ceo: '오성진', man: '한지훈 / 031-555-0122', cert: 'ISO 9001', certTo: '2027-02-28', qc: 3, reg: '2023-05-20', st: '거래중', memo: '고객 지정 업체' },
    { id: 's3', type: '기타', name: '한일지그', item: '도금 지그·랙', ceo: '이한일', man: '최민수 / 031-555-0144', cert: '없음', certTo: '', qc: 0, reg: '2025-01-15', st: '거래중', memo: '' },
    { id: 's4', type: '기타', name: '정왕포장', item: '포장재', ceo: '정수진', man: '정수진 / 031-555-0177', cert: 'ISO 9001', certTo: '2026-12-20', qc: 1, reg: '2023-07-10', st: '거래중', memo: '' },
  ]
  const e1 = { ...blankEv('s2', '프레스'), id: 'e1', from: '2026-01-01', to: '2026-06-30', date: '2026-07-08', who: '강희권', lv: [0, 0, 1, 1, 1, 0, 1, 1, 0, 2, 0, 1, 0, 1, 1, null, null, null, 1, 0], num: { ontime: 96, defect: 420, claim: 1 }, opinion: '변경점 사후 통보 사례 1건. 금형 타수 관리 기준 수립 요청.' }
  const e2 = { ...blankEv('s3', '기타'), id: 'e2', from: '2026-01-01', to: '2026-06-30', date: '2026-07-10', who: '강희권', lv: [2, 2, 1, 2, 1, null, null, null, 1, 1], num: { ontime: 93, defect: 1.8, claim: 1 }, opinion: '지그 마모 관리 기준이 없어 도금 두께 편차 발생. 교체주기 기준 수립 요청.' }
  const e3 = { ...blankEv('s1', '약품'), id: 'e3', from: '2026-01-01', to: '2026-06-30', date: '2026-07-03', who: '강희권', lv: [0, 0, 0, 1, 0, null, null, null, 0, 0], num: { ontime: 100, ng: 0, claim: 0 }, opinion: 'MSDS 개정본 제출 지연 외 특이사항 없음.' }
  const ev = [e1, e2, e3]
  ev.forEach((e) => { e.imp = autoImp(e) })
  return { sup, ev, sample: true }
}

/* ---------- 점수 계산 ---------- */
export function numPt(it: NumItem, v: unknown, max: number): number | null {
  if (v === '' || v == null || Number.isNaN(Number(v))) return null
  const x = Number(v)
  const t = it.t
  const k = it.dir === 'ge' ? (x >= t[0] ? 0 : x >= t[1] ? 1 : x >= t[2] ? 2 : 3) : (x <= t[0] ? 0 : x <= t[1] ? 1 : x <= t[2] ? 2 : 3)
  return max * RATE[k]
}
export function hint(it: NumItem, max: number) {
  const p = RATE.map((r) => fmt(max * r))
  return it.dir === 'ge'
    ? `${it.t[0]} 이상 ${p[0]} · ${it.t[1]} 이상 ${p[1]} · ${it.t[2]} 이상 ${p[2]} · 미만 0`
    : `${it.t[0]} 이하 ${p[0]} · ${it.t[1]} 이하 ${p[1]} · ${it.t[2]} 이하 ${p[2]} · 초과 0`
}
export type Pt = number | null | 'NA'
export function pts(ev: Evaluation): Pt[] {
  const S = SETS[ev.type]
  return S.items.map((it, i) => {
    const lv = ev.lv[i]
    if (lv === 'na') return 'NA'
    if (it.num) return numPt(it, ev.num[it.num], S.max)
    return lv == null ? null : S.max * RATE[lv]
  })
}
export const isN = (v: Pt): v is number => typeof v === 'number'
export function raw(ev: Evaluation) {
  const S = SETS[ev.type]
  let v = 0
  let m = 0
  let na = 0
  pts(ev).forEach((x) => { if (x === 'NA') na += 1; else { m += S.max; if (isN(x)) v += x } })
  return { v: r1(v), m, na }
}
export const total = (ev: Evaluation) => { const r = raw(ev); return r.m ? r1((r.v / r.m) * 100) : 0 }
export const done = (ev: Evaluation) => pts(ev).every((p) => p != null)
export type Grade = 'A' | 'B' | 'C' | 'D'
export const grade = (t: number): Grade => (t >= 90 ? 'A' : t >= 80 ? 'B' : t >= 70 ? 'C' : 'D')
export const evGrade = (ev: Evaluation): Grade | '' => (done(ev) ? grade(total(ev)) : '')
export const GTXT: Record<Grade, string> = { A: '우수 — 현 수준 유지', B: '양호 — 지적사항만 개선', C: '보통 — 개선계획 제출 요구', D: '미흡 — 개선 후 3개월 내 재평가, 거래 검토' }
export const GNEXT: Record<Grade, number> = { A: 12, B: 12, C: 6, D: 3 }

/** 만점의 40% 이하 항목을 개선요구로 자동 등록한다 (이미 적은 내용은 유지). */
export function autoImp(ev: Evaluation): ImpRow[] {
  const S = SETS[ev.type]
  const p = pts(ev)
  const old = ev.imp || []
  return p.map((v, i) => ({ i, v })).filter((x) => isN(x.v) && x.v <= S.max * 0.4)
    .map((x) => old.find((r) => r.i === x.i) || { i: x.i, text: `${S.items[x.i].n} 개선`, due: addD(ev.date, 30), result: '', done: false })
}
export const latest = (db: SupplierDb, id: string) => db.ev.filter((e) => e.sup === id).sort((a, b) => b.date.localeCompare(a.date))[0]
export function supInfo(db: SupplierDb, s: Supplier) {
  const e = latest(db, s.id)
  const g = e ? evGrade(e) : ''
  return {
    e, t: e ? total(e) : null, g,
    next: g ? addM(e.date, GNEXT[g]) : '',
    open: db.ev.filter((x) => x.sup === s.id).reduce((a, x) => a + x.imp.filter((r) => !r.done).length, 0),
  }
}
