import { describe, expect, it } from 'vitest'
import { normalizeHref, samePage } from '@/components/layout/tab-bar'

describe('탭 주소 비교 (normalizeHref)', () => {
  it('끝의 / 와 tabmode 는 같은 화면으로 본다', () => {
    expect(normalizeHref('/checksheets/')).toBe('/checksheets')
    expect(normalizeHref('/checksheets?tabmode=1')).toBe('/checksheets')
    expect(normalizeHref('/checksheets/?tabmode=1')).toBe('/checksheets')
  })
  it('다른 쿼리는 다른 화면으로 둔다', () => {
    expect(normalizeHref('/shipment?tab=flow&tabmode=1')).toBe('/shipment?tab=flow')
    expect(normalizeHref('/shipment?tab=flow')).not.toBe(normalizeHref('/shipment'))
  })
  it('루트는 그대로', () => {
    expect(normalizeHref('/')).toBe('/')
  })
})

describe('같은 화면은 한 탭', () => {
  it('뒤 조건(?tab=)만 있고 없고의 차이는 같은 화면으로 본다', () => {
    expect(samePage('/shipment', '/shipment?tab=flow')).toBe(true)
    expect(samePage('/shipment?tab=stock', '/shipment')).toBe(true)
  })
  it('조건이 서로 다르거나 경로가 다르면 다른 탭이다', () => {
    expect(samePage('/shipment?tab=in', '/shipment?tab=out')).toBe(false)
    expect(samePage('/shipment', '/shipment/lot-card')).toBe(false)
  })
})
