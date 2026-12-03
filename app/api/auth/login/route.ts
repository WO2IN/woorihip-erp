import { NextRequest, NextResponse } from 'next/server'
import {
  authenticate,
  createSessionToken,
  SESSION_COOKIE,
  sessionCookieFor,
  toPublicUser,
  touchUserLastSeen,
} from '@/lib/auth'
import { clearAttempts, clientIp, LOGIN_BY_IP, LOGIN_BY_USER, lockedSeconds, lockMessage, recordAttempt } from '@/lib/login-throttle'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const { username, password } = body

  if (!username || !password) {
    return NextResponse.json(
      { error: '아이디와 비밀번호를 입력해주세요.' },
      { status: 400 }
    )
  }

  // 같은 아이디나 같은 접속 주소로 계속 틀리면 잠시 막는다
  const userKey = `login:user:${String(username).trim().toLowerCase()}`
  const ipKey = `login:ip:${clientIp(req.headers)}`
  const locked = Math.max(lockedSeconds(userKey), lockedSeconds(ipKey))
  if (locked > 0) {
    return NextResponse.json({ error: lockMessage(locked) }, { status: 429, headers: { 'Retry-After': String(locked) } })
  }

  const user = await authenticate(username, password)

  if (!user) {
    recordAttempt(userKey, LOGIN_BY_USER)
    recordAttempt(ipKey, LOGIN_BY_IP)
    return NextResponse.json(
      { error: '아이디 또는 비밀번호가 올바르지 않습니다.' },
      { status: 401 }
    )
  }

  if (user.status === 'pending') {
    return NextResponse.json(
      { error: '관리자 승인 대기 중입니다. 승인 후 로그인할 수 있습니다.' },
      { status: 403 }
    )
  }

  clearAttempts(userKey)
  await touchUserLastSeen(user.id, { force: true })

  const response = NextResponse.json({
    success: true,
    user: toPublicUser(user),
  })
  response.cookies.set(SESSION_COOKIE, createSessionToken(user), sessionCookieFor(req))
  return response
}
