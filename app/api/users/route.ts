import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { listUsers, insertUser, hashPassword, canManageUsers } from '@/lib/auth'
import type { User } from '@/lib/types'
import { isAllowedJobTitle, parseJobTitle } from '@/lib/user-job-titles'
import { apiError, authorize } from '@/lib/api-helpers'

export async function GET(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  if (!canManageUsers(requestUser.role)) {
    return apiError('권한이 없습니다.', 403)
  }

  const users = (await listUsers()).map(u => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    floor: u.floor,
    status: u.status,
    hasSignature: Boolean(u.hasSignature),
    lastSeenAt: u.lastSeenAt ?? null,
    jobTitle: u.jobTitle ?? null,
    duty: u.duty ?? null,
    createdAt: u.createdAt,
  }))

  return NextResponse.json({ data: users })
}

export async function POST(req: NextRequest) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  if (!canManageUsers(requestUser.role)) {
    return apiError('권한이 없습니다.', 403)
  }

  const body = await req.json().catch(() => ({}))
  const { username, displayName, password, role, floor, jobTitle } = body

  if (!username || !displayName || !password || !role) {
    return apiError('모든 필드를 입력해주세요.', 400)
  }

  if (floor !== undefined && floor !== '' && ![1, 2, 3].includes(Number(floor))) {
    return apiError('유효하지 않은 층입니다.', 400)
  }

  if (!['viewer', 'editor', 'admin'].includes(role)) {
    return apiError('유효하지 않은 권한입니다.', 400)
  }

  if (!isAllowedJobTitle(jobTitle)) {
    return apiError('유효하지 않은 직급입니다.', 400)
  }
  const parsedJobTitle = parseJobTitle(jobTitle)

  const newUser: User = {
    id: randomUUID(),
    username,
    displayName,
    passwordHash: await hashPassword(password),
    role,
    floor: floor ? Number(floor) as 1 | 2 | 3 : undefined,
    ...(parsedJobTitle ? { jobTitle: parsedJobTitle } : {}),
    createdAt: new Date().toISOString(),
  }

  if (!(await insertUser(newUser))) {
    return apiError('이미 사용 중인 아이디입니다.', 409)
  }

  return NextResponse.json({
    success: true,
    user: {
      id: newUser.id,
      username,
      displayName,
      role,
      floor: newUser.floor,
      hasSignature: false,
      jobTitle: newUser.jobTitle ?? null,
      createdAt: newUser.createdAt,
    },
  })
}
