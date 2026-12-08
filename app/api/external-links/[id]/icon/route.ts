import { NextRequest, NextResponse } from 'next/server'
import { apiError, authorize } from '@/lib/api-helpers'
import { EXTERNAL_LINKS_COLLECTION, type ExternalLink } from '@/lib/external-links'
import { findRecords } from '@/lib/records'

export const dynamic = 'force-dynamic'

const TIMEOUT_MS = 5_000
const MAX_ICON_BYTES = 256 * 1024
const MAX_HTML_BYTES = 512 * 1024
/** 찾은 아이콘(없음 포함)을 서버 메모리에 하루 둔다. 키 = 링크 주소 */
const CACHE_MS = 24 * 60 * 60 * 1000
const cache = new Map<string, { at: number; icon: { body: ArrayBuffer; type: string } | null }>()

async function fetchLimited(url: string, limit: number) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'follow',
    headers: { 'user-agent': 'Mozilla/5.0 (link-icon)', accept: '*/*' },
  })
  if (!response.ok || !response.body) return null
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      // HTML 은 앞부분(<head>)만 있으면 되니 잘라서 쓴다. 아이콘은 너무 크면 버린다.
      if (limit === MAX_ICON_BYTES) return null
      break
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(Math.min(size, limit))
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk.subarray(0, bytes.length - offset), offset)
    offset += chunk.byteLength
    if (offset >= bytes.length) break
  }
  return { bytes, type: response.headers.get('content-type') ?? '', url: response.url || url }
}

/** 페이지 <head> 의 <link rel="...icon..." href="..."> 주소들. 큰 아이콘(apple-touch-icon)부터. */
function iconLinksOf(html: string, base: string) {
  const found: { href: string; rank: number }[] = []
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = tag.match(/\brel\s*=\s*["']?([^"'>]+)/i)?.[1]?.toLowerCase() ?? ''
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] ?? tag.match(/\bhref\s*=\s*([^\s>]+)/i)?.[1]
    if (!href || !rel.includes('icon') || rel.includes('mask')) continue
    try {
      found.push({ href: new URL(href.replace(/&amp;/g, '&'), base).toString(), rank: rel.includes('apple') ? 0 : 1 })
    } catch { /* 잘못된 주소는 건너뛴다 */ }
  }
  return found.sort((a, b) => a.rank - b.rank).map((item) => item.href)
}

const isImage = (type: string, bytes: Uint8Array) =>
  type.startsWith('image/') || (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0) // ICO

async function findIcon(pageUrl: string) {
  const candidates: string[] = []
  const page = await fetchLimited(pageUrl, MAX_HTML_BYTES).catch(() => null)
  if (page && page.type.includes('html')) candidates.push(...iconLinksOf(new TextDecoder().decode(page.bytes), page.url))
  candidates.push(new URL('/favicon.ico', page?.url ?? pageUrl).toString())
  for (const href of [...new Set(candidates)]) {
    if (!/^https?:/i.test(href)) continue
    const icon = await fetchLimited(href, MAX_ICON_BYTES).catch(() => null)
    if (icon && icon.bytes.byteLength > 0 && isImage(icon.type, icon.bytes)) {
      const type = icon.type.startsWith('image/') ? icon.type : 'image/x-icon'
      return { body: icon.bytes.buffer.slice(icon.bytes.byteOffset, icon.bytes.byteOffset + icon.bytes.byteLength) as ArrayBuffer, type }
    }
  }
  return null
}

/**
 * 바로가기 아이콘. 등록된 링크의 페이지를 서버가 읽어 아이콘(<link rel="icon">, 없으면 /favicon.ico)을 찾아 보내 준다.
 * 브라우저는 다른 사이트의 HTML 을 읽을 수 없어 서버가 대신한다. 등록된 링크 주소만 읽는다. 못 찾으면 404 → 화면은 첫 글자.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response
  const { id } = await params
  const [link] = await findRecords<ExternalLink>(EXTERNAL_LINKS_COLLECTION, (row) => row.id === id, 1)
  if (!link) return apiError('링크를 찾을 수 없습니다.', 404)

  let entry = cache.get(link.url)
  if (!entry || Date.now() - entry.at > CACHE_MS) {
    entry = { at: Date.now(), icon: await findIcon(link.url).catch(() => null) }
    cache.set(link.url, entry)
  }
  if (!entry.icon) return new NextResponse(null, { status: 404, headers: { 'cache-control': 'private, max-age=3600' } })
  return new NextResponse(entry.icon.body, {
    headers: {
      'content-type': entry.icon.type,
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
    },
  })
}
