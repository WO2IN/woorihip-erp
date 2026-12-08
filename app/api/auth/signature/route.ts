import { NextRequest, NextResponse } from 'next/server'
import { findSignerIdByName, findUserById, getUserFromHeaders, toPublicUser, writeUserSignature, readUserSignature, canManageUsers } from '@/lib/auth'
import { prepareSignature } from '@/lib/signature'
import { apiError } from '@/lib/api-helpers'

const APPROVER_NAME = '조승현'

async function currentUser(request: NextRequest) {
  const session = await getUserFromHeaders(request.headers)
  if (!session) return null
  return findUserById(session.id)
}

export async function GET(request: NextRequest) {
  const user = await currentUser(request)
  if (!user) return apiError('로그인이 필요합니다.', 401)
  // 문서 승인란용: 승인자(조승현 부장) 서명. 서명 이미지만 내보내고 계정 정보는 내보내지 않는다.
  if (request.nextUrl.searchParams.get('approver') === '1') {
    const signerId = await findSignerIdByName(APPROVER_NAME)
    const image = signerId ? await readUserSignature(signerId) : null
    if (!image) return new NextResponse(null, { status: 404 })
    const prepared = await prepareSignature(image)
    return new NextResponse(new Uint8Array(prepared ?? image), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' } })
  }
  const requested = request.nextUrl.searchParams.get('userId')
  let id = user.id
  if (requested && /^[a-f0-9-]{36}$/i.test(requested)) {
    if (requested !== user.id && !canManageUsers(user.role)) {
      return apiError('권한이 없습니다.', 403)
    }
    id = requested
  }
  const image = await readUserSignature(id)
  if (!image) return new NextResponse(null, { status: 404 })
  const prepared = await prepareSignature(image)
  return new NextResponse(new Uint8Array(prepared ?? image), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'private, no-store',
    },
  })
}

function resolveSignatureTargetId(sessionUser: NonNullable<Awaited<ReturnType<typeof currentUser>>>, requested: string | null) {
  if (!requested || !/^[a-f0-9-]{36}$/i.test(requested) || requested === sessionUser.id) {
    return sessionUser.id
  }
  if (!canManageUsers(sessionUser.role)) {
    return null
  }
  return requested
}

export async function PUT(request: NextRequest) {
  const user = await currentUser(request)
  if (!user) return apiError('로그인이 필요합니다.', 401)

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  const requested = typeof form?.get('userId') === 'string' ? String(form.get('userId')) : null
  const targetId = resolveSignatureTargetId(user, requested)
  if (!targetId) return apiError('권한이 없습니다.', 403)
  if (!(file instanceof File)) return apiError('서명 그림을 선택해 주세요.', 400)
  if (file.size > 2 * 1024 * 1024) return apiError('서명 그림은 2MB까지 올릴 수 있습니다.', 400)

  const png = await prepareSignature(Buffer.from(await file.arrayBuffer()))
  if (!png) return apiError('png, jpg 그림만 서명으로 저장할 수 있습니다.', 400)
  await writeUserSignature(targetId, png)
  const updated = await findUserById(targetId)
  if (!updated) return apiError('사용자를 찾을 수 없습니다.', 404)
  return NextResponse.json({ ok: true, user: toPublicUser(updated) })
}

export async function DELETE(request: NextRequest) {
  const user = await currentUser(request)
  if (!user) return apiError('로그인이 필요합니다.', 401)
  const requested = request.nextUrl.searchParams.get('userId')
  const targetId = resolveSignatureTargetId(user, requested)
  if (!targetId) return apiError('권한이 없습니다.', 403)
  await writeUserSignature(targetId, null)
  const updated = await findUserById(targetId)
  if (!updated) return apiError('사용자를 찾을 수 없습니다.', 404)
  return NextResponse.json({ ok: true, user: toPublicUser(updated) })
}

export const dynamic = 'force-dynamic'
