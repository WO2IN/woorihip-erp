import { describe, expect, it } from 'vitest'
import { inboundLotCount, inboundLotNos, inboundRollCards } from '@/lib/inbound'
import { buildRows, type Inbound } from '@/components/shipment/inbound-register/model'

const inbound: Inbound = {
  id: 'inv1', company: '풍산', product: '0.1*132', floor: 1, quantity: 150, quantityUnit: 'Kg',
  issueDate: '2026-12-09', createdAt: '2026-12-09T00:00:00Z', rollLots: ['A-01', 'A-02'], rollQuantities: [100, 50],
}

describe('로트별 바코드', () => {
  it('로트 수와 로트번호를 정한다', () => {
    expect(inboundLotCount(0, 10, 'Kg')).toBe(1)
    expect(inboundLotCount(5, 10, 'Kg')).toBe(5)
    expect(inboundLotNos('20261209-01', 3)).toEqual(['20261209-01', '20261209-02', '20261209-03'])
  })

  it('지정한 로트번호로 카드를 만든다', () => {
    const cards = inboundRollCards({ barcode: 'WR1', company: 'A', product: 'P', floor: 1, quantity: 150, quantityUnit: 'Kg', issueDate: '2026-12-09', lotStart: '', rollQuantities: [100, 50] }, 2, new Date(), ['A-01', 'A-02'])
    expect(cards.map((card) => card.lotNo)).toEqual(['A-01', 'A-02'])
  })
})

describe('입고 줄 서류 모으기 (buildRows)', () => {
  it('로트마다 만든 바코드의 수입검사·이력카드를 입고 한 줄에 모은다', () => {
    const cards = [0, 1].map((index) => ({ id: `c${index}`, inventoryId: 'inv1', rollIndex: index, barcode: `WR${index}` }))
    const sheets = [{ id: 's0', barcode: 'WR0' }, { id: 'sx', barcode: 'OTHER' }]
    const [parent] = buildRows([inbound], sheets, cards, [])
    expect(parent.cards).toHaveLength(2)
    expect(parent.sheets.map((doc) => doc.id)).toEqual(['s0'])
  })
})

describe('수입검사 상태 (sheetStateOf)', () => {
  it('성적서가 여러 장 남아 있어도 완료한 것이 있으면 완료로 본다', async () => {
    const { sheetStateOf } = await import('@/components/shipment/inbound-register/model')
    expect(sheetStateOf([{ id: 'a', done: false }, { id: 'b', done: true }])).toBe('done')
    expect(sheetStateOf([{ id: 'a', done: false }, { id: 'b', done: false }])).toBe('wip')
    expect(sheetStateOf([{ id: 'a', done: true, defect: true }])).toBe('defect')
  })
})
