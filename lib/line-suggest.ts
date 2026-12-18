/** 같은 업체·같은 품명이 전에 작업된 라인을 찾는다. 한 라인에서 한 품목만 하는 일이 많아서, 라인을 처음 정한 뒤로는 자동으로 제안한다. */
export type LineHistory = { floor?: string | number; partner?: string; product?: string; workLine: number; at?: string }

const norm = (value: unknown) => String(value ?? '').replace(/\s+/g, '').toLowerCase()
export const lineKey = (floor: unknown, company: unknown, product: unknown) => `${floor}|${norm(company)}|${norm(product)}`

/** 층·업체·품명이 똑같은 것 중 가장 최근에 쓴 라인 번호. 없으면 0. */
export function suggestLines(history: LineHistory[]) {
  const latest = new Map<string, { line: number; at: string }>()
  for (const item of history) {
    if (!item.workLine || !item.partner || !item.product) continue
    const key = lineKey(item.floor ?? 1, item.partner, item.product)
    const at = item.at ?? ''
    const found = latest.get(key)
    if (!found || at >= found.at) latest.set(key, { line: item.workLine, at })
  }
  return (floor: unknown, company: unknown, product: unknown) => latest.get(lineKey(floor, company, product))?.line ?? 0
}
