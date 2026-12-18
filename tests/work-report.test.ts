import { describe, expect, it } from 'vitest'
import { byDefectType, byPeriod, byProduct, defaultPeriod, periodKey, shortNumber, reportEntries, sumTotals } from '@/lib/work-report'
import type { Floor3WorkLog } from '@/lib/floor3-work-log'

const log = (workDate: string, work: number, defect: number, extra: Partial<Floor3WorkLog> = {}) => ({ id: workDate, company: '가', product: 'P', floor: 3, unit: 'EA', workDate, workQuantity: work, defectQuantity: defect, sampleQuantity: 0, ...extra }) as Floor3WorkLog
const all = { company: '', product: '', floor: '', unit: 'EA', start: '', end: '' }

describe('작업일보 추이 집계', () => {
  const entries = reportEntries(
    [log('2026.11.03', 50, 2), log('2026-12-14', 30, 0), log('2026-11-02', 9, 0, { id: 'k', unit: 'Kg' }), log('2026-12-14', 999, 9, { id: 'r', returnedInventoryId: 'x' })],
    all,
  )

  it('단위가 다른 것과 반품된 작업일보는 빼고 합친다', () => {
    expect(sumTotals(entries)).toEqual({ work: 80, defect: 2, inspection: 0, test: 0 })
  })

  it('월별로 묶고 불량률을 낸다', () => {
    expect(byPeriod(entries, 'month').map((row) => [row.key, row.work, row.rate])).toEqual([['2026-11', 50, 4], ['2026-12', 30, 0]])
  })

  it('주는 월요일 기준이고 빈 주를 채운다', () => {
    expect(periodKey('2026-12-13', 'week')).toBe('2026-12-07')
    expect(byPeriod(entries, 'week')).toHaveLength(7)
  })

  it('기간 길이에 맞춰 묶음을 고르고, 품목별 합계를 낸다', () => {
    expect(defaultPeriod(entries.map((entry) => entry.date))).toBe('week')
    expect(byProduct(entries)).toEqual([{ company: '가', product: 'P', work: 80, defect: 2, inspection: 0, test: 0 }])
  })

  it('기간과 업체로 거른다', () => {
    expect(reportEntries([log('2026-11-02', 100, 0)], { ...all, start: '2026-11-03' })).toHaveLength(0)
    expect(reportEntries([log('2026-11-02', 100, 0)], { ...all, company: '나' })).toHaveLength(0)
  })
})

describe('불량 유형별 수량', () => {
  it('비율대로 나누고, 유형을 모르는 수량은 미분류로 둔다', () => {
    const rows = byDefectType(
      [
        log('2026-11-02', 500, 363, { defectType: '얼룩, 스크래치', defectPercents: { 얼룩: 90, 스크래치: 10 } }),
        log('2026-11-03', 500, 10, { id: 'a', defectType: '밀착' }),
        log('2026-11-04', 500, 100, { id: 'b', defectType: '밀착, 이물', defectPercents: { 밀착: 30 } }),
        log('2026-11-05', 500, 7, { id: 'c' }),
      ],
      all,
    )
    expect(rows).toEqual([
      { type: '얼룩', quantity: 327 },
      { type: '이물', quantity: 70 },
      { type: '밀착', quantity: 40 },
      { type: '스크래치', quantity: 36 },
      { type: '미분류', quantity: 7 },
    ])
  })
})

describe('리포트 요약', () => {
  it('큰 수를 줄여 적는다', () => {
    expect([shortNumber(9500), shortNumber(31754), shortNumber(1007580), shortNumber(230000000)]).toEqual(['9,500', '3.2만', '101만', '2.3억'])
  })
})
