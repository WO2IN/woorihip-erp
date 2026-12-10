import { describe, expect, it } from 'vitest'
import { emptyFloorSetup, evaluate, limits, normalizeSetup, parseReadings } from '@/lib/gauge-internal-check'

describe('사내 검교정 관리범위 (limits)', () => {
  it('종이 양식과 같은 값: Ni 2.732 ±5% → 2.5954 ~ 2.8686', () => {
    expect(limits(2.732, 5)).toEqual({ min: 2.5954, max: 2.8686 })
  })
  it('Sn 2.085 ±5% → 1.98075 ~ 2.18925', () => {
    expect(limits(2.085, 5)).toEqual({ min: 1.9808, max: 2.1893 })
  })
})

describe('사내 검교정 판정 (evaluate)', () => {
  it('5번 모두 범위 안이면 PASS (종이 양식 8/12 Ni 2.732 줄)', () => {
    const result = evaluate({ standard: 2.732, tolerancePct: 5, readings: [2.733, 2.705, 2.702, 2.779, 2.775] })
    expect(result).toMatchObject({ judge: 'PASS', low: 2.702, high: 2.779, avg: 2.7388 })
  })
  it('하나라도 범위를 벗어나면 FAIL (종이 양식에 PASS 로 적혀 있던 Sn 2.085에 2.7대 값)', () => {
    expect(evaluate({ standard: 2.085, tolerancePct: 5, readings: [2.645, 2.733, 2.754, 2.78, 2.821] }).judge).toBe('FAIL')
  })
  it('경계값은 합격', () => {
    expect(evaluate({ standard: 2, tolerancePct: 5, readings: [1.9, 2.1, 2, 2, 2] }).judge).toBe('PASS')
  })
})

describe('측정값 입력 검증 (parseReadings)', () => {
  it('숫자 5개만 받는다', () => {
    expect(parseReadings(['2.7', '2.71', 2.72, '2.73', '2.74'])).toEqual([2.7, 2.71, 2.72, 2.73, 2.74])
    expect(parseReadings(['2.7', '', '2.72', '2.73', '2.74'])).toBeNull()
    expect(parseReadings(['2.7', '2.71'])).toBeNull()
    expect(parseReadings(['2.7', 'abc', '2.72', '2.73', '2.74'])).toBeNull()
  })
})

describe('층별 설정 (normalizeSetup)', () => {
  it('비어 있어도 세 층 모두 기본값으로 채운다', () => {
    const setup = normalizeSetup(null)
    expect(Object.keys(setup)).toEqual(['1', '2', '3'])
    expect(setup['2']).toEqual(emptyFloorSetup('2'))
  })
  it('잘못된 시편은 버리고 허용범위는 0~50% 안으로 둔다', () => {
    const setup = normalizeSetup({ '1': { gaugeNo: 'WR-QM-40', tolerancePct: 80, specimens: [{ element: 'Ni', value: 2.732 }, { element: '', value: 1 }, { element: 'Sn', value: 'x' }] } })
    expect(setup['1'].gaugeNo).toBe('WR-QM-40')
    expect(setup['1'].tolerancePct).toBe(5)
    expect(setup['1'].specimens).toEqual([{ element: 'Ni', value: 2.732 }])
  })
})
