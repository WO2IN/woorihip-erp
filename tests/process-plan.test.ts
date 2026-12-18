import { describe, expect, it } from 'vitest'
import { PROCESS_LAYOUT } from '@/lib/process-layout'
import { cleanPlanDoc, defaultPlan, nextTag } from '@/lib/process-plan'
import { alignItems } from '@/components/process-check/process-plan-panels'

describe('3층 도면', () => {
  it('자동화라인 수조 31개가 번호를 달고, 라인마다 수조가 있다', () => {
    const doc = defaultPlan(PROCESS_LAYOUT.find((item) => item.id === 'third')!)
    const tags = doc.items.filter((item) => item.type === 'tank' && item.group === '수동 라인').map((item) => item.tag)
    expect(new Set(tags)).toEqual(new Set(Array.from({ length: 31 }, (_, index) => `TK-36${String(index + 1).padStart(2, '0')}`)))
    for (const group of ['바렐 라인', '랙 라인 A', '변경구역']) expect(doc.items.some((item) => item.type === 'tank' && item.group === group)).toBe(true)
    expect(new Set(doc.items.map((item) => item.id)).size).toBe(doc.items.length)
  })
})

describe('1층 판재 도면', () => {
  it('수조는 왼쪽 건조부터 빈틈없이 이어지고 번호가 붙는다', () => {
    const doc = defaultPlan(PROCESS_LAYOUT.find((item) => item.id === 'plate')!)
    const tanks = doc.items.filter((item) => item.type === 'tank' && item.group === '3·4 LINE')
    expect(tanks[0].name).toBe('건조')
    expect(tanks.at(-1)).toMatchObject({ name: '탈지', tag: 'TK-1201' })
    for (let index = 1; index < tanks.length; index += 1) {
      expect(tanks[index].w).toBeGreaterThan(0)
      expect(tanks[index].x).toBeCloseTo(tanks[index - 1].x + tanks[index - 1].w, 0)
    }
    expect(doc.items.filter((item) => item.name === '1205')).toHaveLength(1)
  })
})

describe('cleanPlanDoc', () => {
  it('모르는 종류와 빈 조건은 버리고 값 범위를 제한한다', () => {
    const doc = cleanPlanDoc({
      height: 99999,
      items: [
        { id: 'a', type: 'tank', x: 10, y: 10, w: 20, h: 20, name: '니켈', kind: 'ni', conditions: [{ label: '온도', value: '45~65' }, { label: '', value: 'x' }] },
        { id: 'b', type: 'robot', x: 0, y: 0, w: 1, h: 1, name: '?' },
        { id: 'c', type: 'room', x: 'NaN', y: 5, w: -3, h: 10, name: 'x'.repeat(200), kind: 'zzz' },
      ],
    })!
    expect(doc.height).toBe(3000)
    expect(doc.items.map((item) => item.id)).toEqual(['a', 'c'])
    expect(doc.items[0].conditions).toEqual([{ label: '온도', value: '45~65' }])
    expect(doc.items[1]).toMatchObject({ x: -200, w: 1 })
    expect(doc.items[1]).not.toHaveProperty('kind')
    expect(doc.items[1].name).toHaveLength(80)
  })

  it('형식이 틀리면 null', () => {
    expect(cleanPlanDoc(null)).toBeNull()
    expect(cleanPlanDoc({ items: 'x' })).toBeNull()
  })
})

describe('nextTag', () => {
  it('같은 머리글자의 가장 큰 번호 다음을 준다', () => {
    const items = [{ tag: 'P-01' }, { tag: 'P-07' }, { tag: 'RT-03' }, { tag: 'PX-99' }].map((row, index) => ({ id: String(index), type: 'equip' as const, x: 0, y: 0, w: 1, h: 1, name: '', ...row }))
    expect(nextTag(items, 'P')).toBe('P-08')
    expect(nextTag(items, 'F')).toBe('F-01')
    expect(nextTag(items, '')).toBe('')
  })
})

describe('alignItems', () => {
  const box = (id: string, x: number, y: number, w = 10, h = 10) => ({ id, type: 'equip' as const, x, y, w, h, name: id })
  it('왼쪽 맞춤과 가로 간격 맞춤', () => {
    const items = [box('a', 0, 0), box('b', 50, 5), box('c', 20, 9, 20)]
    expect(alignItems(items, 'left')).toEqual({ a: { x: 0 }, b: { x: 0 }, c: { x: 0 } })
    // 전체 폭 60, 항목 폭 합 40 → 간격 10
    expect(alignItems(items, 'hspace')).toEqual({ a: { x: 0 }, c: { x: 20 }, b: { x: 50 } })
  })
})
