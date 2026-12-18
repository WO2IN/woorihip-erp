import { NextRequest, NextResponse } from 'next/server'
import { findUserById, updateUser, deleteUser, hashPassword, canManageUsers, type UserPatch } from '@/lib/auth'
import { appendAuditLog } from '@/lib/storage'
import { isAllowedJobTitle, parseJobTitle } from '@/lib/user-job-titles'
import { apiError, authorize } from '@/lib/api-helpers'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  if (!canManageUsers(requestUser.role)) {
    return apiError('권한이 없습니다.', 403)
  }

  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const { displayName, password, floor, jobTitle, department, approve } = body

  const targetUser = await findUserById(id)
  if (!targetUser) {
    return apiError('사용자를 찾을 수 없습니다.', 404)
  }

  // System 계정의 이름·권한·비밀번호는 본인만 바꾼다. 직급·부서·층·서명은 다른 관리자도 바꿀 수 있다.
  if (targetUser.isSystem && targetUser.id !== requestUser.id) {
    if ((displayName && displayName !== targetUser.displayName) || (body.role && body.role !== 'system') || password) {
      return apiError('System 계정의 이름·권한·비밀번호는 본인만 바꿀 수 있습니다.', 403)
    }
  } else if (body.role === 'system' && !requestUser.isSystem) {
    return apiError('System 권한은 System 계정만 줄 수 있습니다.', 403)
  }
  const isSystem = body.role ? body.role === 'system' : Boolean(targetUser.isSystem)
  const role = body.role === 'system' ? 'admin' : body.role

  const patch: UserPatch = {}
  const changes: string[] = []
  const roleLabels: Record<string, string> = { guest: '게스트', viewer: '일반', editor: '담당자', admin: '관리자' }

  if (displayName && displayName !== targetUser.displayName) {
    changes.push(`이름 ${targetUser.displayName} -> ${displayName}`)
    patch.displayName = displayName
  }
  if (role && ['guest', 'viewer', 'editor', 'admin'].includes(role) && (role !== targetUser.role || isSystem !== Boolean(targetUser.isSystem))) {
    const before = targetUser.isSystem ? 'System' : roleLabels[targetUser.role] ?? targetUser.role
    changes.push(`권한 ${before} -> ${isSystem ? 'System' : roleLabels[role] ?? role}`)
    patch.role = role
    patch.isSystem = isSystem
  }
  if (floor !== undefined) {
    const nextFloor = floor === '' || floor === null ? null : Number(floor)
    if (nextFloor !== null && ![1, 2, 3].includes(nextFloor)) {
      return apiError('층은 1, 2, 3 또는 미지정만 가능합니다.', 400)
    }
    const currentFloor = targetUser.floor ?? null
    if (nextFloor !== currentFloor) {
      const label = (value: number | null) => value ? `${value}층` : '미지정'
      changes.push(`층 ${label(currentFloor)} -> ${label(nextFloor)}`)
      patch.floor = nextFloor as 1 | 2 | 3 | null
    }
  }
  if (password) {
    patch.passwordHash = await hashPassword(password)
    changes.push('비밀번호 변경')
  }
  if (jobTitle !== undefined) {
    if (!isAllowedJobTitle(jobTitle)) {
      return apiError('유효하지 않은 직급입니다.', 400)
    }
    const next = parseJobTitle(jobTitle) ?? ''
    const current = targetUser.jobTitle?.trim() ?? ''
    if (next !== current) {
      changes.push(`직급 ${current || '미지정'} -> ${next || '미지정'}`)
      patch.jobTitle = next || null
    }
  }
  if (typeof department === 'string') {
    const next = department.trim().slice(0, 40)
    const current = targetUser.department ?? ''
    if (next !== current) {
      changes.push(`부서 ${current || '미지정'} -> ${next || '미지정'}`)
      patch.department = next || null
    }
  }
  if (approve === true && targetUser.status === 'pending') {
    patch.status = null
    changes.push('가입 승인')
  }

  const updated = (await updateUser(id, patch)) ?? targetUser
  await appendAuditLog({
    action: 'UPDATE',
    target: 'user',
    detail: changes.length > 0
      ? `${targetUser.displayName} 계정 수정: ${changes.join(', ')}`
      : `${targetUser.displayName} 계정 수정`,
    userId: requestUser.id,
    userName: requestUser.displayName,
  })

  return NextResponse.json({
    success: true,
    user: {
      id: updated.id,
      username: updated.username,
      displayName: updated.displayName,
      role: updated.role,
      isSystem: Boolean(updated.isSystem),
      floor: updated.floor,
      status: updated.status,
      hasSignature: Boolean(updated.hasSignature),
      jobTitle: updated.jobTitle ?? null,
      duty: updated.duty ?? null,
      department: updated.department ?? null,
      createdAt: updated.createdAt,
    },
  })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  if (!canManageUsers(requestUser.role)) {
    return apiError('권한이 없습니다.', 403)
  }

  const { id } = await params

  // Prevent deleting yourself
  if (requestUser.id === id) {
    return apiError('자신의 계정은 삭제할 수 없습니다.', 400)
  }

  const removedUser = await findUserById(id)
  if (!removedUser) {
    return apiError('사용자를 찾을 수 없습니다.', 404)
  }

  if (removedUser.isSystem) {
    return apiError('System 계정은 삭제할 수 없습니다.', 403)
  }

  await deleteUser(id)
  await appendAuditLog({ action: 'DELETE', target: 'user', detail: `${removedUser.displayName} 계정 삭제`, userId: requestUser.id, userName: requestUser.displayName })

  return NextResponse.json({ success: true })
}
