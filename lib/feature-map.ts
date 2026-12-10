import generated from './generated/feature-map.json'

/**
 * 기능 연결도(/system-map) 데이터.
 * 화면 · 연결은 scripts/gen-feature-map.mjs 가 코드에서 자동으로 만든다 (빌드 때 다시 만들어짐).
 * 이 파일에는 코드로 알 수 없는 것만 적는다: 데이터 이름(한글), 아직 코드가 없는 예정 · 제안 연결.
 */

export type FeatureNode = {
  id: string
  label: string
  group: string
  status?: 'testing' | 'soon'
  reads: string[]
  writes: string[]
}

export type FeatureEdge = {
  from: string
  to: string
  /** auto: 코드에서 찾은 연결 · plan: 예정 · idea: 제안 */
  kind: 'auto' | 'plan' | 'idea'
  /** auto: 오가는 데이터 키 */
  data?: string[]
  /** plan · idea: 무엇이 넘어갈지 */
  note?: string
}

export type FeatureGroup = { id: string; label: string }

/** 데이터 키 → 한글 이름. 없는 키는 아래 접두어 규칙, 그래도 없으면 키를 그대로 보여 준다. */
const DATA_LABELS: Record<string, string> = {
  approvals: '결재',
  auditLogs: '작업 기록',
  'config:companies': '업체 목록',
  'config:products': '품목 목록',
  'config:document-types': '서류 종류',
  'config:materials': '재질 목록',
  'config:specifications': '규격 목록',
  'config:risk': '위험성평가 기준',
  'customer-audits': '고객 심사',
  customerNonconformities: '고객 부적합',
  incomingNonconformities: '입고 부적합',
  outgoingNonconformities: '출고 부적합',
  processNonconformities: '공정 부적합',
  'development-change-requests': '문서 변경신청',
  'equipment-reliability-targets': 'MTBF · MTTR 목표',
  external_links: '바로가기 링크',
  floor3WorkLogs: '3층 작업일보',
  hanbitDrawings: '도면',
  iatfInternalAudit: '내부심사',
  'incoming-inspections': '수입검사 성적서',
  inspectorExams: '검사원 시험',
  internalAuditorExams: '내부심사원 시험',
  inventory: '입고 기록',
  'lot-cards': '이력카드',
  manual_absences: '부재 일정',
  manual_tasks: '수동 업무',
  metadata: '등록 문서',
  notifications: '알림',
  organization: '조직 · 사람',
  'outgoing-reports': '출하성적서',
  platingInfoCsv: '품목 도금정보',
  processChecks: '공정 점검 기록',
  processHiddenLines: '공정 점검 라인',
  processTemplates: '공정 점검 양식',
  'qualification-ledger': '자격 대장',
  'quality-scrap': '폐기품',
  'risk-assessments': '위험성평가',
  supplierEvaluation: '협력업체 평가',
  'suitability-sheet': '적격성평가서',
  'suitability-stamps': '적격성 도장',
  'trace-barcodes': '바코드',
}

const DATA_PREFIX: [RegExp, string][] = [
  [/^dailyCheck/, '설비 일상점검'],
  [/^fiveS/, '3정 5S'],
  [/^tempHumidity/, '온 · 습도 점검'],
  [/^liquid/, '액분석'],
  [/^gauge/i, '계측기'],
  [/^edu-/, '교육'],
  [/^equipment/, '설비'],
]

export function dataLabel(key: string) {
  return DATA_LABELS[key] ?? DATA_PREFIX.find(([re]) => re.test(key))?.[1] ?? key
}

/** 키 여러 개 → 겹치지 않는 한글 이름들 */
export function dataLabels(keys: string[]) {
  return [...new Set(keys.map(dataLabel))]
}

/** 아직 화면이 없는 예정 기능 */
const PLAN_NODES: FeatureNode[] = [
  { id: 'plan:delivery', label: '납품일정', group: 'etc', status: 'soon', reads: [], writes: [] },
]

/**
 * 예정 · 제안 연결 (코드가 아직 없어서 자동으로 못 찾는 것).
 * 실제 코드가 생겨 같은 연결이 자동으로 잡히면 여기 적힌 것은 화면에서 저절로 빠진다.
 * 주소가 바뀌어 없는 화면을 가리키면 그 줄은 무시된다.
 */
const PLAN_EDGES: FeatureEdge[] = [
  { from: 'plan:delivery', to: '/', kind: 'plan', note: '영업팀이 등록한 납품일을 모두가 봄' },
  { from: 'plan:delivery', to: 'scan', kind: 'plan', note: '납품일 순서로 작업' },
  { from: 'plan:delivery', to: '/shipment/outgoing-report', kind: 'plan', note: '납품일에 맞춰 출하' },
  ...['/quality/kpi', '/quality/kpi/process', '/quality/kpi/outgoing', '/quality/kpi/customer', '/quality/kpi/delivery'].map(
    (from): FeatureEdge => ({ from, to: '/management-review', kind: 'plan', note: 'KPI 실적' }),
  ),
  { from: '/quality/nonconformity', to: '/management-review', kind: 'plan', note: '고객 부적합' },
  { from: '/quality/supplier-evaluation', to: '/management-review', kind: 'plan', note: '협력업체 성과' },
  { from: '/quality/iatf', to: '/management-review', kind: 'plan', note: '내부심사 결과' },
  { from: '/management-review', to: '/approvals', kind: 'plan', note: '보고서 결재' },
  { from: '/management-review', to: '/explorer', kind: 'plan', note: '결재된 보고서 PDF를 연도별 보관' },
  { from: '/development', to: '/explorer', kind: 'plan', note: '양산으로 넘길 때 관리계획서 · 작업표준 연결' },
  { from: '/customer/qsa-qpa', to: '/explorer', kind: 'plan', note: '심사 체크리스트 · 증빙 보관' },
  { from: '/equipment/consumables', to: 'bell', kind: 'plan', note: '안전재고보다 적으면 알림' },
  { from: 'scan', to: '/quality/nonconformity', kind: 'idea', note: '작업 중 불량 체크를 공정 부적합으로' },
  { from: 'plan:delivery', to: '/quality/kpi/delivery', kind: 'idea', note: '약속 납기와 실제 출하로 납기준수율 계산' },
  { from: '/quality/education', to: '/quality/qualifications', kind: 'idea', note: '교육 이수 기록을 자격 갱신 근거로' },
  { from: '/equipment/gauges', to: '/shipment/outgoing-report', kind: 'idea', note: '측정에 쓴 계측기의 교정 상태 확인' },
]

export type FeatureGraph = { groups: FeatureGroup[]; nodes: FeatureNode[]; edges: FeatureEdge[]; common: string[] }

/** 자동으로 찾은 연결 + 예정 · 제안 */
export function buildFeatureGraph(source: Omit<FeatureGraph, 'edges'> & { edges: { from: string; to: string; data: string[] }[] } = generated as never): FeatureGraph {
  const nodes = [...(source.nodes as FeatureNode[])]
  for (const node of PLAN_NODES) if (!nodes.some((n) => n.id === node.id)) nodes.push(node)
  const ids = new Set(nodes.map((n) => n.id))
  const auto: FeatureEdge[] = source.edges.map((e) => ({ ...e, kind: 'auto' }))
  const has = new Set(auto.map((e) => `${e.from}>${e.to}`))
  const planned = PLAN_EDGES.filter((e) => ids.has(e.from) && ids.has(e.to) && !has.has(`${e.from}>${e.to}`))
  return { groups: source.groups, nodes, edges: [...auto, ...planned], common: source.common }
}
