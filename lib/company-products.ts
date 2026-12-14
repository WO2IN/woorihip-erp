/** 업체명·품명 고르기에 쓰는 목록 (입고 등록, 도면 이력관리) */

export async function loadOptions(name: 'companies' | 'products' | 'materials' | 'specifications') {
  try {
    const response = await fetch(`/api/config?name=${name}`, { cache: 'no-store' })
    const body = await response.json().catch(() => null)
    return Array.isArray(body?.data) ? (body.data as unknown[]).filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** 업체별 품명 목록. 도금정보·등록 문서·입고 기록에서 업체와 품명 쌍을 모은 것이다. */
export async function loadProductsByCompany(): Promise<Record<string, string[]>> {
  try {
    const response = await fetch('/api/quality/kpi?catalog=1', { cache: 'no-store' })
    const body = await response.json().catch(() => null)
    const map = body?.catalog?.productsByCompany
    return map && typeof map === 'object' && !Array.isArray(map) ? (map as Record<string, string[]>) : {}
  } catch {
    return {}
  }
}

export const normName = (value: string) => value.trim().replace(/\s+/g, ' ')

export function productsOf(map: Record<string, string[]>, company: string): string[] {
  const name = normName(company)
  if (!name) return []
  const found = Object.keys(map).find((item) => normName(item) === name)
  return found ? map[found] : []
}
