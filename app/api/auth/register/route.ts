import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { hashPassword, insertUser, isUsernameTaken } from '@/lib/auth'
import { appendAuditLog } from '@/lib/storage'
import { clientIp, lockedSeconds, lockMessage, recordAttempt, REGISTER_BY_IP } from '@/lib/login-throttle'
import { apiError } from '@/lib/api-helpers'

export async function POST(req: NextRequest) {
  // 가입 요청은 누구나 보낼 수 있어서, 한 접속 주소로 계속 보내 대기 목록을 채우지 못하게 한다
  const ipKey = `register:ip:${clientIp(req.headers)}`
  const locked = lockedSeconds(ipKey)
  if (locked > 0) {
    return NextResponse.json({ error: lockMessage(locked) }, { status: 429, headers: { 'Retry-After': String(locked) } })
  }
  recordAttempt(ipKey, REGISTER_BY_IP)
  const body = await req.json().catch(() => ({}))
  const username = typeof body.username === 'string' ? body.username.trim() : ''
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!username || !displayName || !password) {
    return apiError('모든 필드를 입력해주세요.', 400)
  }

  if (username.length < 3) {
    return apiError('아이디는 3자 이상이어야 합니다.', 400)
  }

  if (password.length < 4) {
    return apiError('비밀번호는 4자 이상이어야 합니다.', 400)
  }

  if (await isUsernameTaken(username)) {
    return apiError('이미 사용 중인 아이디입니다.', 409)
  }

  const passwordHash = await hashPassword(password)
  const newUser = {
    id: randomUUID(),
    username,
    displayName,
    passwordHash,
    role: 'viewer' as const,
    status: 'pending' as const,
    createdAt: new Date().toISOString(),
  }

  if (!(await insertUser(newUser))) {
    return apiError('이미 사용 중인 아이디입니다.', 409)
  }
  await appendAuditLog({ action: 'CREATE', target: 'user', detail: `${displayName}(${username}) 회원가입 — 승인 대기`, userId: newUser.id, userName: displayName })

  return NextResponse.json({ success: true })
}
