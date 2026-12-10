import { describe, expect, it } from 'vitest'
import { dashedDate, formatLotRange, lotTail, parseLotRange } from '@/lib/lot-range'

describe('로트 범위', () => {
  it('범위와 여러 조각을 번호 목록으로 읽는다', () => {
    expect(parseLotRange('01~03')).toEqual([1, 2, 3])
    expect(parseLotRange('01, 04~05')).toEqual([1, 4, 5])
    expect(parseLotRange('4')).toEqual([4])
    expect(parseLotRange('')).toEqual([])
  })

  it('이어지는 번호는 묶어서 적는다', () => {
    expect(formatLotRange([4, 5])).toBe('04~05')
    expect(formatLotRange([1, 4, 5])).toBe('01, 04~05')
    expect(formatLotRange([5, 1, 1])).toBe('01, 05')
    expect(formatLotRange([])).toBe('')
  })

  it('첫 성적서가 01~03이면 복사본은 04~05, 02~03이면 01, 04~05', () => {
    const all = [1, 2, 3, 4, 5]
    const left = (used: string) => all.filter((n) => !parseLotRange(used).includes(n))
    expect(formatLotRange(left('01~03'))).toBe('04~05')
    expect(formatLotRange(left('02~03'))).toBe('01, 04~05')
  })

  it('LOT 끝자리와 날짜 표시', () => {
    expect(lotTail('20261209-04')).toBe(4)
    expect(lotTail('20261209')).toBeNull()
    expect(dashedDate('20261209')).toBe('2026-12-09')
    expect(dashedDate('A-12')).toBe('A-12')
  })
})
