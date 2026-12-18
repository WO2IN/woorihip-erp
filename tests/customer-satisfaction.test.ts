import { describe, expect, it } from 'vitest'
import {
  blankDoc, cleanDoc, companyKey, composite, evidence, grade, kpiData, kpiYear, surveyScore,
  type CsDoc, type CsLinked,
} from '@/lib/customer-satisfaction'

const months = (value: number | null, until = 12) => Array.from({ length: 12 }, (_, m) => (m < until ? value : null))

function docWithCustomer(): CsDoc {
  const doc = blankDoc()
  doc.customers.push({ id: 'c1', name: '넥스플러스(주)', prod: '', who: '', stype: 'send', ctype: '기타', target: 90 })
  return doc
}

describe('customer satisfaction', () => {
  it('grades by the WR-COP-0302 table', () => {
    expect([95, 90, 85, 80, 70, 69.9].map(grade)).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
    expect(grade(null)).toBe('')
  })

  it('matches company names without (주) or spaces', () => {
    expect(companyKey('넥스플러스(주)')).toBe(companyKey(' 넥스 플러스 '))
  })

  it('uses ERP values where they exist and typed values elsewhere', () => {
    const doc = docWithCustomer()
    doc.kpi.c1 = { 2026: { ind: { acc: months(98, 3), ship: months(10) }, mon: { stop: months(1, 2) } } }
    const linked: CsLinked = { [companyKey('넥스플러스')]: { ind: { ship: months(100, 3) }, mon: { claim: months(0, 3) }, note: {} } }
    const data = kpiData(doc, linked, doc.customers[0], 2026)
    expect(data.ind.ship.slice(0, 4)).toEqual([100, 100, 100, 10]) // ERP 값이 있는 달은 ERP, 없는 달은 직접 넣은 값
    expect(data.ind.acc.slice(0, 4)).toEqual([98, 98, 98, null])
    expect(data.mon.claim.slice(0, 4)).toEqual([0, 0, 0, null])
    expect(data.mon.stop.slice(0, 3)).toEqual([1, 1, null])
  })

  it('weights categories and mixes survey with KPI', () => {
    const doc = docWithCustomer()
    doc.kpi.c1 = { 2026: { ind: { acc: months(90, 1), line: months(100, 1) }, mon: {} } }
    const linked: CsLinked = { [companyKey('넥스플러스')]: { ind: { ship: months(100, 1), impr: months(100, 1), otd: months(90, 1), m4: months(80, 1) }, mon: {}, note: {} } }
    // 품질 100 · 납기 90 · 서비스 80 · 기타 100 → (100×35 + 90×30 + 80×20 + 100×15) / 100 = 93
    const k = kpiYear(doc.cfg, kpiData(doc, linked, doc.customers[0], 2026))
    expect(k.tot).toBeCloseTo(93)
    doc.surveys.push({ id: 's1', cid: 'c1', yr: 2026, date: '', who: '', pos: '', type: 'send', ctype: '', period: '', reason: '', scores: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`q${i + 1}`, 4])), cmp: {}, c1: '', c2: '', files: [] })
    expect(surveyScore(doc.cfg, doc.surveys[0]).tot).toBeCloseTo(80)
    // 80 × 40% + 93 × 60% = 87.8
    expect(composite(doc, linked, doc.customers[0], 2026).t).toBeCloseTo(87.8)
  })

  it('suggests self-check scores from KPI results', () => {
    const doc = docWithCustomer()
    const linked: CsLinked = { [companyKey('넥스플러스')]: { ind: { ship: months(92, 6) }, mon: { claim: [1, 1, 0, 0, 0, 0, null, null, null, null, null, null] }, note: {} } }
    const data = kpiData(doc, linked, doc.customers[0], 2026)
    expect(evidence(doc.cfg, data, 'q1')).toEqual({ t: '출하검사합격율 92.0%', s: 4 })
    expect(evidence(doc.cfg, data, 'q8')).toEqual({ t: '고객불만 2건', s: 3 })
    expect(evidence(doc.cfg, data, 'q11').s).toBeNull()
  })

  it('cleans saved documents', () => {
    const doc = cleanDoc({
      cfg: { ws: 500, cw: { Q: 'x' } },
      customers: [{ id: 'c1', name: 'A사', stype: 'self', ctype: '원청', target: 92 }],
      surveys: [
        { id: 's1', cid: 'c1', yr: 2026, scores: { q1: 5, q2: 9, q3: '3' }, cmp: { Q: '우수', D: '최고' } },
        { id: 's2', cid: 'ghost', yr: 2026 },
      ],
      kpi: { c1: { 2026: { ind: { ship: [1, 2], acc: ['99.5', '', 'x'] }, mon: { claim: [3], stop: [2] } } }, ghost: { 2026: {} } },
      plan: { 2026: { sched: [{ t: '계획', m: [1, 0, true] }] }, nope: {} },
    })
    expect(doc.cfg.ws).toBe(100)
    expect(doc.cfg.cw.Q).toBe(35)
    expect(doc.customers[0]).toMatchObject({ stype: 'self', ctype: '원청', target: 92 })
    expect(doc.surveys).toHaveLength(1)
    expect(doc.surveys[0].scores).toEqual({ q1: 5, q3: 3 })
    expect(doc.surveys[0].cmp).toEqual({ Q: '우수' })
    const rest = Array(10).fill(null)
    expect(doc.kpi.c1['2026'].ind).toEqual({ ship: [1, 2, ...rest], acc: [99.5, null, null, ...rest.slice(1)] })
    expect(doc.kpi.c1['2026'].mon).toEqual({ claim: [3, null, ...rest], stop: [2, null, ...rest] })
    expect(doc.kpi.ghost).toBeUndefined()
    expect(Object.keys(doc.plan)).toEqual(['2026'])
    expect(doc.plan['2026'].sched[0].m.slice(0, 3)).toEqual([true, false, true])
  })
})
