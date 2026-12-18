import {
  BarChart3, Building2, Map as MapIcon, ClipboardCheck, Factory, FileText, LayoutDashboard, Presentation, FlaskConical,
  Settings, ShieldAlert, ShieldCheck, Smile, Users, Wrench, type LucideIcon,
} from 'lucide-react'

export type Role = 'guest' | 'viewer' | 'editor' | 'admin'

export interface NavItem {
  label: string
  href?: string
  minRole?: Role
  soon?: boolean
  testing?: boolean
  children?: NavItem[]
}

export interface NavSection {
  id: string
  label: string
  icon: LucideIcon
  href?: string
  minRole?: Role
  testing?: boolean
  children?: NavItem[]
}

export const NAV: NavSection[] = [
  { id: 'dashboard', label: '대시보드', icon: LayoutDashboard, href: '/' },
  {
    id: 'process', label: '공정관리', icon: ClipboardCheck, href: '/checksheets',
  },
  { id: 'process-layout', label: '공정 레이아웃', icon: MapIcon, href: '/process-check/layout', testing: true, minRole: 'editor' },
  { id: 'shipment', label: '재고 관리', icon: Factory, href: '/shipment', testing: true },
  {
    id: 'equipment', label: '설비관리', icon: Wrench, minRole: 'editor', children: [
      { label: 'MTBF · MTTR 현황', href: '/equipment/mtbf-mttr', testing: true, minRole: 'admin' },
      { label: '계측기 이력관리', href: '/equipment/gauges', testing: true },
      { label: '소모품 (설비재고)', href: '/equipment/consumables', soon: true, minRole: 'admin' },
    ],
  },
  {
    id: 'quality', label: '품질관리', icon: ShieldCheck, minRole: 'editor', children: [
      { label: '부적합관리', href: '/quality/nonconformity', minRole: 'admin' },
      { label: '폐기품 관리', href: '/quality/scrap', testing: true, minRole: 'admin' },
      { label: '변경점관리 (4M)', href: '/quality/change-points', minRole: 'admin' },
      { label: '자격인증 관리', href: '/quality/qualifications', minRole: 'editor' },
      { label: '내 시험', href: '/quality/my-exams', minRole: 'editor' },
      { label: 'IATF 16949', href: '/quality/iatf', minRole: 'admin' },
      { label: '협력업체 평가', href: '/quality/supplier-evaluation', testing: true, minRole: 'admin' },
      { label: '교육관리', href: '/quality/education', testing: true, minRole: 'admin' },
    ],
  },
  {
    id: 'development', label: '개발관리', icon: FlaskConical, minRole: 'admin', children: [
      { label: '도면 이력관리', href: '/development/drawings' },
    ],
  },
  { id: 'risk', label: '위험성평가', icon: ShieldAlert, href: '/risk-assessment', minRole: 'admin' },
  {
    id: 'customer', label: '고객관리', icon: Building2, minRole: 'admin', children: [
      { label: '고객심사현황', href: '/customer/audit-status' },
      { label: 'QSA · QPA', href: '/customer/qsa-qpa', soon: true },
    ],
  },
  { id: 'customer-satisfaction', label: '고객만족관리', icon: Smile, href: '/customer/satisfaction', minRole: 'admin' },
  {
    id: 'kpi', label: 'KPI 관리', icon: BarChart3, minRole: 'admin', children: [
      { label: '수입검사 KPI', href: '/quality/kpi' },
      { label: '공정불량률 KPI', href: '/quality/kpi/process' },
      { label: '출하검사 KPI', href: '/quality/kpi/outgoing' },
      { label: '고객부적합 KPI', href: '/quality/kpi/customer' },
      { label: '납기준수 KPI', href: '/quality/kpi/delivery' },
    ],
  },
  { id: 'management-review', label: '경영검토보고서', icon: Presentation, href: '/management-review', minRole: 'admin' },
  { id: 'documents', label: '문서관리', icon: FileText, href: '/explorer' },
  {
    id: 'organization', label: '조직/사용자', icon: Users, children: [
      { label: '조직도', href: '/organization' },
      { label: '사용자 관리', href: '/admin/users', minRole: 'editor' },
    ],
  },
  {
    id: 'system', label: '시스템관리', icon: Settings, minRole: 'editor', children: [
      { label: '설정', href: '/settings', minRole: 'editor' },
      { label: '기능 연결도', href: '/system-map', minRole: 'admin' },
      { label: '시스템 로그', href: '/system-logs', minRole: 'admin' },
    ],
  },
]

/** 게스트 권한이 볼 수 있는 화면. 여기에 더하면 proxy.ts 의 GUEST_APIS 에 그 화면이 읽는 API 도 더한다. */
export const GUEST_NAV: NavSection[] = [
  { id: 'organization', label: '조직도', icon: Users, href: '/organization' },
]

/** 사이드바 메뉴에 없는 화면의 이름 (서식·점검표 상세 등). 더 긴 주소가 먼저 맞는다. */
const EXTRA_PAGE_LABELS: [string, string][] = [
  ['/approvals', '결재 현황'],
  ['/upload', '문서 등록'],
  ['/process-check/layout', '공정 LAY-OUT'],
  ['/process-check', '공정 점검'],
  ['/shipment/doc-flow', '입고 · 이력 · 출하 현황'],
  ['/shipment/incoming-inspection', '수입검사 성적서'],
  ['/shipment/lot-card', 'LOT 이력카드'],
  ['/shipment/outgoing-report', '출하성적서'],
  ['/checksheets/daily', '설비 일상점검'],
  ['/checksheets/5s', '3정 5S'],
  ['/checksheets/temp-humidity', '온·습도 점검'],
  ['/checksheets/liquid-analysis', '액분석'],
  ['/m', '모바일 현황판'],
]

function navEntries(items: (NavSection | NavItem)[]): [string, string][] {
  return items.flatMap((item) => [
    ...(item.href ? [[item.href.split('?')[0], item.label] as [string, string]] : []),
    ...navEntries(item.children ?? []),
  ])
}

const PAGE_LABELS = [...EXTRA_PAGE_LABELS, ...navEntries(NAV)].sort((a, b) => b[0].length - a[0].length)

/** 주소로 화면 이름을 찾는다. 주소창으로 바로 들어와도 탭에 화면 이름을 붙이기 위해 쓴다. */
export function pageLabelFor(pathname: string): string | null {
  if (pathname === '/') return '대시보드'
  const found = PAGE_LABELS.find(([path]) => path !== '/' && (pathname === path || pathname.startsWith(`${path}/`)))
  return found?.[1] ?? null
}

/** 메뉴 검색·즐겨찾기에서 쓰는 화면 하나 (사이드바의 하위 메뉴 끝까지 펼친 것). */
export interface NavLink {
  href: string
  label: string
  /** 이 화면이 속한 메뉴 이름. 예) 품질관리 */
  group: string
  /** 소속 메뉴(사이드바 섹션)의 아이콘 */
  icon: LucideIcon
  minRole?: Role
  testing?: boolean
}

function collectNavLinks(items: NavItem[], section: NavSection, inheritedRole: Role | undefined): NavLink[] {
  return items.flatMap((item) => {
    const minRole = item.minRole ?? inheritedRole
    return [
      ...(item.href && !item.soon ? [{ href: item.href, label: item.label, group: section.label, icon: section.icon, minRole, testing: item.testing }] : []),
      ...collectNavLinks(item.children ?? [], section, minRole),
    ]
  })
}

const MENU_LINKS: NavLink[] = NAV.flatMap((section) => [
  ...(section.href ? [{ href: section.href, label: section.label, group: section.label, icon: section.icon, minRole: section.minRole, testing: section.testing }] : []),
  ...collectNavLinks(section.children ?? [], section, section.minRole),
])

/** 사이드바 메뉴에는 없지만 즐겨찾기·메뉴 검색으로 바로 열 수 있는 공정관리 화면. 층은 주소에 넣지 않고 들어가는 사람의 층으로 열린다. */
const PROCESS_SECTION = NAV.find((section) => section.id === 'process')!
const PROCESS_SHORTCUTS: NavLink[] = [
  ['/checksheets?tab=5s', '3정 5S'],
  ['/checksheets?tab=daily', '설비 일상점검'],
  ['/checksheets?tab=temp', '온/습도'],
  ['/checksheets?tab=process', '공정 점검'],
  ['/checksheets?tab=liquid', '액분석'],
].map(([href, label]) => ({ href, label, group: PROCESS_SECTION.label, icon: PROCESS_SECTION.icon }))

export const NAV_LINKS: NavLink[] = [...MENU_LINKS, ...PROCESS_SHORTCUTS]

const ROLE_LEVEL: Record<Role, number> = { guest: 0, viewer: 1, editor: 2, admin: 3 }

/** 이 권한으로 볼 수 있는 화면인지 (사이드바와 같은 기준) */
export function canSeeNav(role: Role | undefined, minRole?: Role) {
  return !minRole || !role || ROLE_LEVEL[role] >= ROLE_LEVEL[minRole]
}
