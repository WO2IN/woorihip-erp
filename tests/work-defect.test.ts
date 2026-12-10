import { describe, expect, it } from 'vitest'
import { cleanWorkDefectType } from '@/lib/work-defect'

describe('현장 불량 종류 (cleanWorkDefectType)', () => {
  it('목록에 있는 종류만 받는다', () => {
    expect(cleanWorkDefectType(' 스크래치 ')).toBe('스크래치')
    expect(cleanWorkDefectType('아무거나')).toBe('')
    expect(cleanWorkDefectType(undefined)).toBe('')
  })

  it('도금두께 불량 · 원자재 불량을 받고, 예전 이름 도금두께 미달은 새로 받지 않는다', () => {
    expect(cleanWorkDefectType('도금두께 불량')).toBe('도금두께 불량')
    expect(cleanWorkDefectType('원자재 불량')).toBe('원자재 불량')
    expect(cleanWorkDefectType('도금두께 미달')).toBe('')
  })
})
