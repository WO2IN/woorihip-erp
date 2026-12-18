import { describe, expect, it } from 'vitest'
import { suggestLines } from '@/lib/line-suggest'

describe('suggestLines', () => {
  const find = suggestLines([
    { floor: '1', partner: '한빛', product: '0.1*171', workLine: 2, at: '2026-12-01' },
    { floor: '1', partner: '한빛', product: '0.1*171', workLine: 3, at: '2026-12-10' },
    { floor: '2', partner: '한빛', product: '0.1*171', workLine: 5, at: '2026-12-11' },
    { floor: '1', partner: '한빛', product: '다른품목', workLine: 4, at: '2026-12-12' },
  ])

  it('같은 층·업체·품명에서 가장 최근에 쓴 라인', () => {
    expect(find(1, '한빛', '0.1*171')).toBe(3)
    expect(find('2', '한빛', '0.1*171')).toBe(5)
  })
  it('공백·대소문자 차이는 같은 것으로 본다', () => {
    expect(find(1, ' 한 빛 ', '0.1*171 ')).toBe(3)
  })
  it('업체나 품명이 다르면 제안하지 않는다', () => {
    expect(find(1, '한빛', '0.2*171')).toBe(0)
    expect(find(1, '다른업체', '0.1*171')).toBe(0)
    expect(find(3, '한빛', '0.1*171')).toBe(0)
  })
})
