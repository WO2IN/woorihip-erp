import { describe, expect, it } from 'vitest'
import { applyFloor3WorkLogs, buildStockGroups, collectMovements, compactDate, displayDate, formatQuantity } from '@/lib/stock'
import type { DocumentMetadata } from '@/lib/types'

type Inventory = Parameters<typeof collectMovements>[1][number]

const inbound = (patch: Partial<Inventory> & { id: string }): Inventory => ({
  company: 'A사', product: '단자', floor: 1, quantity: 100, quantityUnit: 'EA', issueDate: '2026-12-01', lotStart: '', ...patch,
}) as Inventory

const outbound = (patch: Partial<DocumentMetadata> & { id: string }): DocumentMetadata => ({
  documentType: '성적서', movementType: '출고', filename: 'a.pdf', storagePath: 'x', company: 'A사', product: '단자', floor: 1, quantity: 30, quantityUnit: 'EA', issueDate: '2026-12-02', ...patch,
}) as DocumentMetadata

const groupOf = (documents: DocumentMetadata[], inventory: Inventory[], start = '', end = '') =>
  buildStockGroups(collectMovements(documents, inventory), start, end)

describe('날짜·수량 표시', () => {
  it('날짜를 8자리로 맞춘다', () => {
    expect(compactDate('2026-12-01')).toBe('20261201')
    expect(compactDate('261201')).toBe('20261201')
    expect(displayDate('2026-12-01')).toBe('2026.12.01')
    expect(displayDate('')).toBe('-')
  })

  it('수량은 천 단위 구분, 소수 둘째 자리까지', () => {
    expect(formatQuantity(1234.567, 'kg')).toBe('1,234.57 kg')
    expect(formatQuantity(Number.NaN)).toBe('-')
  })
})

describe('재고 이동 목록', () => {
  it('성적서 출고만 세고, 수기 입고·자동 저장 사본은 뺀다', () => {
    const movements = collectMovements([
      outbound({ id: 'o1' }),
      outbound({ id: 'o2', documentType: '명세표' }),
      outbound({ id: 'o3', sourceSheetId: 's1' } as Partial<DocumentMetadata> & { id: string }),
      outbound({ id: 'o4', movementType: '입고', filename: '수기입력' }),
    ], [])
    expect(movements.map((m) => m.id)).toEqual(['o1'])
  })

  it('전량 반품은 빼고, 일부 반품은 남은 수량으로 센다', () => {
    const movements = collectMovements([], [
      inbound({ id: 'all', returned: true }),
      inbound({ id: 'part', returnedQuantity: 40 }),
    ])
    expect(movements.map((m) => [m.id, m.quantity, m.grossQuantity])).toEqual([['part', 60, 100]])
    expect(collectMovements([], [inbound({ id: 'all', returned: true })], { includeReturned: true })).toHaveLength(1)
  })
})

describe('재고 계산 (buildStockGroups)', () => {
  it('입고 − 출고', () => {
    const [group] = groupOf([outbound({ id: 'o1' })], [inbound({ id: 'i1' })])
    expect(group).toMatchObject({ incoming: 100, outgoing: 30, stock: 70, finalStock: 70 })
  })

  it('회사·품목·층·단위가 다르면 따로 묶는다', () => {
    const groups = groupOf([], [inbound({ id: 'i1' }), inbound({ id: 'i2', floor: 2 }), inbound({ id: 'i3', quantityUnit: 'Kg' })])
    expect(groups).toHaveLength(3)
  })

  it('1·2층은 입고가 모자라면 출고에 맞춰 채워 마이너스가 되지 않는다', () => {
    const [group] = groupOf([outbound({ id: 'o1', quantity: 150 })], [inbound({ id: 'i1' })])
    expect(group).toMatchObject({ incoming: 150, outgoing: 150, stock: 0 })
  })

  it('3층은 마이너스를 그대로 두고, 불량·시료를 최종 재고에서 뺀다', () => {
    const [minus] = groupOf([outbound({ id: 'o1', floor: 3, quantity: 150 })], [inbound({ id: 'i1', floor: 3 })])
    expect(minus.stock).toBe(-50)
    const [group] = groupOf([], [inbound({ id: 'i1', floor: 3, defectQuantity: 5, sampleQuantity: 2 })])
    expect(group).toMatchObject({ stock: 100, defect: 5, sample: 2, finalStock: 93 })
  })

  it('기간 앞의 이동은 이월, 기간 뒤는 뺀다', () => {
    const [group] = groupOf(
      [outbound({ id: 'o1', issueDate: '2026-11-20', quantity: 20 }), outbound({ id: 'o2', issueDate: '2026-12-20', quantity: 10 })],
      [inbound({ id: 'i1', issueDate: '2026-11-10' }), inbound({ id: 'i2', issueDate: '2026-12-05', quantity: 50 })],
      '2026-12-01',
      '2026-12-10',
    )
    expect(group).toMatchObject({ opening: 80, incoming: 50, outgoing: 0, stock: 130 })
  })
})

describe('3층 작업일지 반영', () => {
  it('반품된 작업분은 다시 빼지 않는다', () => {
    const groups = groupOf([], [inbound({ id: 'i1', floor: 3 })])
    const applied = applyFloor3WorkLogs(groups, [
      { company: 'A사', product: '단자', floor: 3, unit: 'EA', workDate: '2026-12-02', workQuantity: 10, returnedInventoryId: 'i1' },
    ])
    expect(applied[0]).toMatchObject({ stock: 100, workQuantity: 0 })
  })
})

describe('applyFloor3WorkLogs', () => {
  it('검사시료(예전 출하용 포함)는 불량과 따로 세고, TEST시료는 빼지 않는다', () => {
    const [group] = applyFloor3WorkLogs([], [{ company: '가', product: 'P', workDate: '2026-12-14', workQuantity: 100, defectQuantity: 5, sampleQuantity: 2, shipSampleQuantity: 3, testQuantity: 4 }])
    expect(group).toMatchObject({ defect: 5, sample: 5 })
  })
})
