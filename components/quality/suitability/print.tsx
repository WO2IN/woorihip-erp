'use client'

import { Fragment } from 'react'
import type { QualificationLedgerRow } from '@/lib/qualification-ledger'
import { personFromQualificationLedgerRow, type SuitabilitySheetPersisted } from '@/lib/suitability-ledger-bridge'
import {
  ACADEMIC,
  APPROVAL_STEPS,
  ApprovalStep,
  CAREER,
  DEFAULT_GRANT_STATUSES,
  EDUCATION,
  EVAL_EXAM_MAX,
  EVAL_FORM_OPTIONS,
  EvalSheetKind,
  GRANT_STEP_STATUS,
  GrantStepStatus,
  INSPECTOR_PRACTICAL_ITEMS,
  InspectorPracticalItemId,
  InspectorPracticalItemState,
  Person,
  SCORE_TOTAL_MAX,
  emptyInspectorPracticalState,
  evalExamItemLabel,
  formatSheetDate,
  grantProcedureStepDefs,
  mergeGrantSteps,
  passThreshold,
  skillRowsFor,
  totalOf,
} from './model'

export type SuitabilityPrintPageProps = {
  person: Person
  formKind: EvalSheetKind
  approvalSigns: Partial<Record<ApprovalStep, string>>
  approvalNames: Partial<Record<ApprovalStep, string>>
  inspectorPracticalItems: Record<InspectorPracticalItemId, InspectorPracticalItemState>
  grantSteps: ReturnType<typeof mergeGrantSteps>
}

export function SuitabilityPrintPage({
  person,
  formKind,
  approvalSigns,
  approvalNames,
  inspectorPracticalItems,
  grantSteps,
}: SuitabilityPrintPageProps) {
  const total = totalOf(person.scores)
  const passLine = passThreshold(formKind)
  const formMeta = EVAL_FORM_OPTIONS.find((item) => item.id === formKind) ?? EVAL_FORM_OPTIONS[0]
  const skillRows = skillRowsFor(formKind)
  const subjectRows: [string, string][] = [
    ['성명', person.name],
    ['부서명', person.dept],
    ['직책', person.title],
    ['현 직무', person.duty],
    ['자격 구분', person.qual],
    ['심사 유형', person.auditType || '—'],
    ['요청 부서', person.requestDept || '—'],
    ['요청 일자', formatSheetDate(person.requested) || '미입력'],
    ['자격 발급일', formatSheetDate(person.issued) || '—'],
    ['자격 만료일', formatSheetDate(person.expiryDate) || '(미기재)'],
    ['인증번호', person.certNo],
    ['역량 재평가', formatSheetDate(person.competencyReeval) || '(미기재)'],
  ]
  const educationLabel = formKind === 'inspector' ? '검사원 교육 이수' : '내부심사원 교육 이수'
  const selectedLabel = (options: { label: string; point: number }[], point: number) =>
    options.find((option) => option.point === point)?.label ?? '—'

  return (
    <article className="suitability-one-page">
      <header className="suitability-one-head">
        <h2>적격성평가서 ({formMeta.label})</h2>
        <table className="suitability-one-approval">
          <tbody>
            <tr>
              <th rowSpan={3} className="suit-print-approval-label">
                결재
              </th>
              {APPROVAL_STEPS.map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
            <tr>
              {APPROVAL_STEPS.map((label) => (
                <td key={label} className="suit-print-approval-sign">
                  {approvalSigns[label] ? (
                    <img
                      src={`/api/auth/signature?userId=${encodeURIComponent(approvalSigns[label])}`}
                      alt={`${label} 서명`}
                    />
                  ) : null}
                </td>
              ))}
            </tr>
            <tr>
              {APPROVAL_STEPS.map((label) => (
                <td key={`${label}-name`}>{approvalNames[label]}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </header>
      <h3>평가 대상자</h3>
      <table className="suitability-one-subject">
        <colgroup>
          {Array.from({ length: 6 }, (_, index) => (
            <col key={index} />
          ))}
        </colgroup>
        <tbody>
          {[0, 1].map((row) => {
            const cells = subjectRows.slice(row * 6, row * 6 + 6)
            return (
              <Fragment key={row}>
                <tr>
                  {cells.map(([label]) => (
                    <th key={label} scope="col">{label}</th>
                  ))}
                </tr>
                <tr>
                  {cells.map(([label, value]) => (
                    <td key={label}>{value}</td>
                  ))}
                </tr>
              </Fragment>
            )
          })}
        </tbody>
      </table>
      {formKind === 'inspector' ? (
        <>
          <h3>실기 평가 · 4개 항목 모두 합격 필수</h3>
          <table className="suitability-one-extra suitability-one-extra-practical">
            <thead>
              <tr>
                <th>항목</th>
                <th>내용</th>
                <th>측정</th>
                <th>기준</th>
                <th>판정</th>
              </tr>
            </thead>
            <tbody>
              {INSPECTOR_PRACTICAL_ITEMS.map((def) => {
                const row = inspectorPracticalItems[def.id]
                const measure =
                  def.fields === 'score'
                    ? row.score || '—'
                    : def.fields === 'effectiveness'
                      ? row.effectiveness ? `${row.effectiveness}%` : '—'
                      : def.fields === 'thickness'
                        ? `편차 ${row.deviation || '—'} · GRR ${row.grr || '—'}%`
                        : row.errors ? `${row.errors}건` : '—'
                const verdict = row.verdict === 'pass' ? '합격' : row.verdict === 'fail' ? '불합격' : '미평가'
                return (
                  <tr key={def.id}>
                    <td>{def.no} {def.title}{def.core ? ' (핵심)' : ''}</td>
                    <td>{def.subtitle}</td>
                    <td>{measure}</td>
                    <td>{def.basis.replace(/^기준:\s*/, '')}</td>
                    <td>{verdict}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      ) : (
        <>
          <h3>자격부여 절차</h3>
          <table className="suitability-one-extra suitability-one-extra-grant">
            <thead>
              <tr>
                <th>단계</th>
                <th>요건</th>
                <th>기록</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {grantSteps.map((step) => (
                <tr key={step.title}>
                  <td>{step.no} {step.title}</td>
                  <td>{step.requirement}</td>
                  <td>{step.record}</td>
                  <td>{GRANT_STEP_STATUS[step.status].label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <h3>적격성 평가 항목 및 점수</h3>
      <table className="suitability-one-scores">
        <colgroup>
          <col className="group" />
          <col />
          <col />
          <col className="score" />
        </colgroup>
        <thead>
          <tr>
            <th className="suit-print-col-group">구분</th>
            <th className="suit-print-col-item">평가 항목</th>
            <th className="suit-print-col-select">선택</th>
            <th className="suit-print-col-score">점수</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="suit-print-col-group">학력<br />25점</td>
            <td className="suit-print-col-item">최종학력</td>
            <td className="suit-print-col-select">{selectedLabel(ACADEMIC, person.scores?.academic ?? 0)}</td>
            <td className="suit-print-col-score">{person.scores?.academic || '—'}</td>
          </tr>
          <tr>
            <td className="suit-print-col-group">교육<br />20점</td>
            <td className="suit-print-col-item">{educationLabel}</td>
            <td className="suit-print-col-select">{selectedLabel(EDUCATION, person.scores?.education ?? 0)}</td>
            <td className="suit-print-col-score">{person.scores?.education || '—'}</td>
          </tr>
          {skillRows.map((label, index) => (
            <tr key={label}>
              {index === 0 && (
                <td rowSpan={skillRows.length} className="suit-print-col-group">
                  숙련도<br />20점
                </td>
              )}
              <td className="suit-print-col-item">{label}</td>
              <td className="suit-print-col-select">{person.scores?.skills[index] ?? '—'}</td>
              <td className="suit-print-col-score">{person.scores?.skills[index] || '—'}</td>
            </tr>
          ))}
          <tr>
            <td className="suit-print-col-group">경력<br />25점</td>
            <td className="suit-print-col-item">근무기간</td>
            <td className="suit-print-col-select">{selectedLabel(CAREER, person.scores?.career ?? 0)}</td>
            <td className="suit-print-col-score">{person.scores?.career || '—'}</td>
          </tr>
          <tr>
            <td className="suit-print-col-group">평가구분<br />10점</td>
            <td className="suit-print-col-item">{evalExamItemLabel(person.evalType)}</td>
            <td className="suit-print-col-select">
              {person.scores?.evalExam != null && person.scores.evalExam > 0
                ? `${person.scores.evalExam}점 / ${EVAL_EXAM_MAX}문항`
                : '—'}
            </td>
            <td className="suit-print-col-score">{person.scores?.evalExam || '—'}</td>
          </tr>
        </tbody>
      </table>
      <p className="suitability-one-total">합계 {total ?? '—'} / {SCORE_TOTAL_MAX}점 · 합격 기준 {passLine}점</p>
    </article>
  )
}

/** 출력 탭에서 저장된 적격성평가서 데이터만으로 A4 한 장을 그린다. 결재 서명은 저장되지 않아 비워 둔다. */
export function SuitabilityLedgerPrintPage({
  row,
  store,
}: {
  row: QualificationLedgerRow
  store: SuitabilitySheetPersisted | null
}) {
  const person = personFromQualificationLedgerRow(row, store?.overlays?.[row.id]) as Person
  const formKind = person.evalType
  const total = totalOf(person.scores)
  const statuses = (store?.grantStatusesByPerson?.[row.id] as GrantStepStatus[] | undefined) ?? DEFAULT_GRANT_STATUSES
  const grantSteps = mergeGrantSteps(grantProcedureStepDefs(formKind, total), statuses, (total ?? 0) >= passThreshold(formKind))
  const practical = {
    ...emptyInspectorPracticalState(),
    ...((store?.inspectorPracticalByPerson?.[row.id] ?? {}) as Partial<Record<InspectorPracticalItemId, InspectorPracticalItemState>>),
  }
  return (
    <SuitabilityPrintPage
      person={person}
      formKind={formKind}
      approvalSigns={{}}
      approvalNames={{}}
      inspectorPracticalItems={practical}
      grantSteps={grantSteps}
    />
  )
}
