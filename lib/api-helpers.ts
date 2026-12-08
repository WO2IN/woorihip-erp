import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { NextResponse, type NextRequest } from 'next/server'
import { canEdit, getUserFromHeaders } from '@/lib/auth'

type SessionUser = NonNullable<Awaited<ReturnType<typeof getUserFromHeaders>>>

export function apiError(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

/**
 * 로그인(401)과 편집 권한(403)을 한 번에 확인한다.
 * editDenied 를 주면 viewer 는 그 문구로 거절한다.
 *
 *   const auth = await authorize(request, { editDenied: '링크를 등록할 권한이 없습니다.' })
 *   if ('response' in auth) return auth.response
 *   const { user } = auth
 */
export async function authorize(
  request: Request,
  options: { editDenied?: string } = {},
): Promise<{ user: SessionUser } | { response: NextResponse }> {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return { response: apiError('로그인이 필요합니다.', 401) }
  if (options.editDenied && !canEdit(user.role)) return { response: apiError(options.editDenied, 403) }
  return { user }
}

const gzipAsync = promisify(gzip)

/**
 * 큰 JSON 목록용 응답. 클라이언트가 gzip 을 받을 수 있으면 직접 압축해서 보낸다.
 * (Next 의 자동 압축은 route handler 의 JSON 응답에는 적용되지 않는다. 689KB → 약 108KB)
 */
export async function largeJson(request: NextRequest, data: unknown) {
  const body = Buffer.from(JSON.stringify(data))
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Vary: 'Accept-Encoding' }
  if (body.length < 1024 || !/\bgzip\b/.test(request.headers.get('accept-encoding') ?? '')) {
    return new NextResponse(body, { headers })
  }
  const compressed = await gzipAsync(body, { level: 4 })
  return new NextResponse(compressed, { headers: { ...headers, 'Content-Encoding': 'gzip' } })
}
