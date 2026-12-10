import { describe, expect, it } from 'vitest'
import { inboundRollCards, inboundRollTotal, isPendingInboundCard, MAX_INBOUND_ROLLS, parseRollQuantities, sheetQuantityFields, splitRollQuantities, sumRollQuantities } from '@/lib/inbound'

const inbound = {
  barcode: 'WH261209001',
  company: '한빛',
  product: '0.2T x 30W',
  floor: 1,
  quantity: 120,
  quantityUnit: 'Kg',
  issueDate: '2026-12-09',
  lotStart: '',
}

describe('입고 롤 수 (inboundRollTotal)', () => {
  it('따로 적은 롤 수가 먼저다', () => expect(inboundRollTotal(3, 120, 'Kg')).toBe(3))
  it('롤 수가 없고 단위가 R 이면 수량을 롤 수로 본다', () => expect(inboundRollTotal(0, 4, 'R')).toBe(4))
  it('롤 수도 없고 단위도 R 이 아니면 0', () => expect(inboundRollTotal(0, 120, 'Kg')).toBe(0))
  it('상한을 넘지 않는다', () => expect(inboundRollTotal(500, 0, 'Kg')).toBe(MAX_INBOUND_ROLLS))
})

describe('입고 때 미리 만드는 이력카드 (inboundRollCards)', () => {
  it('롤마다 카드 한 장, LOT 번호를 이어 붙인다', () => {
    const cards = inboundRollCards({ ...inbound, lotStart: '20261209-01' }, 3)
    expect(cards.map((card) => card.lotNo)).toEqual(['20261209-01', '20261209-02', '20261209-03'])
    expect(cards.map((card) => card.sortOrder)).toEqual([1, 2, 3])
    expect(new Set(cards.map((card) => card.id)).size).toBe(3)
    for (const card of cards) {
      expect(card).toMatchObject({ barcode: 'WH261209001', partner: '한빛', spec: '0.2T x 30W', floor: '1', rollCount: '3', quantity: '120 Kg', sourceIncomingId: '' })
    }
  })

  it('LOT 가 없으면 입고일 기준 날짜-01 부터', () => {
    const cards = inboundRollCards(inbound, 2, new Date('2026-12-09T01:00:00Z'))
    expect(cards.map((card) => card.lotNo)).toEqual(['20261209-01', '20261209-02'])
  })

  it('롤 수가 0 이면 만들지 않는다', () => expect(inboundRollCards(inbound, 0)).toEqual([]))
})

describe('수입검사 성적서 LOT 중량 / R 칸 (sheetQuantityFields)', () => {
  it('Kg 입고에 롤 수를 적었으면 R 칸에 넣는다', () => {
    expect(sheetQuantityFields({ quantity: 120, quantityUnit: 'Kg', rollCount: 3 })).toEqual({ lotWeight: '120', lotWeightUnit: 'Kg', lotRoll: '3' })
  })
  it('롤 수가 없으면 R 칸은 비운다', () => {
    expect(sheetQuantityFields({ quantity: 120, quantityUnit: 'Kg', rollCount: 0 })).toEqual({ lotWeight: '120', lotWeightUnit: 'Kg', lotRoll: '' })
  })
  it('단위가 R 이면 수량이 R 칸으로 간다', () => {
    expect(sheetQuantityFields({ quantity: 4, quantityUnit: 'R', rollCount: 0 })).toEqual({ lotWeight: '', lotWeightUnit: 'Kg', lotRoll: '4' })
  })
})

describe('입고 때 만든 이력카드의 서류 상태 (isPendingInboundCard)', () => {
  const [card] = inboundRollCards(inbound, 1)
  it('수입검사에 이어지기 전에는 대기', () => expect(isPendingInboundCard(card)).toBe(true))
  it('수입검사에 이어지면 대기가 아니다', () => expect(isPendingInboundCard({ ...card, sourceIncomingId: 'sheet-1' })).toBe(false))
  it('완료·불량으로 바꾸면 대기가 아니다', () => {
    expect(isPendingInboundCard({ ...card, done: true })).toBe(false)
    expect(isPendingInboundCard({ ...card, defect: true })).toBe(false)
  })
  it('이력카드 화면에서 직접 만든 카드는 해당 없음', () => expect(isPendingInboundCard({ sourceIncomingId: '', done: false })).toBe(false))
})

describe('롤별 수량', () => {
  it('롤 수만큼 숫자로 바꾸고 안 적은 칸은 0, 하나도 없으면 빈 목록', () => {
    expect(parseRollQuantities(['100', '', 'x', 50], 4)).toEqual([100, 0, 0, 50])
    expect(parseRollQuantities(['', ''], 2)).toEqual([])
    expect(parseRollQuantities(['5'], 1)).toEqual([])
  })

  it('합계는 소수 오차 없이 계산한다', () => {
    expect(sumRollQuantities(['0.1', '0.2', ''])).toBe(0.3)
  })

  it('전체 무게는 모든 카드에 총 수량, 해당 롤 무게는 롤별로 들어간다', () => {
    const cards = inboundRollCards(
      { barcode: 'B1', company: 'A', product: 'P', floor: 1, quantity: 150, quantityUnit: 'Kg', issueDate: '2026-12-09', lotStart: 'L1', rollQuantities: [100, 50] },
      2,
    )
    expect(cards.map((card) => card.quantity)).toEqual(['150 Kg', '150 Kg'])
    expect(cards.map((card) => card.rollWeight)).toEqual(['100 Kg', '50 Kg'])
  })
})

describe('이력카드 해당 롤 무게', () => {
  const base = { barcode: 'B1', company: 'A', product: 'P', floor: 1, issueDate: '2026-12-09', lotStart: 'L1' }
  it('Kg 로 입고하면 롤별 무게가 들어가고, 롤 하나면 전체 무게가 들어간다', () => {
    expect(inboundRollCards({ ...base, quantity: 150, quantityUnit: 'Kg', rollQuantities: [100, 50] }, 2).map((c) => c.rollWeight)).toEqual(['100 Kg', '50 Kg'])
    expect(inboundRollCards({ ...base, quantity: 80, quantityUnit: 'Kg' }, 1)[0].rollWeight).toBe('80 Kg')
  })
  it('나눌 수 없거나 EA 면 비워 둔다', () => {
    expect(inboundRollCards({ ...base, quantity: 150, quantityUnit: 'Kg' }, 2).map((c) => c.rollWeight)).toEqual(['', ''])
    expect(inboundRollCards({ ...base, quantity: 150, quantityUnit: 'EA', rollQuantities: [100, 50] }, 2).map((c) => c.rollWeight)).toEqual(['', ''])
  })
})

describe('무게 글자 나누기 (splitWeight)', () => {
  it('숫자와 단위를 나눈다', async () => {
    const { splitWeight } = await import('@/components/shipment/lot-card/fields')
    expect(splitWeight('310 Kg')).toEqual({ num: '310', unit: 'Kg' })
    expect(splitWeight('77')).toEqual({ num: '77', unit: '' })
    expect(splitWeight('')).toEqual({ num: '', unit: '' })
  })
})

describe('전체 수량을 롤별로 나누기', () => {
  it('똑같이 나누고 남는 몫은 마지막 롤에 더한다', () => {
    expect(splitRollQuantities('434', 7, 'Kg')).toEqual(Array(7).fill('62'))
    expect(splitRollQuantities('100', 3, 'Kg')).toEqual(['33.33', '33.33', '33.34'])
    expect(splitRollQuantities('100', 3, 'EA')).toEqual(['33', '33', '34'])
  })
  it('수량이 없거나 롤이 하나면 나누지 않는다', () => {
    expect(splitRollQuantities('', 7, 'Kg')).toEqual([])
    expect(splitRollQuantities('434', 1, 'Kg')).toEqual([])
  })
})
