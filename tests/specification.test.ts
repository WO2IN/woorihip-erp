import { describe, expect, it } from 'vitest'
import { normalizeSpecification } from '@/lib/specification'

describe('도금사양 표기', () => {
  it('한 가지 표기로 맞춘다', () => {
    expect(normalizeSpecification('ni 1 ~ 3')).toBe('Ni: 1.0~3.0㎛')
    expect(normalizeSpecification('NI 5↑')).toBe('Ni: 5.0㎛~')
  })
  it('니켈 → 주석 → 은 → 금 순서로 쓴다 (적은 순서와 상관없이)', () => {
    expect(normalizeSpecification('sn4-10 ni1-5')).toBe('Ni: 1.0~5.0㎛ / Sn: 4.0~10.0㎛')
    expect(normalizeSpecification('Au: 0.1㎛~ / Ni: 2.5~4.5㎛')).toBe('Ni: 2.5~4.5㎛ / Au: 0.1㎛~')
    expect(normalizeSpecification('Au 0.03~ / Ag 1~2 / Sn 3~5 / Ni 1~3')).toBe('Ni: 1.0~3.0㎛ / Sn: 3.0~5.0㎛ / Ag: 1.0~2.0㎛ / Au: 0.03㎛~')
    expect(normalizeSpecification('Au: 0.1㎛~ / Nip: 2.5~4.5㎛')).toBe('Nip: 2.5~4.5㎛ / Au: 0.1㎛~')
  })
  it('구리는 맨 뒤에 둔다', () => {
    expect(normalizeSpecification('Cu: 2.0~3.0㎛ / Ni: 3.0~8.0㎛')).toBe('Ni: 3.0~8.0㎛ / Cu: 2.0~3.0㎛')
  })
  it('알아볼 수 없으면 null', () => {
    expect(normalizeSpecification('ni 1 3')).toBeNull()
  })
})
