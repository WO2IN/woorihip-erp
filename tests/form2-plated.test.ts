import { describe, expect, it } from 'vitest'
import { form2RowsFromCards } from '@/components/shipment/outgoing-forms/form-2'
import { normalizeReport } from '@/components/shipment/outgoing-forms/report-model'

const items = [
  { name: '전폭', spec: '30' },
  { name: '두께', spec: '0.2' },
  { name: '간격 ①', spec: '12.1' },
  { name: '도금폭 ①', spec: '5' },
  { name: '간격 ②', spec: '24.8' },
]

describe('도금 후 → 치수검사 표 (form2RowsFromCards)', () => {
  it('롤마다 한 줄, 항목 이름으로 맞춰 넣는다', () => {
    const rows = form2RowsFromCards(normalizeReport({}), items, [
      { lotNo: '20261209-01', platedQuantity: '1000', platedJudge: '합격', platedItems: [{ name: '전폭', value: '29.95' }, { name: '간격 ①', value: '12.08' }, { name: '도금폭 ①', value: '5.01' }, { name: '간격 ②', value: '24.79' }] },
      { lotNo: '20261209-02', rollWeight: '950', platedItems: [{ name: '전폭', value: '29.97' }] },
    ])
    expect(rows?.form2Rows[0]).toMatchObject({ lotNo: '20261209-01', qty: '1000', ourJudge: 'OK', our: ['29.95', '', '12.08', '5.01', '24.79'] })
    expect(rows?.form2Rows[1]).toMatchObject({ lotNo: '20261209-02', qty: '950', our: ['29.97', '', '', '', ''] })
  })

  it('하나뿐인 간격은 간격 ① 과 같은 항목으로 본다', () => {
    const rows = form2RowsFromCards(normalizeReport({}), items, [{ lotNo: 'A', platedItems: [{ name: '간격', value: '12' }] }])
    expect(rows?.form2Rows[0].our[2]).toBe('12')
  })

  it('이미 적은 칸은 덮어쓰지 않고, 같은 LOT 줄에 빈 칸만 채운다', () => {
    const report = normalizeReport({ form2Rows: [{ lotNo: 'A', qty: '5', our: ['30.00'], cust: [], ourJudge: '', custJudge: '' }] })
    const rows = form2RowsFromCards(report, items, [{ lotNo: 'A', platedQuantity: '9', platedItems: [{ name: '전폭', value: '29.9' }, { name: '간격 ①', value: '12' }] }])
    expect(rows?.form2Rows[0]).toMatchObject({ lotNo: 'A', qty: '5', our: ['30.00', '', '12', '', ''] })
  })

  it('도금 후를 안 적었어도 수량(해당 롤 무게)은 줄에 넣는다', () => {
    const rows = form2RowsFromCards(normalizeReport({}), items, [{ lotNo: 'A', rollWeight: '60 Kg' }])
    expect(rows?.form2Rows[0]).toMatchObject({ lotNo: 'A', qty: '60 Kg' })
  })

  it('수량도 측정값도 판정도 없는 롤은 넣지 않고, 바뀐 게 없으면 null', () => {
    expect(form2RowsFromCards(normalizeReport({}), items, [{ lotNo: 'A' }])).toBeNull()
  })
})

describe('이력카드 값을 따라 바뀜 (자동으로 넣은 칸만)', () => {
  const card = (width: string) => ({ lotNo: 'A', platedItems: [{ name: '전폭', value: width }, { name: '간격 ①', value: '12' }] })

  it('이력카드에서 고치면 자동으로 넣었던 칸도 바뀐다', () => {
    const first = form2RowsFromCards(normalizeReport({}), items, [card('29.9')])!
    const second = form2RowsFromCards(normalizeReport(first), items, [card('29.8')])
    expect(second?.form2Rows[0].our[0]).toBe('29.8')
    expect(second?.form2Rows[0].our[2]).toBe('12')
  })

  it('성적서에서 사람이 고친 칸은 이력카드를 따라가지 않는다', () => {
    const first = form2RowsFromCards(normalizeReport({}), items, [card('29.9')])!
    first.form2Rows[0].our[0] = '30.0'
    const second = form2RowsFromCards(normalizeReport(first), items, [card('29.8')])
    expect(second).toBeNull()
  })

  it('이력카드에서 값을 지우면 자동으로 넣었던 칸도 비운다', () => {
    const first = form2RowsFromCards(normalizeReport({}), items, [card('29.9')])!
    const second = form2RowsFromCards(normalizeReport(first), items, [card('')])
    expect(second?.form2Rows[0].our[0]).toBe('')
  })

  it('같은 값이면 바뀐 게 없다', () => {
    const first = form2RowsFromCards(normalizeReport({}), items, [card('29.9')])!
    expect(form2RowsFromCards(normalizeReport(first), items, [card('29.9')])).toBeNull()
  })
})

describe('치수 기본 칸 (dimensionDefaults)', () => {
  it('설정도 예전 값도 없으면 전폭·두께만 둔다', async () => {
    const { dimensionDefaults } = await import('@/components/shipment/lot-card/model')
    expect(dimensionDefaults({ full: '', gaps: [''], plates: [''] }).map((item) => item.name)).toEqual(['전폭', '두께'])
  })
  it('설정에 간격·도금폭이 있으면 그만큼 넣는다', async () => {
    const { dimensionDefaults } = await import('@/components/shipment/lot-card/model')
    expect(dimensionDefaults({ full: '', gaps: [''], plates: [''] }, { gap: '1.0', plateWidth: '2.0' }).map((item) => item.name)).toEqual(['전폭', '간격', '도금폭'])
  })
})

describe('수량: 도금 후가 있으면 도금 후, 없으면 해당 롤 무게', () => {
  it('해당 롤 무게로 들어간 뒤 도금 후를 적으면 도금 후 값으로 바뀐다', () => {
    const first = form2RowsFromCards(normalizeReport({}), items, [{ lotNo: 'A', rollWeight: '60 Kg' }])!
    expect(first.form2Rows[0].qty).toBe('60 Kg')
    const report = normalizeReport({ form2Rows: first.form2Rows, form2Linked: first.form2Linked })
    const second = form2RowsFromCards(report, items, [{ lotNo: 'A', rollWeight: '60 Kg', platedQuantity: '58 Kg' }])
    expect(second?.form2Rows[0].qty).toBe('58 Kg')
  })

  it('직접 고친 수량은 도금 후를 적어도 그대로 둔다', () => {
    const report = normalizeReport({ form2Rows: [{ lotNo: 'A', qty: '55', our: [], cust: [], ourJudge: '', custJudge: '' }] })
    expect(form2RowsFromCards(report, items, [{ lotNo: 'A', rollWeight: '60 Kg', platedQuantity: '58 Kg' }])?.form2Rows[0].qty ?? '55').toBe('55')
  })
})

describe('로트 범위에서 빠진 롤', () => {
  const cards = ['01', '02', '03'].map((tail) => ({ lotNo: `20261209-${tail}`, rollWeight: '60 Kg' }))

  it('범위에서 빠진 롤이 자동으로 넣은 줄이면 비운다', () => {
    const first = form2RowsFromCards(normalizeReport({}), items, cards)!
    expect(first.form2Rows.filter((row) => row.lotNo).length).toBe(3)
    const report = normalizeReport({ form2Rows: first.form2Rows, form2Linked: first.form2Linked })
    const next = form2RowsFromCards(report, items, cards.slice(0, 2), [cards[2]])!
    expect(next.form2Rows.filter((row) => row.lotNo).map((row) => row.lotNo)).toEqual(['20261209-01', '20261209-02'])
  })

  it('직접 고친 줄은 범위에서 빠져도 지우지 않는다', () => {
    const first = form2RowsFromCards(normalizeReport({}), items, cards)!
    first.form2Rows[2].qty = '77'
    const report = normalizeReport({ form2Rows: first.form2Rows, form2Linked: first.form2Linked })
    expect(form2RowsFromCards(report, items, cards.slice(0, 2), [cards[2]])).toBeNull()
  })
})

describe('로트 번호 두 자리 (padLotNumber)', () => {
  it('한 자리만 적으면 앞에 0을 붙인다', async () => {
    const { padLotNumber } = await import('@/components/shipment/outgoing-forms/report-model')
    expect(padLotNumber('4')).toBe('04')
    expect(padLotNumber('12')).toBe('12')
    expect(padLotNumber('')).toBe('')
  })
})
