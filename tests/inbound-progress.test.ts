import { describe, expect, it } from 'vitest'
import { inboundProgress, inboundStatus } from '@/lib/trace'

describe('작업 진행 현황 (입고 건수 기준)', () => {
  it('7롤짜리 입고는 1건으로 센다', () => {
    const rows = Array.from({ length: 7 }, (_, index) => ({ id: `b${index}`, inventoryId: 'in-1', status: 'received' as const }))
    const progress = inboundProgress(rows)
    expect(progress.total).toBe(1)
    expect(progress.stages.find((stage) => stage.key === 'received')?.count).toBe(1)
  })
  it('롤 상태가 섞이면 한 단계로 모은다', () => {
    expect(inboundStatus(['received', 'working', 'done'])).toBe('working')
    expect(inboundStatus(['received', 'done'])).toBe('paused')
    expect(inboundStatus(['shipped', 'done'])).toBe('done')
    expect(inboundStatus(['shipped', 'shipReady'])).toBe('shipReady')
  })
})
