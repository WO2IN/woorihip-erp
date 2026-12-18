import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth'
import { GUEST_NAV } from '@/lib/nav'

const PUBLIC_PATHS = new Set(['/login', '/api/auth/login', '/api/auth/register', '/api/auth/session', '/manifest.webmanifest'])
// 관리자만 볼 수 있는 화면(고객관리·품질관리(교육 포함)·KPI 관리·위험성평가·MTBF/MTTR·소모품·기능 연결도)과 그 API. lib/nav.ts의 minRole: 'admin' 과 맞춘다.
const ADMIN_PAGE_PREFIXES = ['/management-review', '/development', '/customer', '/quality', '/risk-assessment', '/equipment/mtbf-mttr', '/equipment/consumables', '/system-map']
const ADMIN_API_PREFIXES = ['/api/customer', '/api/quality', '/api/risk-assessment', '/api/education', '/api/equipment/mtbf-mttr']
// 게스트 권한은 아래 화면과 API 를 읽기만 한다. 나머지는 모두 막는다.
// 설비관리·공정 레이아웃은 담당자 이상. lib/nav.ts 의 minRole: 'editor' 와 맞춘다.
const EDITOR_PREFIXES = ['/equipment', '/api/equipment', '/api/gauges', '/process-check/layout', '/api/process-layout']
// 담당자는 품질관리 중 시험만 본다. 아래 화면·요청만 관리자 전용에서 풀어 준다.
// 검사원 시험은 배정받은 것만 '내 시험'(my-exams)으로 내므로 inspector-exams 는 관리자 전용이다.
const EXAM_PAGES = ['/quality/qualifications', '/quality/my-exams']
const EXAM_APIS = ['/api/quality/my-exams', '/api/quality/internal-auditor-exams']
const GUEST_PAGES = GUEST_NAV.map((section) => section.href!)
const GUEST_APIS = ['/api/organization']

function under(pathname: string, prefixes: string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next()
  const user = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)

  if (!user) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
    }
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (user.role === 'guest') {
    // 읽기 요청만 통과시킨다. 화면 주소로 보내는 POST(서버 액션)도 여기서 막힌다.
    const reading = request.method === 'GET' || request.method === 'HEAD'
    if (reading && (GUEST_PAGES.includes(pathname) || GUEST_APIS.includes(pathname))) return NextResponse.next()
    if (!reading || pathname.startsWith('/api/')) {
      return NextResponse.json({ error: '게스트 계정은 이용할 수 없습니다.' }, { status: 403 })
    }
    return NextResponse.redirect(new URL(GUEST_PAGES[0], request.url))
  }

  if (user.role === 'viewer' && under(pathname, EDITOR_PREFIXES)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: '담당자 이상만 이용할 수 있습니다.' }, { status: 403 })
    }
    return NextResponse.redirect(new URL('/', request.url))
  }

  const exam = user.role === 'editor' && (
    EXAM_PAGES.includes(pathname)
    || EXAM_APIS.includes(pathname)
    || (pathname === '/api/quality/qualifications' && request.method === 'GET')
  )

  if (user.role !== 'admin' && !exam) {
    if (under(pathname, ADMIN_API_PREFIXES)) {
      return NextResponse.json({ error: '관리자만 이용할 수 있습니다.' }, { status: 403 })
    }
    if (under(pathname, ADMIN_PAGE_PREFIXES)) {
      return NextResponse.redirect(new URL('/', request.url))
    }
  }
  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|logo\\.png|new-logo\\.png|new-logo-dark\\.png|pwa/|sw\\.js).*)',
  ],
}
