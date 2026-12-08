import { describe, expect, it } from 'vitest'
import { buildLotEnd, defaultLotNo, normalizeIssueDate, yearFromIssueDate } from '@/lib/lot'
import { isIsoDate, localIsoDate, shiftIsoDate } from '@/lib/date-nav'

describe('발행일 정리 (normalizeIssueDate)', () => {
  it.each([
    ['2026-09-10', '2026-09-10'],
    ['2026.9.1', '2026-09-01'],
    ['2026/09/10', '2026-09-10'],
    ['20260910', '2026-09-10'],
    ['260910', '2026-09-10'],
    ['26.09.10', '2026-09-10'],
    ['  2026-09-10  ', '2026-09-10'],
    ['', ''],
  ])('%s → %s', (input, expected) => {
    expect(normalizeIssueDate(input)).toBe(expected)
  })

  it('없는 날짜는 거부한다', () => {
    expect(() => normalizeIssueDate('2026-02-30')).toThrow('존재하지 않는')
    expect(() => normalizeIssueDate('2026-13-01')).toThrow('존재하지 않는')
  })

  it('형식이 틀리면 거부한다', () => {
    expect(() => normalizeIssueDate('내일')).toThrow('형식')
  })

  it('윤년 2월 29일은 받는다', () => {
    expect(normalizeIssueDate('2028-02-29')).toBe('2028-02-29')
    expect(() => normalizeIssueDate('2027-02-29')).toThrow()
  })
})

describe('LOT 번호', () => {
  it('종료 LOT 는 시작 LOT 앞부분에 순번을 붙인다', () => {
    expect(buildLotEnd('20261127-01', '05')).toBe('20261127-05')
    expect(buildLotEnd('20261127-01', '20261127-07')).toBe('20261127-07')
    expect(buildLotEnd('', '05')).toBe('')
  })

  it('기본 LOT 는 한국 날짜 + -01', () => {
    // 한국 시간 2026-12-08 08:00 = UTC 2026-12-07 23:00
    expect(defaultLotNo(new Date('2026-12-07T23:00:00Z'))).toBe('20261208-01')
  })

  it('연도는 발행일에서, 안 되면 숫자 4자리', () => {
    expect(yearFromIssueDate('260910')).toBe('2026')
    expect(yearFromIssueDate('2025년 메모')).toBe('2025')
    expect(yearFromIssueDate('')).toBe('')
  })
})

describe('날짜 이동', () => {
  it('오늘 날짜는 한국 시간 기준', () => {
    expect(localIsoDate(new Date('2026-12-07T23:30:00Z'))).toBe('2026-12-08')
  })

  it('월·연 경계를 넘어 이동한다', () => {
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftIsoDate('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('없는 날짜는 ISO 날짜가 아니다', () => {
    expect(isIsoDate('2026-02-28')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2026-2-3')).toBe(false)
  })
})
