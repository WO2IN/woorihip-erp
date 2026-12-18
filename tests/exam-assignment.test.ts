import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { ExamAssignment } from '@/lib/exam-assignment'
import { INSPECTOR_PAPERS } from '@/lib/inspector-exam'
import { VISUAL_QUESTIONS } from '@/lib/inspector-visual'

// 실제 DB 대신 메모리에 담는다
const store = vi.hoisted(() => ({ tables: {} as Record<string, { id: string }[]>, failInsert: '', user: { id: 'u1', role: 'editor', displayName: '현미' } }))
vi.mock('@/lib/records', () => {
  const table = (name: string) => (store.tables[name] ??= [])
  return {
    listRecords: async (name: string) => structuredClone(table(name)),
    findRecords: async (name: string, test: (row: unknown) => boolean) => structuredClone(table(name).filter(test)),
    insertRecord: async (name: string, row: { id: string }) => {
      if (store.failInsert === name) throw new Error('insert failed')
      table(name).unshift(structuredClone(row)); return row
    },
    patchRecord: async (name: string, id: string, patch: unknown) => {
      const index = table(name).findIndex((row) => row.id === id)
      if (index < 0) return null
      const current = structuredClone(table(name)[index])
      table(name)[index] = JSON.parse(JSON.stringify({ ...current, ...(typeof patch === 'function' ? patch(current) : patch as object) }))
      return structuredClone(table(name)[index])
    },
    deleteRecord: async (name: string, id: string) => { store.tables[name] = table(name).filter((row) => row.id !== id) },
    getSetting: async () => [
      { id: 'p1', name: '현 미', qualification: '품질검사원', status: 'valid' },
      { id: 'p2', name: '임종배', qualification: '내부품질감사', status: 'valid' },
    ],
  }
})
vi.mock('@/lib/storage', () => ({ appendAuditLog: async () => undefined }))
vi.mock('@/lib/notifications', () => ({ pushNotification: async () => undefined }))
vi.mock('@/lib/api-helpers', async () => {
  const { NextResponse } = await import('next/server')
  return { apiError: (error: string, status: number) => NextResponse.json({ error }, { status }), authorize: async () => ({ user: store.user }) }
})
vi.mock('@/lib/auth', () => ({ canManageQualityRecords: (role: string) => role === 'admin', listUsers: async () => [{ displayName: '현미', role: 'editor' }] }))

const admin = await import('@/app/api/quality/exam-assignments/route')
const mine = await import('@/app/api/quality/my-exams/route')
const post = (handler: (request: NextRequest) => Promise<Response>, body: unknown) => handler(new NextRequest('http://test/api', { method: 'POST', body: JSON.stringify(body) }))
const as = (role: string, displayName: string) => { store.user = { id: 'u1', role, displayName } }
const assign = async (paperId: string, extra = {}) => {
  as('admin', '관리자')
  const response = await post(admin.POST, { examineeIds: ['p1'], paperIds: [paperId], supervisor: '감독', setups: { rr: { lsl: '8', usl: '12', gaugeNo: 'WR-QM-15' } }, ...extra })
  as('editor', '현미')
  return { status: response.status, row: (await response.json()).data?.[0] as ExamAssignment }
}

beforeEach(() => { store.tables = {}; store.failInsert = '' })

describe('검사원 시험 배정 → 응시 → 채점', () => {
  it('배정은 관리자만, 검사원 자격이 있는 사람에게만, 안 낸 같은 시험은 한 번만', async () => {
    as('editor', '현미')
    expect((await post(admin.POST, { examineeIds: ['p1'], paperIds: ['basic'], supervisor: '감독' })).status).toBe(403)
    expect((await assign('basic', { examineeIds: ['p2'] })).status).toBe(400)
    expect((await assign('basic')).status).toBe(200)
    expect((await assign('basic')).status).toBe(409)
  })

  it('1안: 문제에 정답이 없고, 낸 뒤에는 다시 낼 수 없다', async () => {
    const { row } = await assign('basic')
    const opened = await (await post(mine.POST, { id: row.id })).text()
    expect(opened).not.toContain('"answer"')
    const answers = INSPECTOR_PAPERS[0].questions.map((question) => question.answer)
    expect((await post(mine.POST, { id: row.id, stage: 0, answers: answers.slice(1) })).status).toBe(400)
    const body = await (await post(mine.POST, { id: row.id, stage: 0, answers })).json()
    expect(body.data.result).toEqual({ headline: '100점', verdict: '합격', passed: true })
    expect(store.tables.inspectorExams).toHaveLength(1)
    expect((await post(mine.POST, { id: row.id, stage: 0, answers })).status).toBe(409)
    expect(store.tables.inspectorExams).toHaveLength(1)
  })

  it('3안: 3회차를 차례로 내면 기록이 남는다', async () => {
    const { row } = await assign('rr')
    for (let stage = 0; stage < 3; stage += 1) {
      const answers = Array.from({ length: 10 }, (_, sample) => 8 + sample * 0.4 + stage * 0.01)
      const response = await post(mine.POST, { id: row.id, stage, answers })
      expect(response.status).toBe(200)
      expect((await response.json()).paper === null).toBe(stage === 2)
    }
    const [record] = store.tables.inspectorSkillExams as unknown as { passed: boolean; input: { data: Record<string, number> } }[]
    expect(record.passed).toBe(true)
    expect(Object.keys(record.input.data)).toHaveLength(30)
    expect(record.input.data['0-2-9']).toBeCloseTo(11.62)
  })

  it('4안: 2차는 섞인 순서로 풀어도 원래 문항에 맞춰 채점하고, 정답은 보내지 않는다', async () => {
    const { row } = await assign('visual')
    const key = (q: string) => { const found = VISUAL_QUESTIONS.find((item) => item.q === q)!; return { t: found.a, d: found.d } }
    const first = await (await post(mine.POST, { id: row.id })).json()
    expect(Object.keys(first.paper).sort()).toEqual(['defects', 'info', 'kind', 'questions'])
    expect(first.paper.questions.every((item: unknown) => typeof item === 'string')).toBe(true)
    const second = await (await post(mine.POST, { id: row.id, stage: 0, answers: first.paper.questions.map(key) })).json()
    expect(second.paper.questions).not.toEqual(first.paper.questions)
    const last = await (await post(mine.POST, { id: row.id, stage: 1, answers: second.paper.questions.map(key) })).json()
    expect(last.data.result.headline).toBe('100.0점')
  })

  it('남의 시험·기한 지난 시험은 열 수 없고, 제출한 시험은 배정을 취소할 수 없다', async () => {
    const { row } = await assign('practical')
    as('editor', '고은채')
    expect((await post(mine.POST, { id: row.id })).status).toBe(403)
    expect((await (await mine.GET(new NextRequest('http://test/api'))).json()).data).toEqual([])
    as('editor', '현미')
    ;(store.tables.inspectorExamAssignments[0] as ExamAssignment).dueDate = '2020-01-01'
    expect((await post(mine.POST, { id: row.id })).status).toBe(403)
    ;(store.tables.inspectorExamAssignments[0] as ExamAssignment).submittedAt = '2020-01-01'
    as('admin', '관리자')
    expect((await admin.DELETE(new NextRequest(`http://test/api?id=${row.id}`))).status).toBe(409)
  })

  it('기록 저장에 실패하면 제출 전으로 되돌려 다시 낼 수 있다', async () => {
    const { row } = await assign('basic')
    const answers = INSPECTOR_PAPERS[0].questions.map(() => 0)
    store.failInsert = 'inspectorExams'
    await expect(post(mine.POST, { id: row.id, stage: 0, answers })).rejects.toThrow()
    store.failInsert = ''
    expect((await post(mine.POST, { id: row.id, stage: 0, answers })).status).toBe(200)
  })
})
