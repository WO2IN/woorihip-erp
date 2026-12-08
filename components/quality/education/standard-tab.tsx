'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, BadgeCheck, Clock, Gavel, HardHat, Loader2, Pencil, Plus, Scale, ShieldAlert, Trash2, Users, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { apiRequest, JSON_HEADERS } from '@/lib/auth-client'
import { DEFAULT_EDU_STANDARD, type EduStandard, type StdValue } from '@/lib/education-standard'
import { cn } from '@/lib/utils'

type SectionKey = 'legal' | 'safety' | 'duty' | 'serious'

/**
 * 법정기준 탭. 내용은 DB(settings 'edu-standard')에서 읽고, 편집 권한이 있으면 섹션마다 [수정]으로 그 섹션의 칸 · 줄을 고친다 (한 번에 한 섹션).
 * 노란 표시(확인 필요)는 칸마다 ⚠ 단추로 켜고 끈다.
 */
export function StandardTab({ editable }: { editable: boolean }) {
  const [data, setData] = useState<EduStandard | null>(null)
  const [draft, setDraft] = useState<EduStandard | null>(null)
  /** 지금 고치는 섹션 (한 번에 하나) */
  const [section, setSection] = useState<SectionKey | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let stop = false
    fetch('/api/education/standard', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => { if (!stop) setData(body?.data ?? DEFAULT_EDU_STANDARD) })
      .catch(() => { if (!stop) setData(DEFAULT_EDU_STANDARD) })
    return () => { stop = true }
  }, [])

  if (!data) return <div className="rounded-2xl border bg-card py-16 text-center text-sm text-muted-foreground shadow-sm">불러오는 중…</div>

  const view = draft ?? data
  const eLegal = section === 'legal'
  const eSafety = section === 'safety'
  const eDuty = section === 'duty'
  const eSerious = section === 'serious'
  const start = (key: SectionKey) => { setDraft(structuredClone(data)); setSection(key) }
  const cancel = () => { setDraft(null); setSection(null) }
  /** 섹션 제목 오른쪽 단추: 수정 / (고치는 중이면) 취소 · 저장 */
  const actions = (key: SectionKey) => !editable ? null : section === key ? (
    <div className="flex gap-1.5">
      <Button type="button" variant="outline" size="sm" className="h-8" disabled={saving} onClick={cancel}>취소</Button>
      <Button type="button" size="sm" className="h-8 font-bold" disabled={saving} onClick={() => void save()}>
        {saving && <Loader2 className="size-3.5 animate-spin" />}저장
      </Button>
    </div>
  ) : (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={section !== null}
      onClick={() => start(key)}
      className="h-8 gap-1.5 border-blue-200 bg-blue-50 font-semibold text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
    >
      <Pencil className="size-3.5" />수정
    </Button>
  )
  /** 수정본을 복사해 고친다 */
  const edit = (change: (next: EduStandard) => void) => setDraft((prev) => {
    const next = structuredClone(prev ?? data)
    change(next)
    return next
  })

  const save = async () => {
    if (!draft) return
    setSaving(true)
    try {
      const { data: saved } = await apiRequest<{ data: EduStandard }>('/api/education/standard', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(draft) }, '저장하지 못했습니다.')
      setData(saved)
      setDraft(null)
      setSection(null)
      toast.success('법정기준을 저장했습니다.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Section action={actions('legal')} icon={Scale} tone="bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" title="6대 법정의무교육" source="첨부: 법정교육시간 시트">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {view.legal.map((item, index) => (
            <article key={index} className="relative flex flex-col gap-3 rounded-xl border p-4">
              {eLegal && <RemoveButton className="absolute right-2 top-2" onClick={() => edit((next) => { next.legal.splice(index, 1) })} />}
              <div className={cn(eLegal && 'pr-8')}>
                <Text editing={eLegal} value={item.name} onChange={(text) => edit((next) => { next.legal[index].name = text })} className="text-base font-extrabold" placeholder="교육명" />
                <p className="mt-1 flex items-center gap-1 text-[13px] text-muted-foreground">
                  <Gavel className="size-3.5 shrink-0" />
                  <Text editing={eLegal} value={item.law} onChange={(text) => edit((next) => { next.legal[index].law = text })} placeholder="근거법령" />
                </p>
              </div>
              <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted-foreground">대상</dt>
                <dd><Text editing={eLegal} value={item.target} onChange={(text) => edit((next) => { next.legal[index].target = text })} className="font-medium" /></dd>
                <dt className="text-muted-foreground">횟수</dt>
                <dd><Text editing={eLegal} value={item.cycle} onChange={(text) => edit((next) => { next.legal[index].cycle = text })} className="font-medium" /></dd>
                <dt className="text-muted-foreground">법정시간</dt>
                <dd><Val editing={eLegal} value={item.time} onChange={(value) => edit((next) => { next.legal[index].time = value })} className="font-bold text-blue-700 dark:text-blue-300" /></dd>
                <dt className="text-muted-foreground">과태료</dt>
                <dd><Val editing={eLegal} value={item.fine} onChange={(value) => edit((next) => { next.legal[index].fine = value })} className="font-bold text-rose-600 dark:text-rose-300" /></dd>
              </dl>
              <div className="mt-auto border-t pt-2.5 text-[13px] text-muted-foreground">
                <Val editing={eLegal} value={item.note} onChange={(value) => edit((next) => { next.legal[index].note = value })} placeholder="비고" />
              </div>
            </article>
          ))}
          {eLegal && (
            <AddButton label="교육 추가" className="min-h-40" onClick={() => edit((next) => { next.legal.push({ name: '', target: '', law: '', cycle: '', time: { text: '' }, fine: { text: '' }, note: { text: '' } }) })} />
          )}
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Section action={actions('safety')} icon={HardHat} tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" title="근로자 안전보건교육" source="첨부: 안전보건교육 시트">
          <div className="flex flex-col gap-3">
            {view.safety.map((group, groupIndex) => (
              <div key={groupIndex} className="overflow-hidden rounded-xl border">
                <div className="flex items-center gap-2 bg-muted/50 px-4 py-2 text-[13px] font-bold text-muted-foreground">
                  <Text editing={eSafety} value={group.group} onChange={(text) => edit((next) => { next.safety[groupIndex].group = text })} placeholder="구분" />
                  {eSafety && <RemoveButton className="ml-auto" label="구분 삭제" onClick={() => edit((next) => { next.safety.splice(groupIndex, 1) })} />}
                </div>
                {group.rows.map((row, rowIndex) => (
                  <div key={rowIndex} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <Users className="size-3.5 shrink-0 text-muted-foreground" />
                      <Text editing={eSafety} value={row.target} onChange={(text) => edit((next) => { next.safety[groupIndex].rows[rowIndex].target = text })} placeholder="교육대상" />
                    </span>
                    {(eSafety || row.note) && (
                      <Text editing={eSafety} value={row.note} onChange={(text) => edit((next) => { next.safety[groupIndex].rows[rowIndex].note = text })} className="text-[13px] text-muted-foreground" placeholder="특이사항" />
                    )}
                    <span className="ml-auto flex items-center gap-1">
                      {eSafety
                        ? <Text editing value={row.time} onChange={(text) => edit((next) => { next.safety[groupIndex].rows[rowIndex].time = text })} placeholder="교육시간" className="w-36" />
                        : <Hours className="w-36">{row.time}</Hours>}
                      {eSafety && <RemoveButton onClick={() => edit((next) => { next.safety[groupIndex].rows.splice(rowIndex, 1) })} />}
                    </span>
                  </div>
                ))}
                {eSafety && <AddButton label="줄 추가" flat onClick={() => edit((next) => { next.safety[groupIndex].rows.push({ target: '', time: '', note: '' }) })} />}
              </div>
            ))}
            {eSafety && <AddButton label="구분 추가" onClick={() => edit((next) => { next.safety.push({ group: '', rows: [{ target: '', time: '', note: '' }] }) })} />}
          </div>
        </Section>

        <div className="flex flex-col gap-4">
          <Section action={actions('duty')} icon={BadgeCheck} tone="bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" title="직무교육 (선임자, 2년 주기)" source="첨부: 중대재해교육 시트">
            <div className="overflow-hidden rounded-xl border">
              <div className={cn('grid gap-3 bg-muted/50 px-4 py-2 text-[13px] font-bold text-muted-foreground', dutyCols(eDuty))}>
                <span>교육대상</span><span className="text-center">신규</span><span className="text-center">보수</span>{eDuty && <span />}
              </div>
              {view.duty.map((row, index) => (
                <div key={index} className="border-t px-4 py-2.5">
                  <div className={cn('grid items-center gap-3', dutyCols(eDuty))}>
                    <Text editing={eDuty} value={row.target} onChange={(text) => edit((next) => { next.duty[index].target = text })} className="text-sm font-semibold" placeholder="교육대상" />
                    <span className="text-center">{eDuty ? <Text editing value={row.first} onChange={(text) => edit((next) => { next.duty[index].first = text })} /> : <Hours className="w-24">{row.first}</Hours>}</span>
                    <span className="text-center">{eDuty ? <Text editing value={row.refresh} onChange={(text) => edit((next) => { next.duty[index].refresh = text })} /> : <Hours tone="violet" className="w-24">{row.refresh}</Hours>}</span>
                    {eDuty && <RemoveButton onClick={() => edit((next) => { next.duty.splice(index, 1) })} />}
                  </div>
                  {(eDuty || row.note.text) && (
                    <div className="mt-1.5 text-[13px] text-muted-foreground">
                      <Val editing={eDuty} value={row.note} onChange={(value) => edit((next) => { next.duty[index].note = value })} placeholder="비고" />
                    </div>
                  )}
                </div>
              ))}
              {eDuty && <AddButton label="줄 추가" flat onClick={() => edit((next) => { next.duty.push({ target: '', first: '', refresh: '', note: { text: '' } }) })} />}
            </div>
            <div className="mt-2 text-[13px] text-muted-foreground">
              <Text editing={eDuty} value={view.dutyFoot} onChange={(text) => edit((next) => { next.dutyFoot = text })} placeholder="아래 설명" />
            </div>
          </Section>

          <Section action={actions('serious')} icon={ShieldAlert} tone="bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" title="중대재해처벌법 관련" source="첨부: 중대재해교육(2) 시트" className="flex-1">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              {view.serious.map((item, index) => (
                <article key={index} className="relative flex flex-col gap-2.5 rounded-xl border p-4">
                  {eSerious && <RemoveButton className="absolute right-2 top-2" onClick={() => edit((next) => { next.serious.splice(index, 1) })} />}
                  <Text editing={eSerious} value={item.name} onChange={(text) => edit((next) => { next.serious[index].name = text })} className={cn('text-[15px] font-extrabold', eSerious && 'pr-8')} placeholder="교육명" />
                  {eSerious
                    ? <Text editing value={item.time} onChange={(text) => edit((next) => { next.serious[index].time = text })} placeholder="시간" />
                    : <Hours>{item.time}</Hours>}
                  <dl className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 text-sm">
                    <dt className="text-muted-foreground">대상</dt>
                    <dd><Text editing={eSerious} value={item.target} onChange={(text) => edit((next) => { next.serious[index].target = text })} className="font-medium" /></dd>
                    <dt className="text-muted-foreground">주기</dt>
                    <dd><Text editing={eSerious} value={item.cycle} onChange={(text) => edit((next) => { next.serious[index].cycle = text })} className="font-medium" /></dd>
                    <dt className="text-muted-foreground">근거</dt>
                    <dd><Text editing={eSerious} value={item.basis} onChange={(text) => edit((next) => { next.serious[index].basis = text })} className="font-medium" /></dd>
                  </dl>
                </article>
              ))}
              {eSerious && <AddButton label="교육 추가" className="min-h-32" onClick={() => edit((next) => { next.serious.push({ name: '', target: '', cycle: '', time: '', basis: '' }) })} />}
            </div>
          </Section>
        </div>
      </div>
    </div>
  )
}

const dutyCols = (editing: boolean) => (editing ? 'grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_1.75rem]' : 'grid-cols-[minmax(0,1fr)_6.5rem_6.5rem]')
const INPUT = 'h-8 w-full min-w-0 rounded-md border bg-background px-2 text-sm font-normal text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20'

/** 보기: 글자 / 수정: 입력칸 */
function Text({ editing, value, onChange, className, placeholder }: { editing: boolean; value: string; onChange: (text: string) => void; className?: string; placeholder?: string }) {
  if (!editing) return <span className={className}>{value}</span>
  return <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={cn(INPUT, className)} />
}

/** 확인 필요 표시가 있을 수 있는 값. 수정 때는 입력칸 + ⚠ 단추 */
function Val({ editing, value, onChange, className, placeholder }: { editing: boolean; value: StdValue; onChange: (value: StdValue) => void; className?: string; placeholder?: string }) {
  if (editing) {
    return (
      <span className="flex items-center gap-1">
        <input value={value.text} onChange={(event) => onChange({ ...value, text: event.target.value })} placeholder={placeholder} className={cn(INPUT, value.check && 'border-amber-300 bg-amber-50 dark:bg-amber-500/10')} />
        <button
          type="button"
          title="확인 필요 표시"
          aria-label="확인 필요 표시"
          aria-pressed={!!value.check}
          onClick={() => onChange(value.check ? { text: value.text } : { ...value, check: true })}
          className={cn('flex size-8 shrink-0 items-center justify-center rounded-md border', value.check ? 'border-amber-300 bg-amber-100 text-amber-700' : 'text-muted-foreground hover:bg-muted')}
        >
          <AlertTriangle className="size-3.5" />
        </button>
      </span>
    )
  }
  if (!value.check) return <span className={className}>{value.text}</span>
  return (
    <span className="inline-flex items-start gap-1 rounded-md bg-amber-50 px-2 py-1 text-[13px] font-medium leading-snug text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30">
      <AlertTriangle className="mt-0.5 size-3 shrink-0" />{value.text}
    </span>
  )
}

function RemoveButton({ onClick, className, label = '삭제' }: { onClick: () => void; className?: string; label?: string }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} className={cn('flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-rose-50 hover:text-rose-600', className)}>
      <Trash2 className="size-3.5" />
    </button>
  )
}

function AddButton({ label, onClick, className, flat }: { label: string; onClick: () => void; className?: string; flat?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center justify-center gap-1 text-sm font-semibold text-muted-foreground transition-colors hover:bg-primary/5 hover:text-primary',
        flat ? 'w-full border-t py-2' : 'rounded-xl border-2 border-dashed py-3 hover:border-primary/50',
        className,
      )}
    >
      <Plus className="size-4" />{label}
    </button>
  )
}

function Section({ icon: Icon, tone, title, source, action, className, children }: { icon: LucideIcon; tone: string; title: string; source: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn('flex flex-col rounded-2xl border bg-card p-5 shadow-sm', className)}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className={cn('flex size-9 items-center justify-center rounded-xl', tone)}><Icon className="size-[18px]" /></span>
        <h2 className="text-base font-extrabold">{title}</h2>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">{source}</span>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  )
}

function Hours({ children, tone = 'blue', className }: { children: React.ReactNode; tone?: 'blue' | 'violet'; className?: string }) {
  return (
    <span className={cn(
      'inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1 text-sm font-bold tabular-nums',
      className,
      tone === 'blue' ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' : 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    )}>
      <Clock className="size-3.5" />{children}
    </span>
  )
}
