/**
 * 도금사양 표기를 한 가지로 맞춘다.
 *   ni 1 ~ 3            → Ni: 1.0~3.0㎛
 *   NI 5↑ / Ni 5 min    → Ni: 5.0㎛~
 *   sn4-10 ni1-5        → Ni: 1.0~5.0㎛ / Sn: 4.0~10.0㎛  (니켈 · 주석 · 은 · 금 순서로 맞춘다)
 * 알아볼 수 없으면 null. (추측해서 바꾸지 않는다)
 */
const ELEMENTS: Record<string, string> = { nip: 'Nip', ni: 'Ni', sn: 'Sn', cu: 'Cu', au: 'Au', ag: 'Ag' }

const NUMBER = String.raw`(\d+(?:\.\d+)?|\.\d+)`
// 원소, 첫 값, (범위 | ± | 이상)
const LAYER = new RegExp(
  String.raw`(nip|ni|sn|cu|au|ag):?${NUMBER}(?:(?:~|-)(?:${NUMBER})?|±${NUMBER}|(↑|min|이상))?`,
  'y',
)

/** 도금사양은 니켈(무전해니켈 포함) → 주석 → 은 → 금 순서로 쓴다. 구리 등 그 밖의 금속은 맨 뒤. */
const ORDER: Record<string, number> = { ni: 0, nip: 0, sn: 1, ag: 2, au: 3, cu: 4 }

function format(value: string) {
  const decimals = (value.split('.')[1] ?? '').replace(/0+$/, '').length
  return Number(value).toFixed(Math.max(1, decimals))
}

export function normalizeSpecification(raw: string): string | null {
  const wide = raw.normalize('NFKC').toLowerCase()
  // 'ni 1 3' 처럼 띄어 쓴 두 숫자를 '13' 으로 붙여 읽지 않는다
  if (/[\d.]\s+[\d.]/.test(wide)) return null

  // 전각 숫자·㎛·μm·um 을 정리하고 공백과 단위를 뺀다
  const text = wide
    .replace(/(?:μ|µ|u)m/g, '')
    .replace(/[∼〜]/g, '~')
    .replace(/\s+/g, '')
  if (!text) return null

  const layers: { rank: number; text: string }[] = []
  let at = 0
  while (at < text.length) {
    LAYER.lastIndex = at
    const match = LAYER.exec(text)
    if (!match) return null
    const [whole, element, from, to, tolerance, atLeast] = match
    const open = atLeast || /[~-]$/.test(whole)
    const amount = to
      ? `${format(from)}~${format(to)}㎛`
      : tolerance
        ? `${format(from)}±${format(tolerance)}㎛`
        : `${format(from)}㎛${open ? '~' : ''}`
    layers.push({ rank: ORDER[element] ?? 9, text: `${ELEMENTS[element]}: ${amount}` })
    at += whole.length
    // 층 사이 구분 기호는 있어도 되고 없어도 된다
    while ('/,+'.includes(text[at] ?? ' ')) at += 1
  }
  // 같은 순위끼리는 적은 순서 그대로 (정렬은 안정적이다)
  return layers.sort((a, b) => a.rank - b.rank).map((layer) => layer.text).join(' / ')
}

export const SPECIFICATION_GROUPS = ['니켈 (Ni)', '니켈 + 주석 (Ni·Sn)', '무전해 니켈 (Nip)', '주석 (Sn)', '금 계열 (Au)', '기타 조합', '분류 불가']

/** 도금사양을 들어간 금속의 조합으로 나눈다. 적은 순서(Sn/Ni, Ni/Sn)는 따지지 않는다. */
export function specificationGroup(name: string) {
  const normalized = normalizeSpecification(name)
  if (!normalized) return '분류 불가'
  const elements = [...new Set([...normalized.matchAll(/(Nip|Ni|Sn|Cu|Au|Ag):/g)].map((match) => match[1]))].sort().join('+')
  if (elements.includes('Au')) return '금 계열 (Au)'
  const groups: Record<string, string> = { Ni: '니켈 (Ni)', 'Ni+Sn': '니켈 + 주석 (Ni·Sn)', Nip: '무전해 니켈 (Nip)', Sn: '주석 (Sn)' }
  return groups[elements] ?? '기타 조합'
}

const layerKey = (value: string) => value.split(' / ').sort().join(' / ')

/** 목록에 층의 순서만 다른(또는 똑같은) 사양이 있으면 그 값을 돌려준다. */
export function findSameSpecification(list: string[], value: string) {
  if (list.includes(value)) return value
  const key = layerKey(value)
  return list.find((item) => layerKey(item) === key) ?? null
}
