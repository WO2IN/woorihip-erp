import { describe, expect, it } from 'vitest'
import {
  defaultThicknessLot, layerStackText, layersFromSpec, normalizeThicknessSheets, thicknessDateText,
  thicknessJudge, thicknessStats,
} from '@/lib/plating-thickness'

describe('도금두께 통계 (예시 성적서 신흥SEC 0.4x26)', () => {
  it('초물: 측정기 출력과 같은 값', () => {
    const stats = thicknessStats(['2.012', '2.002', '2.009', '2.082', '2.015', '2.097'])!
    expect(stats.count).toBe(6)
    expect(stats.max).toBeCloseTo(2.097, 3)
    expect(stats.min).toBeCloseTo(2.002, 3)
    expect(stats.range).toBeCloseTo(0.095, 3)
    expect(stats.mean.toFixed(3)).toBe('2.036')
    expect(stats.sd.toFixed(3)).toBe('0.042')
    expect(stats.cv.toFixed(3)).toBe('2.053')
  })

  it('종물: 측정기 출력과 같은 값', () => {
    const stats = thicknessStats(['2.097', '2.075', '2.035', '2.061', '2.064', '2.056'])!
    expect(stats.mean.toFixed(3)).toBe('2.065')
    expect(stats.sd.toFixed(3)).toBe('0.021')
    expect(stats.cv.toFixed(3)).toBe('0.998')
  })

  it('빈 칸은 세지 않고, 값이 없으면 null', () => {
    expect(thicknessStats(['', ' ', '2'])?.count).toBe(1)
    expect(thicknessStats(['', ''])).toBeNull()
  })
})

describe('사양 읽기·판정', () => {
  // 도금 정보 설정에 실제로 적혀 있는 모양들 (금도금 / 니켈도금 칸을 ' / '로 이은 것)
  it.each([
    ['Ni 1.5μm ~', [['Ni', '1.5', '']]],
    ['Ni 1.5㎛ ~ 3.0㎛', [['Ni', '1.5', '3.0']]],
    ['Ni 1.0㎛ ~2.0㎛', [['Ni', '1.0', '2.0']]],
    ['Ni : 3.0㎛ ~ 6.0㎛', [['Ni', '3.0', '6.0']]],
    ['Sn : 4 ~ 10㎛ / Ni : 1 ~ 5㎛', [['Sn', '4', '10'], ['Ni', '1', '5']]],
    ['NI 1.0㎛~3.0㎛', [['Ni', '1.0', '3.0']]],
    ['Ni  1.8~3.2㎛', [['Ni', '1.8', '3.2']]],
    ['Ni 3.0㎛~ (반광)', [['Ni', '3.0', '']]],
    ['Ni 1.2~㎛', [['Ni', '1.2', '']]],
    ['Ni 1.5㎛ Min', [['Ni', '1.5', '']]],
    ['Ni 1.0㎛↓', [['Ni', '', '1.0']]],
    ['Ni 03~1.5㎛', [['Ni', '0.3', '1.5']]],
    ['Ni 0.1㎛', [['Ni', '0.1', '']]],
    ['Au 0.03㎛↑ / Ni 2.0㎛ ~', [['Au', '0.03', ''], ['Ni', '2.0', '']]],
    ['Au 0.04㎛ Min / Ni 1.5~2.5㎛', [['Au', '0.04', ''], ['Ni', '1.5', '2.5']]],
    ['Au 0.03 ~ ㎛ / Ni 1.0㎛~', [['Au', '0.03', ''], ['Ni', '1.0', '']]],
    ['Au 0.03~0.1㎛', [['Au', '0.03', '0.1']]],
    ['Sn 3.0~4.5(무광) / Ni 1.0~2.0㎛', [['Sn', '3.0', '4.5'], ['Ni', '1.0', '2.0']]],
    ['Sn2.085/Ni 2.732', [['Sn', '2.085', ''], ['Ni', '2.732', '']]],
    ['Ag 3.0㎛~ / Ni 1.0㎛~', [['Ag', '3.0', ''], ['Ni', '1.0', '']]],
    ['SUS 304 3/4', []],
    ['전체니켈도금', []],
    ['-', []],
    ['', []],
  ])('%s', (spec, expected) => {
    expect(layersFromSpec(spec)).toEqual(expected.map(([element, min, max]) => ({ element, min, max })))
  })

  it('관리범위 밖 값이 있으면 FAIL', () => {
    expect(thicknessJudge({ min: '1.5', max: '', values: ['2.0', '1.6'] })).toBe('PASS')
    expect(thicknessJudge({ min: '1.5', max: '', values: ['2.0', '1.4'] })).toBe('FAIL')
    expect(thicknessJudge({ min: '', max: '2', values: ['2.1'] })).toBe('FAIL')
    expect(thicknessJudge({ min: '1', max: '2', values: [] })).toBe('')
  })
})

describe('표시 글자', () => {
  it('LOT NO 기본값', () => {
    expect(defaultThicknessLot('20260914', '1~12')).toBe('260914-01')
    expect(defaultThicknessLot('20260914', '')).toBe('260914')
  })
  it('날짜', () => expect(thicknessDateText('2026-09-14')).toBe('26.09.14.'))
  it('층 순서', () => {
    expect(layerStackText({ base: 'Al', layers: [{ element: 'Ni', min: '', max: '', values: [] }] })).toBe('Ni//Al')
    expect(layerStackText({ base: 'Al', layers: [{ element: 'Sn', min: '', max: '', values: [] }, { element: 'Ni', min: '', max: '', values: [] }] })).toBe('Sn/Ni//Al')
  })
})

describe('정리·관리대장', () => {
  it('측정값은 20개, 층은 4개(Sn·Ni·Au·Ag)까지만 남긴다', () => {
    const [sheet] = normalizeThicknessSheets([{ id: 'a', layers: [
      { element: 'Sn', values: Array.from({ length: 25 }, () => '1') },
      { element: 'Ni', values: [] },
      { element: 'Au', values: [] },
      { element: 'Ag', values: [] },
      { element: 'Cu', values: [] },
    ] }])!
    expect(sheet.layers).toHaveLength(4)
    expect(sheet.layers[0].values).toHaveLength(20)
  })
})
