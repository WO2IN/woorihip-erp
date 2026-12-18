import { describe, expect, it } from 'vitest'
import { INSPECTOR_PAPERS, scoreInspectorExam } from '@/lib/inspector-exam'

describe('검사원 시험지(1·2안)', () => {
  it('문항·보기가 올바르다', () => {
    expect(INSPECTOR_PAPERS.map((paper) => paper.step)).toEqual(['1안', '2안'])
    for (const paper of INSPECTOR_PAPERS) {
      expect(new Set(paper.questions.map((question) => question.prompt)).size).toBe(paper.questions.length)
      for (const question of paper.questions) {
        expect(new Set(question.options).size).toBe(question.options.length)
        expect(question.answer).toBeGreaterThanOrEqual(0)
        expect(question.answer).toBeLessThan(question.options.length)
      }
    }
  })

  it('정답이면 만점, 모두 0번이면 합격선 아래', () => {
    const paper = INSPECTOR_PAPERS[0]
    expect(scoreInspectorExam(paper.id, paper.questions.map((question) => question.answer))?.score).toBe(100)
    expect(scoreInspectorExam(paper.id, paper.questions.map(() => 0))?.passed).toBe(false)
  })
})
