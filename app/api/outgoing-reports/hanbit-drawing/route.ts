import { NextRequest, NextResponse } from 'next/server'
import { canEdit, getUserFromHeaders } from '@/lib/auth'
import { deleteHanbitDrawing, saveHanbitDrawing } from '@/lib/hanbit-excel'
import { appendAuditLog } from '@/lib/storage'

const MAX_BYTES = 15 * 1024 * 1024

// 한빛 검사 성적서 도면 그림 넣기: 품명(폭)마다 저장해 같은 폭의 성적서에 쓴다.
export async function POST(request: NextRequest) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (!canEdit(user.role)) return NextResponse.json({ error: '도면을 넣을 권한이 없습니다.' }, { status: 403 })

  const form = await request.formData().catch(() => null)
  const product = String(form?.get('product') ?? '').trim()
  const file = form?.get('file')
  if (!product) return NextResponse.json({ error: '품명을 먼저 고르세요.' }, { status: 400 })
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: '도면 그림 파일을 고르세요.' }, { status: 400 })
  if (!file.type.startsWith('image/')) return NextResponse.json({ error: '그림 파일(png, jpg)만 넣을 수 있습니다.' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: '도면 그림은 15MB 이하만 넣을 수 있습니다.' }, { status: 400 })

  try {
    const key = await saveHanbitDrawing(product, Buffer.from(await file.arrayBuffer()), user)
    await appendAuditLog({ action: 'UPDATE', target: 'hanbit-drawing', detail: `한빛 도면 넣기 (${key})`, userId: user.id, userName: user.displayName })
    return NextResponse.json({ ok: true, key })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '도면을 저장하지 못했습니다.' }, { status: 400 })
  }
}

// 도면 지우기: 그 폭의 도면 자리를 비운다 (모델 기본 도면도 숨김). 다시 넣으면 새 그림이 나온다.
export async function DELETE(request: NextRequest) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (!canEdit(user.role)) return NextResponse.json({ error: '도면을 지울 권한이 없습니다.' }, { status: 403 })
  const body = await request.json().catch(() => null) as { product?: unknown } | null
  const product = String(body?.product ?? '').trim()
  if (!product) return NextResponse.json({ error: '품명을 먼저 고르세요.' }, { status: 400 })
  try {
    const key = await deleteHanbitDrawing(product)
    await appendAuditLog({ action: 'DELETE', target: 'hanbit-drawing', detail: `한빛 도면 삭제 (${key})`, userId: user.id, userName: user.displayName })
    return NextResponse.json({ ok: true, key })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '도면을 지우지 못했습니다.' }, { status: 400 })
  }
}

export const dynamic = 'force-dynamic'
