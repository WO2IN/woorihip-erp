import { describe, expect, it } from 'vitest'
import { analyzeRR, exampleRRData, gaugeNotices } from '@/lib/inspector-rr'
import { VISUAL_QUESTIONS, analyzeVisual, emptyVisualRows, exampleVisualRows, shuffledOrder } from '@/lib/inspector-visual'

describe('R&R 게이지 계산 (원본 서식의 예시 데이터와 같은 값)', () => {
  const config = { k: 5, r: 3, n: 10 }
  const spec = { lsl: 8, usl: 12, resolution: 0.01 }

  it('예시 데이터: %GRR 12.4%, ndc 11, 조건부 적합', () => {
    const result = analyzeRR(exampleRRData(config), config, spec).result!
    expect(result.pGRR).toBeCloseTo(12.441, 2)
    expect(result.ndc).toBe(11)
    expect(result.EV).toBeCloseTo(0.08413, 4)
    expect(result.AV).toBeCloseTo(0.05666, 4)
    expect(result.PV).toBeCloseTo(0.80894, 4)
    expect(result.verdict.text).toBe('조건부 적합')
  })

  it('다 입력하기 전에는 결과를 내지 않는다', () => {
    const data = exampleRRData(config)
    delete data['0-0-0']
    const analysis = analyzeRR(data, config, spec)
    expect(analysis.complete).toBe(false)
    expect(analysis.result).toBeNull()
    expect(analysis.filled).toBe(149)
  })

  it('평가자 1명이면 재현성(AV)은 0, 반복성(EV)만으로 계산한다', () => {
    const one = { k: 1, r: 3, n: 10 }
    const result = analyzeRR(exampleRRData(one), one, spec).result!
    expect(result.AV).toBe(0)
    expect(result.GRR).toBeCloseTo(result.EV, 10)
    expect(result.pGRR).toBeGreaterThan(0)
    expect(Number.isNaN(result.ndc)).toBe(false)
  })

  it('계측기 경고: 전해식·니켈 자기유도식', () => {
    const base = { principle: 'XRF' as const, plating: '주석(Sn)', substrate: '알루미늄(AL)' }
    expect(gaugeNotices({ ...base, principle: 'CO' }).some((item) => item.tone === 'n')).toBe(true)
    expect(gaugeNotices({ ...base, principle: 'MI', plating: '니켈(Ni)' }).some((item) => item.text.includes('자기유도식'))).toBe(true)
    expect(gaugeNotices({ ...base, principle: 'MI' }).some((item) => item.text.includes('비철'))).toBe(true)
    expect(gaugeNotices({ ...base, principle: 'MI', substrate: 'SUS' }).some((item) => item.text.includes('SUS'))).toBe(true)
  })
})

describe('외관검사 판정 계산 (원본 서식의 예시 답안과 같은 값)', () => {
  it('예시 답안: 92.5점 OK, 유효성 95%, 미검출 3.3%, 과검출 10%, Kappa 0.87', () => {
    const analysis = analyzeVisual(VISUAL_QUESTIONS, exampleVisualRows(VISUAL_QUESTIONS))
    const result = analysis.result!
    expect(result.score).toBeCloseTo(92.5, 5)
    expect(result.full).toBe(37)
    expect(result.eff).toBeCloseTo(95, 5)
    expect(result.missRate).toBeCloseTo(3.333, 2)
    expect(result.falseRate).toBeCloseTo(10, 5)
    expect(result.kappa).toBeCloseTo(0.8667, 3)
    expect(result.pass).toBe(true)
  })

  it('비어 있으면 채점하지 않고, 순서 섞기는 같은 문항을 한 번씩', () => {
    expect(analyzeVisual(VISUAL_QUESTIONS, emptyVisualRows()).complete).toBe(false)
    expect([...shuffledOrder(20)].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i))
  })
})
