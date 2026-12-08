import { describe, expect, it } from 'vitest'
import { formatKpiRateFromParts, formatKpiRateGap, meetsLowerTarget, monthKey, percent } from '@/lib/incoming-kpi'
import { formatDefectRate } from '@/lib/format'

describe('KPI 비율', () => {
  it('불량률(%)은 소수 셋째 자리에서 반올림', () => {
    expect(percent(1, 3)).toBe(33.333)
    expect(percent(0, 0)).toBe(0)
    expect(formatKpiRateFromParts(1, 3)).toBe('33.333%')
    expect(formatKpiRateGap(0.5)).toBe('+0.500%p')
    expect(formatDefectRate(1, 0)).toBeNull()
    expect(formatDefectRate(1, 8)).toBe('12.5%')
  })

  it('목표 이하 판정은 반올림 전 비율로 한다', () => {
    expect(meetsLowerTarget(1, 1000, 0.1)).toBe(true)
    expect(meetsLowerTarget(2, 1000, 0.1)).toBe(false)
    // 목표 0% 이면 불량 하나도 미달
    expect(meetsLowerTarget(1, 1_000_000, 0)).toBe(false)
    expect(meetsLowerTarget(0, 0, 0)).toBe(true)
  })

  it('월 키', () => {
    expect(monthKey(2026, 3)).toBe('2026-03')
  })
})
