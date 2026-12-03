'use client'

import { Fragment, useMemo, useState } from 'react'
import { Download, Eye, FileText, Info, Search } from 'lucide-react'
import { CL } from '@/lib/iatf/data'
import type { Proc } from '@/lib/iatf/model'
import { cn } from '@/lib/utils'
import { canPreview, fileUrl, PreviewDialog, sizeText } from './proc-file'
import { useIatf } from './store'
import { Chip, Empty, INPUT } from './ui'

/** IATF 16949 장(章) 이름: 조항 번호 앞자리 */
const CHAPTERS: [string, string][] = [['4', '조직상황'], ['5', '리더십'], ['6', '기획'], ['7', '지원'], ['8', '운용'], ['9', '성과평가'], ['10', '개선']]
const chapterOf = (no: string) => no.split('.')[0]
const CHAPTER_NAME = Object.fromEntries(CHAPTERS)

/** 화면 높이에 맞춘 칸. 이 안에서만 스크롤해서 페이지가 길어지지 않는다. */
const PANE_HEIGHT = 'h-[calc(100dvh-21rem)] min-h-[26rem]'

/** 장 구분 막대 + 상태(전체/미연결) 구분 막대 + 검색: 조항 라이브러리와 매트릭스가 같이 쓴다. */
function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (value: T) => void; options: { id: T; label: React.ReactNode }[] }) {
  return (
    <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1" role="tablist">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-semibold transition',
            value === option.id ? 'bg-background text-blue-700 shadow-sm dark:text-blue-300' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function ClauseFilter({ chapter, onChapter, q, onQ, unlinkedOnly, onUnlinkedOnly, unlinkedCount, extra }: {
  chapter: string
  onChapter: (value: string) => void
  q: string
  onQ: (value: string) => void
  unlinkedOnly: boolean
  onUnlinkedOnly: (value: boolean) => void
  unlinkedCount: number
  extra?: React.ReactNode
}) {
  const count = (no: string) => CL.filter(([clause]) => !no || chapterOf(clause) === no).length
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 shadow-xs">
      <Segmented
        value={chapter}
        onChange={onChapter}
        options={[
          { id: '', label: <>전체 <small className="text-xs font-medium tabular-nums opacity-60">{count('')}</small></> },
          ...CHAPTERS.map(([no, name]) => ({ id: no, label: <>{no}장 {name} <small className="text-xs font-medium tabular-nums opacity-60">{count(no)}</small></> })),
        ]}
      />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(event) => onQ(event.target.value)}
            placeholder="조항 번호 · 제목 · 질문 검색"
            className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-[15px] text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-blue-500/20"
          />
        </div>
        <Segmented
          value={unlinkedOnly ? 'unlinked' : 'all'}
          onChange={(value) => onUnlinkedOnly(value === 'unlinked')}
          options={[
            { id: 'all', label: '전체 조항' },
            { id: 'unlinked', label: <>미연결 <b className={cn('rounded-full px-1.5 text-xs tabular-nums', unlinkedCount ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300')}>{unlinkedCount}</b></> },
          ]}
        />
        {extra}
      </div>
    </div>
  )
}

function useClauseFilter() {
  const { S } = useIatf()
  const [chapter, setChapter] = useState('')
  const [q, setQ] = useState('')
  const [unlinkedOnly, setUnlinkedOnly] = useState(false)
  // 연결 = 절차서에 조항이 걸려 있거나, 점검항목에 그 조항이 들어 있음
  const linkedBy = useMemo(() => new Map(CL.map(([no]) => [no, S.procs.filter((p) => p.cls.includes(no) || p.items.some((i) => i.cl === no))])), [S.procs])
  const unlinkedCount = CL.filter(([no]) => !linkedBy.get(no)?.length).length
  const keyword = q.trim().toLowerCase()
  const rows = CL.filter(([no, title, questions]) => (
    (!chapter || chapterOf(no) === chapter)
    && (!unlinkedOnly || !linkedBy.get(no)?.length)
    && (!keyword || `${no} ${title} ${questions.join(' ')}`.toLowerCase().includes(keyword))
  ))
  return { chapter, setChapter, q, setQ, unlinkedOnly, setUnlinkedOnly, unlinkedCount, linkedBy, rows }
}

/* ===== IATF 16949 조항 라이브러리: 왼쪽 목록 + 오른쪽 상세 ===== */
export function ClauseLibrary() {
  const { S } = useIatf()
  const f = useClauseFilter()
  const [picked, setPicked] = useState(CL[0][0])
  const [previewing, setPreviewing] = useState<Proc | null>(null)
  const current = f.rows.find(([no]) => no === picked) ?? f.rows[0]
  const [curNo, curTitle, curQuestions] = current ?? ['', '', [] as string[]]
  const linkedProcs = f.linkedBy.get(curNo) ?? []
  return (
    <div className="flex flex-col gap-3">
      <ClauseFilter
        chapter={f.chapter} onChapter={f.setChapter} q={f.q} onQ={f.setQ}
        unlinkedOnly={f.unlinkedOnly} onUnlinkedOnly={f.setUnlinkedOnly} unlinkedCount={f.unlinkedCount}
        extra={(
          <span className="ml-auto inline-flex items-center gap-1.5 text-[13px] text-muted-foreground" title="질문은 IATF 16949:2016 요구사항의 취지를 내부심사 점검 질문으로 재구성한 것입니다. 규격 원문 대조는 보유 규격서로 확인하세요.">
            <Info className="size-3.5" /> 질문은 요구사항 취지를 재구성한 것 (원문은 규격서 확인)
          </span>
        )}
      />
      {f.rows.length === 0 ? (
        <div className="rounded-2xl border bg-card"><Empty>조건에 맞는 조항이 없습니다.</Empty></div>
      ) : (
        // 상세 칸은 내용만큼 아래로 늘어나고(스크롤 없음), 목록 칸은 그 높이에 맞춘다. 목록이 더 길면 목록만 스크롤된다.
        <div className="grid gap-3 lg:min-h-[calc(100dvh-20rem)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          <div className="relative">
          <div className="max-h-[28rem] overflow-y-auto rounded-2xl border bg-card p-1.5 shadow-xs lg:absolute lg:inset-0 lg:max-h-none">
            {f.rows.map(([no, title]) => {
              const linked = f.linkedBy.get(no)?.length ?? 0
              const active = no === curNo
              return (
                <button
                  key={no}
                  type="button"
                  onClick={() => setPicked(no)}
                  className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition', active ? 'bg-blue-50 dark:bg-blue-500/15' : 'hover:bg-muted/60')}
                >
                  <span className={cn('w-[5.4rem] shrink-0 font-mono text-sm font-bold tabular-nums', active ? 'text-blue-700 dark:text-blue-300' : 'text-foreground')}>{no}</span>
                  <span className={cn('min-w-0 flex-1 truncate text-[15px]', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{title}</span>
                  <span
                    className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums', linked ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300')}
                    title={linked ? `연결 절차서 ${linked}개` : '연결된 절차서 없음'}
                  >
                    {linked || '미연결'}
                  </span>
                </button>
              )
            })}
          </div>
          </div>
          <div className="rounded-2xl border bg-card p-6 shadow-xs">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-mono text-3xl font-extrabold tabular-nums text-blue-700 dark:text-blue-300">{curNo}</span>
              <h3 className="text-2xl font-bold">{curTitle}</h3>
              <Chip>{chapterOf(curNo)}장 {CHAPTER_NAME[chapterOf(curNo)]}</Chip>
            </div>
            <div className="mt-6 text-sm font-bold text-muted-foreground">표준 점검 질문 {curQuestions.length}개</div>
            <ol className="mt-2 flex flex-col gap-2">
              {curQuestions.map((question, index) => (
                <li key={question} className="flex gap-3 rounded-xl bg-muted/40 px-4 py-3.5 text-base leading-relaxed">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-blue-600 text-xs font-bold text-white">{index + 1}</span>
                  <span>{question}</span>
                </li>
              ))}
            </ol>
            <div className="mt-8 text-sm font-bold text-muted-foreground">연결 절차서 {linkedProcs.length}개</div>
            {linkedProcs.length === 0 ? (
              <div className="mt-2"><Chip tone="warn">미연결 — 심사 누락 위험, 절차서에 조항을 연결하세요</Chip></div>
            ) : (
              <div className="mt-2 grid gap-2 xl:grid-cols-2">
                {linkedProcs.map((p) => {
                  const file = p.file
                  const items = p.items.filter((i) => i.cl === curNo)
                  const viewable = !!file && canPreview(file.name)
                  return (
                    <div key={p.id} className="flex flex-col gap-2 rounded-xl border bg-card p-3.5">
                      <div className="flex items-start gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"><FileText className="size-[18px]" /></span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-base font-bold" title={p.name}>{p.name}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
                            <span className="font-mono">{p.no || '문서번호 미등록'}</span><span>·</span><span>{p.dept}</span><span>·</span>
                            <span>{p.cls.includes(curNo) ? '조항 연결' : '점검항목에만'}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {file ? (
                          <>
                            <button type="button" disabled={!viewable} onClick={() => setPreviewing(p)} title={viewable ? file.name : '.ppt(예전 형식)은 미리보기를 할 수 없습니다'} className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-40 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                              <Eye className="size-4" />미리보기
                            </button>
                            <a href={fileUrl(file, true)} title={`${file.name} (${sizeText(file.size)})`} className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border bg-background px-3.5 text-sm font-semibold transition hover:bg-muted">
                              <Download className="size-4" />다운로드
                            </a>
                          </>
                        ) : (
                          <span className="text-sm text-muted-foreground">첨부된 절차서 파일이 없습니다 (개정 절차서 &gt; 사내 절차서에서 첨부)</span>
                        )}
                      </div>
                      {file && <div className="truncate text-xs text-muted-foreground" title={file.name}>{file.name} · {sizeText(file.size)}</div>}
                      {items.length > 0 && (
                        <ul className="mt-1 flex flex-col gap-1.5 border-t pt-2.5 text-sm text-muted-foreground">
                          {items.map((i) => <li key={i.q} className="flex gap-1.5"><span>·</span><span>{i.q}</span></li>)}
                        </ul>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
      {previewing?.file && <PreviewDialog file={previewing.file} onClose={() => setPreviewing(null)} />}
    </div>
  )
}

/* ===== 조항-절차서 매트릭스: 점으로 보는 연결표 ===== */
export function ClauseMatrix() {
  const { S } = useIatf()
  const f = useClauseFilter()
  return (
    <div className="flex flex-col gap-3">
      <ClauseFilter
        chapter={f.chapter} onChapter={f.setChapter} q={f.q} onQ={f.setQ}
        unlinkedOnly={f.unlinkedOnly} onUnlinkedOnly={f.setUnlinkedOnly} unlinkedCount={f.unlinkedCount}
        extra={(
          <span className="ml-auto inline-flex items-center gap-4 text-[13px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-blue-600" />절차서에 연결(채움)</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-dashed border-blue-400" />점검항목에만 있음(점선)</span>
            <span className="inline-flex items-center gap-1.5"><span className="rounded bg-red-100 px-1 font-bold text-red-600 dark:bg-red-500/20">미연결</span>연결된 절차서 없음</span>
          </span>
        )}
      />
      {f.rows.length === 0 ? (
        <div className="rounded-2xl border bg-card"><Empty>조건에 맞는 조항이 없습니다.</Empty></div>
      ) : (
        <div className="h-[calc(100dvh-14rem)] min-h-[34rem] overflow-auto rounded-2xl border bg-card shadow-xs">
          {f.rows.map(([no, title], index) => {
            const direct = S.procs.filter((p) => p.cls.includes(no))
            const itemOnly = S.procs.filter((p) => !p.cls.includes(no) && p.items.some((i) => i.cl === no))
            const newChapter = !f.chapter && (index === 0 || chapterOf(f.rows[index - 1][0]) !== chapterOf(no))
            return (
              <Fragment key={no}>
                {newChapter && (
                  <div className="sticky top-0 z-10 border-b bg-muted px-4 py-1.5 text-[13px] font-bold text-foreground/80">
                    {chapterOf(no)}장 {CHAPTER_NAME[chapterOf(no)]}
                  </div>
                )}
                <div className="grid grid-cols-[18rem_1fr_4.5rem] items-start gap-4 border-b border-border/60 px-4 py-3 hover:bg-muted/40">
                  <div className="text-sm">
                    <b className="mr-2 font-mono tabular-nums">{no}</b>
                    <span className="text-muted-foreground">{title}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {direct.map((p) => (
                      <span key={p.id} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[13px] font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{p.name}</span>
                    ))}
                    {itemOnly.map((p) => (
                      <span key={p.id} title="점검항목에만 있음" className="rounded-full border border-dashed border-blue-400 px-2.5 py-0.5 text-[13px] text-blue-600 dark:text-blue-300">{p.name}</span>
                    ))}
                    {direct.length + itemOnly.length === 0 && <span className="text-[13px] text-muted-foreground/70">연결된 절차서 없음</span>}
                  </div>
                  <div className="text-right">
                    {direct.length + itemOnly.length ? (
                      <span className="text-[13px] font-semibold tabular-nums text-muted-foreground">{direct.length + itemOnly.length}개</span>
                    ) : (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-[12px] font-bold text-red-600 dark:bg-red-500/20">미연결</span>
                    )}
                  </div>
                </div>
              </Fragment>
            )
          })}
        </div>
      )}
    </div>
  )
}
