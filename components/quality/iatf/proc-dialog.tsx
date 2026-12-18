'use client'

import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { BookOpenCheck, ListChecks, Plus, Sparkles, Tag as TagIcon, Trash2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CL, CLM } from '@/lib/iatf/data'
import { uid, type Proc } from '@/lib/iatf/model'
import { cn } from '@/lib/utils'
import { useIatf } from './store'
import { BTN, BTN_PRIMARY, Field, INPUT } from './ui'
import { FilterSelect } from '@/components/shared/list-filters'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'

const GROUPS = [
  { id: 'COP', label: 'COP', hint: '고객지향' },
  { id: 'SP', label: 'SP', hint: '지원' },
  { id: 'MP', label: 'MP', hint: '경영' },
] as const

/** 개정 절차서 등록 · 수정 창 */
export function ProcDialog({ proc, onClose }: { proc: Proc | null; onClose: () => void }) {
  const { S, commit } = useIatf()
  const [p, setP] = useState<Proc>(() => (proc ? JSON.parse(JSON.stringify(proc)) : { id: '', no: '', name: '', grp: 'COP', dept: S.settings.depts[0] ?? '', cls: [], items: [], note: '' }))
  const [pick, setPick] = useState(CL[0][0])
  const update = (patch: Partial<Proc>) => setP((current) => ({ ...current, ...patch }))
  const preview = p.cls.filter((x) => CLM[x] && !p.items.some((i) => i.cl === x)).flatMap((x) => CLM[x].q.map((q) => ({ cl: x, q })))
  const addClause = () => { if (!p.cls.includes(pick)) update({ cls: [...p.cls, pick].sort((x, y) => x.localeCompare(y, undefined, { numeric: true })) }) }

  function save() {
    if (!p.name.trim()) { toast.error('절차서명을 입력하세요'); return }
    const next = { ...p, name: p.name.trim(), no: p.no.trim(), dept: p.dept.trim(), items: p.items.filter((i) => i.q.trim()) }
    commit((state) => {
      if (proc) Object.assign(state.procs.find((x) => x.id === proc.id) ?? {}, next)
      else state.procs.push({ ...next, id: uid() })
    }, true)
    toast.success('절차서가 저장되었습니다')
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="flex max-h-[92dvh] w-[min(96vw,48rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-none">
        <DialogHeader className="flex-row items-center gap-3 border-b px-6 py-4 text-left">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm">
            <BookOpenCheck className="size-5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-[17px] font-bold tracking-tight">{proc ? '절차서 수정' : '절차서 등록'}</DialogTitle>
            <DialogDescription className="mt-0.5 text-xs">관련 IATF 조항을 고르면 그 조항의 표준 점검질문이 체크시트에 자동으로 들어갑니다.</DialogDescription>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-muted/30 px-6 py-5">
          <Section icon={BookOpenCheck} title="기본 정보">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="문서번호"><input value={p.no} placeholder="WR-PR-0000" onChange={(event) => update({ no: event.target.value })} className={cn(INPUT, 'font-mono')} /></Field>
              <Field label="절차서명"><input value={p.name} placeholder="예: 4M 변경관리" onChange={(event) => update({ name: event.target.value })} className={INPUT} /></Field>
              <Field label="구분">
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                  {GROUPS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => update({ grp: g.id })}
                      className={cn('rounded-md py-1 text-sm font-semibold transition', p.grp === g.id ? 'bg-background text-blue-700 shadow-sm dark:text-blue-300' : 'text-muted-foreground hover:text-foreground')}
                    >
                      {g.label} <span className="text-[11px] font-medium opacity-70">{g.hint}</span>
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="주관부서" hint="여러 부서: 영업/품질">
                <SearchableCombobox appearance="form" configName="iatf-depts" options={S.settings.depts} listAll clearable value={p.dept} onChange={(dept) => update({ dept })} onCreate={async (name) => name} createDescription="이 프로세스의 부서 이름으로 넣습니다." placeholder="부서 선택" />
              </Field>
            </div>
            <Field label="비고" className="mt-3.5"><input value={p.note} onChange={(event) => update({ note: event.target.value })} className={INPUT} /></Field>
          </Section>

          <Section icon={TagIcon} title="관련 IATF 16949 조항" count={p.cls.length}>
            {p.cls.length ? (
              <div className="flex flex-wrap gap-1.5">
                {p.cls.map((x, i) => (
                  <span key={x} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-100 bg-blue-50 py-1 pl-2.5 pr-1 text-[13px] text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
                    <b className="font-mono">{x}</b>
                    <span className="max-w-[14rem] truncate text-blue-700/80 dark:text-blue-300/80">{CLM[x]?.t}</span>
                    <button type="button" aria-label={`${x} 빼기`} className="flex size-5 items-center justify-center rounded text-blue-400 hover:bg-red-100 hover:text-red-600" onClick={() => update({ cls: p.cls.filter((_, j) => j !== i) })}>
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : <p className="rounded-lg border border-dashed px-3 py-2.5 text-[13px] text-muted-foreground">아직 연결된 조항이 없습니다. 아래에서 골라 추가하세요.</p>}
            <div className="mt-3 flex gap-2">
              <div className="min-w-0 flex-1">
                <FilterSelect
                  compact
                  search
                  label="조항"
                  className={cn(INPUT, 'w-full gap-1')}
                  value={pick}
                  options={CL.map((c) => c[0])}
                  format={(cl) => [cl, CL.find((c) => c[0] === cl)?.[1]].filter(Boolean).join('  ')}
                  disabledOption={(cl) => p.cls.includes(cl)}
                  onChange={setPick}
                />
              </div>
              <button type="button" className={BTN} onClick={addClause} disabled={p.cls.includes(pick)}><Plus className="size-4" />조항 추가</button>
            </div>
          </Section>

          <Section icon={ListChecks} title="절차서 고유 점검항목" count={p.items.length}>
            {p.items.length > 0 && (
              <div className="flex flex-col gap-2">
                {p.items.map((item, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-center text-xs font-bold text-muted-foreground">{i + 1}</span>
                    <input value={item.q} placeholder="점검 질문" autoFocus={!item.q} onChange={(event) => update({ items: p.items.map((x, j) => (j === i ? { ...x, q: event.target.value } : x)) })} className={cn(INPUT, 'flex-1')} />
                    <FilterSelect
                      compact
                      label="조항"
                      className={cn(INPUT, 'w-28 gap-1 font-mono text-[13px]')}
                      value={item.cl}
                      options={['', ...new Set([...p.cls, item.cl].filter(Boolean))]}
                      format={(cl) => cl || '조항 없음'}
                      onChange={(cl) => update({ items: p.items.map((x, j) => (j === i ? { ...x, cl } : x)) })}
                    />
                    <button type="button" aria-label={`${i + 1}번 항목 빼기`} className="flex size-9 shrink-0 items-center justify-center text-red-500 transition hover:scale-110 hover:text-red-700" onClick={() => update({ items: p.items.filter((_, j) => j !== i) })}>
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => update({ items: [...p.items, { q: '', cl: p.cls[0] || '' }] })}
              className={cn('flex w-full items-center justify-center gap-1 rounded-lg border border-dashed py-2 text-[13px] font-semibold text-blue-600 transition hover:border-blue-300 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10', p.items.length > 0 && 'mt-2.5')}
            >
              <Plus className="size-4" />점검항목 추가
            </button>
          </Section>

          <Section icon={Sparkles} title="자동 추가될 IATF 표준질문" count={preview.length}>
            {preview.length ? (
              <ul className="max-h-44 space-y-1.5 overflow-auto">
                {preview.map((x) => (
                  <li key={`${x.cl}-${x.q}`} className="flex gap-2 text-[13px] leading-relaxed">
                    <span className="mt-0.5 h-fit shrink-0 rounded bg-amber-50 px-1.5 font-mono text-[11px] font-bold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">{x.cl}</span>
                    <span className="text-foreground/80">{x.q}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[13px] text-muted-foreground">{p.cls.length ? '없음 — 연결한 조항을 고유 점검항목이 모두 다루고 있습니다.' : '조항을 연결하면 여기에 표준질문이 보입니다.'}</p>}
          </Section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t bg-background px-6 py-3.5">
          <button type="button" className={cn(BTN, 'px-5')} onClick={onClose}>취소</button>
          <button type="button" className={cn(BTN, BTN_PRIMARY, 'px-5')} onClick={save}>저장</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Section({ icon: Icon, title, count, children }: { icon: typeof Plus; title: string; count?: number; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4 shadow-xs">
      <h3 className="mb-3 flex items-center gap-1.5 text-[13px] font-bold">
        <Icon className="size-4 text-muted-foreground" />
        {title}
        {count != null && <span className="rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground tabular-nums">{count}</span>}
      </h3>
      {children}
    </section>
  )
}
