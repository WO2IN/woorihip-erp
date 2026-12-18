/**
 * 재질 이름을 원자재 종류로 나눈다. 위에서부터 먼저 맞는 종류가 된다.
 * (동합금을 먼저 본다: 'C1100R' 의 C, 'BeCu' 의 Cu 처럼 다른 규칙과 겹치지 않게)
 */
const RULES: [string, RegExp][] = [
  ['구리·동합금', /구리|동|양백|^C\d{4}|Cu|bronze|brass/i],
  ['스테인리스 (SUS)', /SUS|STS|^S?3\d{2}|^S?4\d{2}/i],
  ['알루미늄 (AL)', /^AL|^A\d{4}|알루미늄/i],
  ['주석 (Sn)', /^Sn(?![a-z])|주석/i],
  ['티타늄', /^Ti(?![a-z])|티타늄|titanium/i],
  ['철·강', /^Fe|^SK|^SPC|^SPH|^SECC|^S\d{2}C|철|강/i],
]

export const MATERIAL_GROUPS = [...RULES.map(([name]) => name), '기타']

export function materialGroup(name: string) {
  return RULES.find(([, pattern]) => pattern.test(name.trim()))?.[0] ?? '기타'
}
