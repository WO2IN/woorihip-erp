import { describe, expect, it } from 'vitest'
import { actionLabel, judgeValue, midOf, rangeText, refillLiters, refillTarget, refillText, spcStats, splitTank, tankGroups, toNumberOrNull, valueText, type LiquidItem } from '@/lib/liquid-analysis'

const item = (patch: Partial<LiquidItem> = {}) => ({ id: 'x', floor: 1, lineNo: 1, process: 'Ni', name: 'Ni 금속', unit: 'g/L', min: 60, max: 80, target: null, volume: 1000, ...patch }) as LiquidItem

describe('판정 (judgeValue)', () => {
  it('관리범위 안이면 적합, 밖이면 미달·초과', () => {
    expect(judgeValue(70, item())).toBe('pass')
    expect(judgeValue(60, item())).toBe('pass')
    expect(judgeValue(59.9, item())).toBe('low')
    expect(judgeValue(80.1, item())).toBe('high')
  })

  it('값이나 범위가 없으면 판정하지 않는다', () => {
    expect(judgeValue(null, item())).toBe('none')
    expect(judgeValue(70, item({ min: null, max: null }))).toBe('none')
  })

  it('한쪽 범위만 있어도 판정한다', () => {
    expect(judgeValue(5, item({ min: null, max: 10 }))).toBe('pass')
    expect(judgeValue(11, item({ min: null, max: 10 }))).toBe('high')
  })

  it('pH 는 보충·희석 대신 안정화를 요청한다', () => {
    expect(actionLabel('low', 'pH')).toBe('pH 안정화 요청')
    expect(actionLabel('low', 'Ni 금속')).toBe('부적합 · 규격 미달')
    expect(actionLabel('pass', 'pH')).toBe('적합')
  })
})

describe('보충량', () => {
  it('보충기준이 없으면 관리범위 중간값을 쓴다', () => {
    expect(refillTarget(item())).toBe(70)
    expect(refillTarget(item({ target: 75 }))).toBe(75)
    expect(midOf(null, 10)).toBe(10)
    expect(midOf(null, null)).toBeNull()
  })

  it('(보충기준 − 분석값) × 액용량 ÷ 1000, 하한보다 낮을 때만', () => {
    expect(refillLiters(55, item())).toBeCloseTo(15)
    expect(refillLiters(55, item({ target: 75 }))).toBeCloseTo(20)
    expect(refillText(55, item())).toBe('15.00 L')
    expect(refillLiters(60, item())).toBeNull()
    expect(refillLiters(55, item({ volume: 0 }))).toBeNull()
    expect(refillLiters(null, item())).toBeNull()
  })
})

describe('값 표시', () => {
  it('빈 값·숫자가 아닌 값은 null', () => {
    expect(toNumberOrNull('')).toBeNull()
    expect(toNumberOrNull('abc')).toBeNull()
    expect(toNumberOrNull(' 3.5 ')).toBe(3.5)
    expect(toNumberOrNull(0)).toBe(0)
  })

  it('pH 는 소수 둘째 자리까지', () => {
    expect(valueText(4.5, 'pH')).toBe('4.50')
    expect(valueText(4.5, 'Ni 금속')).toBe('4.5')
    expect(valueText('', 'pH')).toBe('')
  })

  it('관리범위 문구', () => {
    expect(rangeText(60, 80)).toBe('60~80')
    expect(rangeText(60, null)).toBe('60 이상')
    expect(rangeText(null, 80)).toBe('80 이하')
    expect(rangeText(null, null)).toBe('')
  })
})

describe('SPC (I-MR)', () => {
  it('값이 2개 미만이면 계산하지 않는다', () => {
    expect(spcStats([70], 60, 80)).toBeNull()
  })

  it('평균·σ·관리한계·Cp·Cpk', () => {
    const stats = spcStats([70, 72, 71, 73], 60, 80)!
    // 이동범위 2,1,2 → 평균 5/3, σ = (5/3)/1.128
    const sigma = 5 / 3 / 1.128
    expect(stats.mean).toBeCloseTo(71.5)
    expect(stats.sigma).toBeCloseTo(sigma)
    expect(stats.ucl).toBeCloseTo(71.5 + 3 * sigma)
    expect(stats.cp).toBeCloseTo(20 / (6 * sigma))
    expect(stats.cpk).toBeCloseTo(8.5 / (3 * sigma))
  })

  it('규격이 한쪽뿐이면 Cp 는 없고 Cpk 는 그쪽으로', () => {
    const stats = spcStats([70, 72], 60, null)!
    expect(stats.cp).toBeNull()
    expect(stats.cpk).toBeCloseTo(11 / (3 * (2 / 1.128)))
  })

  it('값이 모두 같으면 σ 0 이라 Cp·Cpk 없음', () => {
    const stats = spcStats([70, 70, 70], 60, 80)!
    expect(stats.cp).toBeNull()
    expect(stats.cpk).toBeNull()
  })
})

describe('도금조 묶음', () => {
  it('약품명 끝 괄호를 도금조로 읽는다', () => {
    expect(splitTank('Ni 금속 (1#)')).toEqual({ name: 'Ni 금속', tank: '#1' })
    expect(splitTank('Sn 금속(무광)')).toEqual({ name: 'Sn 금속', tank: '무광' })
    expect(splitTank('pH')).toEqual({ name: 'pH', tank: '' })
  })

  it('같은 공정·도금조끼리 묶고 액용량은 모두 같을 때만 적는다', () => {
    const groups = tankGroups([
      item({ id: 'a', name: 'Ni 금속 (1#)' }),
      item({ id: 'b', name: 'pH (1#)', volume: 1000 }),
      item({ id: 'c', name: 'Ni 금속 (2#)', volume: 800 }),
      item({ id: 'd', process: '', name: '탈지', volume: 500 }),
      item({ id: 'e', process: '', name: '산세', volume: 600 }),
    ])
    expect(groups.map((g) => [g.title, g.volume, g.rows.length])).toEqual([
      ['Ni 도금 #1', '1000 L', 2],
      ['Ni 도금 #2', '800 L', 1],
      ['전·후처리', '', 2],
    ])
  })
})
