import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildFeatureGraph, type FeatureNode } from '@/lib/feature-map'

type Map = { nodes: FeatureNode[]; edges: { from: string; to: string; data: string[] }[]; common: string[]; groups: { id: string; label: string }[] }

/** 지금 코드로 연결도를 새로 만들어 읽는다 (커밋된 json 이 낡았어도 상관없게) */
function generate(): Map {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'feature-map-')), 'map.json')
  execFileSync(process.execPath, ['scripts/gen-feature-map.mjs'], { env: { ...process.env, FEATURE_MAP_OUT: out }, stdio: 'pipe' })
  return JSON.parse(fs.readFileSync(out, 'utf8'))
}

const map = generate()
const edge = (from: string, to: string) => map.edges.find((e) => e.from === from && e.to === to)

describe('기능 연결도 자동 생성', () => {
  it('화면이 쓰는 데이터를 서버 기능 → 저장 함수까지 따라가 찾는다', () => {
    const outgoing = map.nodes.find((n) => n.id === '/shipment/outgoing-report')!
    expect(outgoing.writes).toContain('outgoing-reports')
    expect(outgoing.reads).toContain('lot-cards')
  })

  it('쓰는 화면 → 읽는 화면으로 잇는다', () => {
    expect(edge('/shipment/lot-card', '/shipment/outgoing-report')?.data).toContain('lot-cards')
    expect(edge('/quality/nonconformity', '/quality/kpi/customer')?.data).toContain('customerNonconformities')
    expect(edge('/process-check', 'bell')?.data).toContain('notifications')
  })

  it('작업 기록 같은 공통 데이터로는 잇지 않는다', () => {
    expect(map.common).toContain('auditLogs')
    expect(map.edges.some((e) => e.data.includes('auditLogs'))).toBe(false)
  })

  it('예전 주소로 보내기만 하는 화면과 로그인은 빼고, 메뉴의 준비 중 화면은 넣는다', () => {
    const ids = map.nodes.map((n) => n.id)
    expect(ids).not.toContain('/login')
    expect(ids).not.toContain('/shipment/inbound')
    expect(ids).toContain('/management-review')
  })
})

describe('예정 · 제안 연결', () => {
  it('자동으로 같은 연결이 잡히면 예정 연결은 뺀다', () => {
    const source = { ...map, edges: [...map.edges, { from: '/quality/kpi', to: '/management-review', data: ['x'] }] }
    const graph = buildFeatureGraph(source)
    const pair = graph.edges.filter((e) => e.from === '/quality/kpi' && e.to === '/management-review')
    expect(pair.map((e) => e.kind)).toEqual(['auto'])
  })

  it('없는 화면을 가리키는 예정 연결은 무시한다', () => {
    const graph = buildFeatureGraph({ ...map, nodes: map.nodes.filter((n) => n.id !== '/management-review') })
    expect(graph.edges.some((e) => e.to === '/management-review')).toBe(false)
  })
})
