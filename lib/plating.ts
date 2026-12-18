/** 도금 정보의 금속별 칸. 도금사양 글자를 만들 때도 이 순서다 (예전의 '금도금 / 니켈도금' 순서를 유지). */
export const METALS = ['gold', 'silver', 'tin', 'nickel'] as const
export type Metals = Record<(typeof METALS)[number], string>

const PATTERNS: [keyof Metals, RegExp][] = [
  ['nickel', /^ni(?![a-z])|^nip|니켈/i],
  ['tin', /^sn(?![a-z])|주석/i],
  ['silver', /^ag(?![a-z])|^은/i],
  ['gold', /^au(?![a-z])|^금/i],
]

/**
 * 예전 '금도금 / 니켈도금' 두 칸의 값을 적힌 금속에 맞는 칸으로 옮긴다. (금도금 칸에 주석이 적혀 있던 것 등)
 * 금속을 알 수 없는 값('-' 등)은 있던 칸에 둔다.
 */
export function splitMetals(gold: string, nickel: string): Metals {
  const metals: Metals = { gold: '', silver: '', tin: '', nickel: '' }
  for (const [from, value] of [['gold', gold], ['nickel', nickel]] as const) {
    // 'Sn … / Ni …' 처럼 한 칸에 두 금속이 적혀 있으면 층마다 나눈다
    for (const text of value.split('/').map((part) => part.trim()).filter(Boolean)) {
      const to = PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? from
      metals[to] = metals[to] ? `${metals[to]} / ${text}` : text
    }
  }
  return metals
}

/** CSV 머리글에서 금속 칸을 읽는다. 주석 열이 없으면 예전 두 칸짜리 파일이다. */
export function readMetals(header: string[], values: string[]): Metals {
  const at = (...names: string[]) => header.findIndex((label) => names.includes(label))
  const cell = (index: number) => (index >= 0 ? values[index] ?? '' : '')
  const tin = at('주석도금', '주석')
  const gold = at('금도금', '금')
  const nickel = at('니켈도금', '니켈')
  // 머리글 이름이 없는 파일은 예전 순서(4번째 금, 5번째 니켈)
  if (tin < 0) return splitMetals(gold >= 0 ? cell(gold) : cell(3), nickel >= 0 ? cell(nickel) : cell(4))
  return { gold: cell(gold), silver: cell(at('은도금', '은')), tin: cell(tin), nickel: cell(nickel) }
}

const COMBO_NAMES: [keyof Metals, string][] = [['nickel', '니켈'], ['tin', '주석'], ['silver', '은'], ['gold', '금']]

/** 값이 적힌 금속의 조합 이름. 예) '니켈+금' */
export function metalCombo(metals: Metals) {
  return COMBO_NAMES.filter(([key]) => metals[key].trim() && metals[key].trim() !== '-').map(([, name]) => name).join('+') || '도금 없음'
}
