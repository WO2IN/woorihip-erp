import { describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => new Map<string, Map<string, { id: string }>>())

vi.mock('@/lib/records', () => {
  const col = (name: string) => store.get(name) ?? store.set(name, new Map()).get(name)!
  return {
    listRecords: async (name: string) => [...col(name).values()],
    putRecord: async (name: string, row: { id: string }) => { col(name).set(row.id, row) },
    deleteRecord: async (name: string, id: string) => { col(name).delete(id) },
    getSetting: async (_key: string, fallback: unknown) => fallback,
    setSetting: async () => undefined,
  }
})

import { fillSamples } from '@/lib/liquid-sample'
import type { LiquidResult } from '@/lib/liquid-analysis'

describe('fillSamples', () => {
  it('Tin·Acid 는 같은 조면 같은 날 함께 보충한다', async () => {
    const item = (id: string, name: string, min: number, max: number) => ({ id, floor: 3, lineNo: 3, process: 'Sn', name, min, max })
    store.set('liquidAnalysisItems', new Map([
      item('tin1', 'Tin (1#)', 50, 90), item('acid1', 'Acid (1#)', 80, 200),
      item('tin2', 'Tin (2#)', 50, 90), item('acid2', 'Acid (2#)', 80, 200),
    ].map((row) => [row.id, row])))
    await fillSamples(3, '2026-01-01', '2026-12-31', '', true)
    const rows = [...store.get('liquidAnalysisResults')!.values()] as LiquidResult[]
    const refilled = (entry: LiquidResult['entries'][string]) => entry.after != null
    // 첫날은 관리범위 중간값: Tin 50~90 은 70, Acid 80~200 은 140
    const first = rows.find((row) => row.date === '2026-01-01')!
    expect([first.entries.tin1.value, first.entries.acid1.value]).toEqual([70, 140])
    let refills = 0
    for (const row of rows) {
      expect(refilled(row.entries.tin1)).toBe(refilled(row.entries.acid1))
      expect(refilled(row.entries.tin2)).toBe(refilled(row.entries.acid2))
      if (refilled(row.entries.tin1) || refilled(row.entries.tin2)) refills += 1
      // 20% 언저리(18~22%: Tin 50~90 은 57.2~58.8, Acid 80~200 은 101.6~106.4)에서 보충하고
      // 30~35% 지점(Tin 62~64, Acid 116~122)까지 올린다. 짝 중 하나가 떨어져서 보충하면 다른 쪽도 같이 오른다.
      for (const [tin, acid] of [[row.entries.tin1, row.entries.acid1], [row.entries.tin2, row.entries.acid2]]) {
        if (!refilled(tin)) continue
        expect(tin.value! < 58.8 || acid.value! < 106.4).toBe(true)
        for (const [entry, low, high] of [[tin, 62, 64], [acid, 116, 122]] as const) {
          expect(entry.after).toBeGreaterThan(entry.value!)
          if (entry.value! < low) expect(entry.after).toBeGreaterThanOrEqual(low)
          if (entry.value! < low) expect(entry.after).toBeLessThanOrEqual(high)
        }
      }
    }
    expect(refills).toBeGreaterThan(0)
  })
})
