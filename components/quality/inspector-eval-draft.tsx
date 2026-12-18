'use client'

import { useState } from 'react'
import { InspectorAssignments } from '@/components/quality/inspector-assignments'
import { QualificationExamDraft, type ExamDraftConfig } from '@/components/quality/internal-auditor-eval-draft'
import { INSPECTOR_PAPERS, INSPECTOR_PASS_SCORE, INSPECTOR_SET_OPERATION } from '@/lib/inspector-exam'
import { cn } from '@/lib/utils'

const INSPECTOR_EXAM: ExamDraftConfig = {
  papers: INSPECTOR_PAPERS,
  sheets: [
    { id: 'rr', step: '3안', title: 'R&R 게이지', standards: '도금두께 측정시스템 분석\n(Gage R&R · AIAG MSA 4판)' },
    { id: 'visual', step: '4안', title: '외관검사', standards: '도금제품 외관 판정 (OK / NG · 결함 유형)' },
  ],
  kind: 'inspector',
  setOperation: INSPECTOR_SET_OPERATION,
  apiPath: '/api/quality/inspector-exams',
  examTitle: '검사원 시험',
  setSummary: '1안 기본 · 2안 실기 · 3안 R&R · 4안 외관',
  passScore: INSPECTOR_PASS_SCORE,
  passBasis: 'WR-MP-1002 [부표3] (확정 필요)',
  defaultSupervisor: '',
}

const VIEWS = [['assign', '배정 · 응시 현황'], ['paper', '시험지 · 결과']] as const

/** 관리자용 검사원 평가: 시험 배정과 시험지(채점 결과·결재·출력). 응시자는 my-exams.tsx 를 쓴다. */
export function InspectorEvalDraft() {
  const [view, setView] = useState<'assign' | 'paper'>('assign')
  const [target, setTarget] = useState<{ paperId: string; examineeId: string } | undefined>()
  return (
    <div className="mt-4">
      <div className="inline-grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-white/10">
        {VIEWS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={view === key} onClick={() => { setTarget(undefined); setView(key) }}
            className={cn('h-9 rounded-md px-4 text-sm font-semibold', view === key ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400')}>{label}</button>
        ))}
      </div>
      {view === 'assign'
        ? <div className="mt-3"><InspectorAssignments onOpen={(row) => { setTarget({ paperId: row.paperId, examineeId: row.examineeId }); setView('paper') }} /></div>
        : <QualificationExamDraft config={INSPECTOR_EXAM} initial={target} />}
    </div>
  )
}
