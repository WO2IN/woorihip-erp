import { NextRequest, NextResponse } from 'next/server'
import { getUserFromHeaders } from '@/lib/auth'
import { loadHanbitLayout } from '@/lib/hanbit-excel'

// 한빛티앤아이 검사 성적서: 품명(mm 규격)에 맞는 고객 엑셀 양식 시트의 모양(칸·글자·테두리·그림)을 내려준다.
export async function GET(request: NextRequest) {
  if (!await getUserFromHeaders(request.headers)) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  }
  const product = request.nextUrl.searchParams.get('product') ?? ''
  try {
    const layout = await loadHanbitLayout({ product, spec: product })
    return NextResponse.json({ data: layout })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '양식을 읽지 못했습니다.' }, { status: 400 })
  }
}

export const dynamic = 'force-dynamic'
