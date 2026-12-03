import { NextRequest, NextResponse } from 'next/server'
import { getUserFromHeaders } from '@/lib/auth'
import { buildHanbitWorkbook } from '@/lib/hanbit-excel'
import type { Report } from '@/components/shipment/outgoing-forms/sheet-parts'

// 한빛티앤아이 검사 성적서: 화면의 성적서 내용을 고객 엑셀 양식에 채워 내려준다.
export async function POST(request: NextRequest) {
  const user = await getUserFromHeaders(request.headers)
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })

  const body = await request.json().catch(() => null) as { report?: Report } | null
  const report = body?.report
  if (!report || typeof report !== 'object' || typeof report.lotSize !== 'string') {
    return NextResponse.json({ error: '성적서 내용이 올바르지 않습니다.' }, { status: 400 })
  }

  try {
    const { buffer, filename } = await buildHanbitWorkbook(report, user.displayName)
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '엑셀을 만들지 못했습니다.' }, { status: 400 })
  }
}

export const dynamic = 'force-dynamic'
