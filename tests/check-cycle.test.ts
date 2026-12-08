import { describe, expect, it } from 'vitest'
import { isDayOffDate, parseCheckCycle, scheduledDaysForCycle } from '@/lib/date-utils'

// 2026년 12월: 1일 화요일, 주말 5·6, 12·13, 19·20, 26·27
const weekend = (day: number) => isDayOffDate(2026, 12, day)

describe('점검 주기', () => {
  it('주기 문구를 읽는다', () => {
    expect(parseCheckCycle('2회/주')).toEqual({ times: 2, unit: '주' })
    expect(parseCheckCycle('1 회 / 월')).toEqual({ times: 1, unit: '월' })
    expect(parseCheckCycle('매주')).toEqual({ times: 1, unit: '주' })
    expect(parseCheckCycle('')).toEqual({ times: 1, unit: '일' })
  })

  it('휴일·특근 반영', () => {
    expect(isDayOffDate(2026, 12, 5)).toBe(true)
    expect(isDayOffDate(2026, 12, 5, [], [5])).toBe(false)
    expect(isDayOffDate(2026, 12, 25, [25])).toBe(true)
  })

  it('매일: 쉬는 날을 뺀 모든 날', () => {
    expect(scheduledDaysForCycle(2026, 12, 1, 7, '1회/일', weekend)).toEqual([1, 2, 3, 4, 7])
  })

  it('주 1회: 주마다 첫 근무일', () => {
    expect(scheduledDaysForCycle(2026, 12, 1, 31, '1회/주', weekend)).toEqual([1, 7, 14, 21, 28])
  })

  it('주 2회: 주 안에서 고르게', () => {
    expect(scheduledDaysForCycle(2026, 12, 7, 13, '2회/주', weekend)).toEqual([7, 11])
  })

  it('월 1회: 그 달 첫 근무일, 범위 밖이면 없음', () => {
    expect(scheduledDaysForCycle(2026, 12, 1, 31, '1회/월', weekend)).toEqual([1])
    expect(scheduledDaysForCycle(2026, 12, 2, 31, '1회/월', weekend)).toEqual([])
  })
})
