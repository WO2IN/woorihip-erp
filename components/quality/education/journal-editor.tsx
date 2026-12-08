'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarX2, Check, Flame, ImagePlus, Link2, Link2Off, Loader2, Plus, Scale, ShieldCheck, Trash2, Users, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { SH_KINDS, conductorsOf, edTitle, kindEtcOf, kindsOf, sheetTitle } from '@/components/quality/education/journal-sheet'
import { apiRequest, JSON_HEADERS } from '@/lib/auth-client'
import { EDU_CATEGORIES, type EduCategory, type EduJournal, type EduJournalImage, type EduPlanItem } from '@/lib/education'
import { cn } from '@/lib/utils'

type ShConductor = { name: string; title: string; date: string; place: string }

/** 작성 창이 다루는 값. 원본 교육관리시스템 openJ 와 같다 (출력 양식 ed · rec · sh 칸 모두). */
export type Draft = {
  id?: string
  cat: EduCategory
  /** ed = 교육일지(첨부 양식) · rec = 교육훈련기록부(구) · sh = 안전보건 교육일지(구) */
  form: 'ed' | 'rec' | 'sh'
  no: string
  type: string
  subject: string
  kinds: number[]
  kindEtc: string
  cnt: Record<string, string>
  goal: string
  mats: { g: number; p: number; v: number; e: number; eTxt: string }
  conds: { title: string; name: string; place: string }[]
  special: string
  instType: string
  inst: string
  date: string
  dateEnd: string
  time: string
  hours: string
  target: string
  place: string
  pages: string[]
  images: EduJournalImage[]
  /** 연결한 교육계획 항목 id ('' = 연결 안 함) */
  planId: string
  /** 교육훈련기록부(구) 칸 */
  attend: string
  prep: string
  participants: string
  evalTxt: string
  suggest: string
  /** 안전보건 교육일지(구) 칸. kindEtc · cnt · special 은 첨부 양식과 같이 쓴다 */
  writer: string
  kind: number
  reason: string
  conductors: ShConductor[]
}

const CAT_ICON: Record<EduCategory, LucideIcon> = { general: Users, legal: Scale, safety: ShieldCheck, fire: Flame }
const TYPE_BY_CAT: Record<EduCategory, string> = { general: '일반교육', legal: '법정교육', safety: '안전보건교육', fire: '소방교육' }
/** 교육의 구분 (양식 번호 1~6 순서). 출력 문구는 journal-sheet 의 KIND_LABELS */
const KIND_CARDS = [
  { title: '신규채용시 교육', note: '8시간' },
  { title: '작업내용변경시 교육', note: '2시간 이상' },
  { title: '특별안전보건 교육', note: '16시간 이상' },
  { title: '관리감독자 교육', note: '연간 16시간 이상' },
  { title: '근로자 정기교육', note: '생산직 월 2h·분기 6h / 사무직 월 1h·분기 3h 이상' },
  { title: '기타 교육', note: '' },
]
const FORMS = [
  { id: 'ed', label: '교육일지 (첨부 양식)' },
  { id: 'rec', label: '교육훈련기록부(구)' },
  { id: 'sh', label: '안전보건 교육일지(구)' },
] as const
const CNT_ROWS = [['t', '교육대상자수'], ['d', '교육실시자수'], ['n', '교육미실시자수']] as const
const MAT_ITEMS = [['g', '교안'], ['p', '프로젝터'], ['v', 'VTR'], ['e', '기타']] as const

const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
const padShConductors = (rows: Partial<ShConductor>[] = []) =>
  [0, 1, 2, 3].map((index) => ({ name: rows[index]?.name ?? '', title: rows[index]?.title ?? '', date: rows[index]?.date ?? '', place: rows[index]?.place ?? '' }))
const padConds = (rows: Draft['conds']) => [...rows, ...Array.from({ length: Math.max(0, 3 - rows.length) }, () => ({ title: '', name: '', place: '' }))]

/** 구분(cat)은 작성 창 맨 위 탭에서 고른다 (처음은 목록에서 보던 탭). 교육구분(type)은 새 일지면 구분 이름을 따라간다.
 * 새 일지는 원본과 같은 기본값, 있는 일지(수정·복제)는 예전 양식 칸을 첨부 양식 칸으로 옮겨 채운다. */
export function draftOf(source: EduJournal | null, cat: EduCategory): Draft {
  if (!source) {
    return {
      cat, form: 'ed', no: '', type: TYPE_BY_CAT[cat], subject: '', kinds: cat === 'safety' ? [] : [6], kindEtc: '',
      cnt: {}, goal: '', mats: { g: 0, p: 0, v: 0, e: 0, eTxt: '' }, conds: padConds([{ title: '', name: '', place: '회의실' }]), special: '',
      instType: '사내', inst: '', date: today(), dateEnd: '', time: '', hours: '', target: '', place: '회의실', pages: [''], images: [], planId: '',
      attend: '', prep: '-', participants: '', evalTxt: '', suggest: '', writer: '', kind: 1, reason: '', conductors: padShConductors(),
    }
  }
  const cnt = { ...(source.cnt ?? {}) } as Record<string, string>
  if (!cnt.dT && source.attend) cnt.dT = source.attend
  if (!cnt.nR && source.reason) cnt.nR = source.reason
  const people = source.participants.split(/[,\n]/).map((name) => name.trim()).filter(Boolean)
  return {
    id: source.id,
    cat: source.cat,
    form: source.form === 'rec' || source.form === 'sh' ? source.form : 'ed',
    no: source.no,
    type: source.type,
    subject: source.subject,
    kinds: kindsOf(source),
    kindEtc: kindEtcOf(source),
    cnt,
    goal: source.goal ?? '',
    mats: { g: 0, p: 0, v: 0, e: 0, eTxt: '', ...source.mats },
    conds: padConds(conductorsOf(source).map((row) => ({ title: row.title, name: row.name, place: row.place }))),
    special: source.special || (people.length ? `교육 참가자 : ${people.join(', ')}` : ''),
    instType: source.instType || '사내',
    inst: source.inst,
    date: source.date,
    dateEnd: source.dateEnd,
    time: source.time,
    hours: source.hours == null ? '' : String(source.hours),
    target: source.target,
    place: source.place,
    pages: source.pages.length ? [...source.pages] : [''],
    images: source.images.map((image) => ({ ...image })),
    planId: source.planId ?? '',
    attend: source.attend,
    prep: source.prep,
    participants: source.participants,
    evalTxt: source.evalTxt,
    suggest: source.suggest,
    writer: source.writer ?? '',
    kind: Number(source.kind) || 1,
    reason: source.reason ?? '',
    conductors: padShConductors(source.conductors),
  }
}

/** 원본처럼 긴 변 1000px · JPEG 70% 로 줄여서 올린다. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진을 줄이지 못했습니다.'))), 'image/jpeg', 0.7))
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn('flex flex-col gap-1', className)}>
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 sm:col-span-2">
      <span className="text-xs font-semibold text-muted-foreground">{title}</span>
      {children}
    </div>
  )
}

const CELL_INPUT = 'h-9 w-full min-w-0 rounded-lg border bg-background px-2 text-sm outline-none transition-shadow focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20'

/** 교육일지 작성·수정 창. 열 때만 그린다. 저장하면 onSaved 로 저장된 일지를 돌려준다. */
export function JournalEditor({ initial, onClose, onSaved }: {
  initial: Draft
  onClose: () => void
  onSaved: (journal: EduJournal) => void
}) {
  const [draft, setDraft] = useState<Draft>(initial)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const [plans, setPlans] = useState<EduPlanItem[] | null>(null)
  useEffect(() => {
    let stop = false
    fetch('/api/education/plans', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => { if (!stop) setPlans(Array.isArray(body?.data) ? body.data : []) })
      .catch(() => { if (!stop) setPlans([]) })
    return () => { stop = true }
  }, [])
  // 원본과 같이 교육일자 연도 · 같은 구분의 계획서 항목만 고른다. 구분이나 연도를 바꿔 목록에 없게 되면 연결을 푼다
  const planYear = Number(draft.date.slice(0, 4))
  const planOptions = (plans ?? []).filter((plan) => plan.year === planYear && plan.cat === draft.cat)
  const planId = planOptions.some((plan) => plan.id === draft.planId) ? draft.planId : ''
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }))
  const setCnt = (key: string, value: string) => set({ cnt: { ...draft.cnt, [key]: value } })
  const setCond = (index: number, key: 'title' | 'name' | 'place', value: string) =>
    set({ conds: draft.conds.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)) })
  const setShConductor = (index: number, key: keyof ShConductor, value: string) =>
    set({ conductors: draft.conductors.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)) })
  const setImage = (index: number, patch: Partial<EduJournalImage>) =>
    set({ images: draft.images.map((image, imageIndex) => (imageIndex === index ? { ...image, ...patch } : image)) })
  // 구분 탭을 바꾸면 교육구분·제목도 따라간다. 직접 바꾼 교육구분(예전 일지의 '성희롱' 등)은 그대로 둔다
  const changeCat = (cat: EduCategory) => set({ cat, type: draft.type === TYPE_BY_CAT[draft.cat] || !draft.type ? TYPE_BY_CAT[cat] : draft.type })
  const toggleKind = (kind: number) =>
    set({ kinds: draft.kinds.includes(kind) ? draft.kinds.filter((item) => item !== kind) : [...draft.kinds, kind].sort() })

  const removePage = (index: number) => set({
    pages: draft.pages.filter((_, pageIndex) => pageIndex !== index),
    // 지운 쪽 뒤 사진은 한 쪽씩 당기고, 지운 쪽 사진은 앞 쪽으로
    images: draft.images.map((image) => (image.page >= index && image.page > 0 ? { ...image, page: image.page - 1 } : image)),
  })

  const addPhotos = async (files: FileList | null) => {
    const list = [...(files ?? [])].filter((file) => file.type.startsWith('image/'))
    if (!list.length) return
    setUploading((count) => count + list.length)
    for (const file of list) {
      try {
        const form = new FormData()
        form.append('file', await shrink(file), file.name.replace(/\.[^.]+$/, '') + '.jpg')
        const { fileId } = await apiRequest<{ fileId: string }>('/api/education/journals/photos', { method: 'POST', body: form }, '사진을 올리지 못했습니다.')
        setDraft((prev) => ({ ...prev, images: [...prev.images, { fileId, caption: '', page: prev.pages.length - 1 }] }))
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '사진을 올리지 못했습니다.')
      } finally {
        setUploading((count) => count - 1)
      }
    }
  }

  const save = async () => {
    if (!draft.subject.trim()) return toast.error('교육과목명을 입력하세요.')
    if (!draft.date) return toast.error('교육일자를 입력하세요.')
    setSaving(true)
    try {
      const { data } = await apiRequest<{ data: EduJournal }>('/api/education/journals', {
        method: draft.id ? 'PUT' : 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ ...draft, planId }),
      }, '저장하지 못했습니다.')
      toast.success(draft.id ? '교육일지를 수정했습니다.' : '교육일지를 저장했습니다.')
      onSaved(data)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(next) => { if (!next && !saving) onClose() }}>
      <DialogContent className="max-h-[94vh] gap-0 overflow-hidden p-0 sm:max-w-[52rem]">
        <div className="flex max-h-[94vh] flex-col">
          <DialogHeader className="shrink-0 border-b px-6 py-4 text-left">
            <DialogTitle className="text-lg font-extrabold">{sheetTitle(draft)} {draft.id ? '수정' : '작성'}</DialogTitle>
            <DialogDescription className="text-xs">입력한 내용이 {sheetTitle(draft)} 양식(A4 세로)으로 출력됩니다.</DialogDescription>
          </DialogHeader>

          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b px-4 [scrollbar-width:none]" aria-label="교육 구분">
            {EDU_CATEGORIES.map((item) => {
              const Icon = CAT_ICON[item.id]
              const active = draft.cat === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => changeCat(item.id)}
                  aria-pressed={active}
                  className={cn(
                    'relative flex shrink-0 items-center gap-2 px-4 pb-3 pt-3 text-sm font-semibold transition-colors',
                    active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className={cn('size-4', !active && 'opacity-60')} />
                  {item.label}
                  <span className={cn('absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary transition-opacity', active ? 'opacity-100' : 'opacity-0')} />
                </button>
              )
            })}
          </nav>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-x-4 gap-y-4 overflow-y-auto px-6 py-5 sm:grid-cols-2">
            <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 sm:col-span-2">
              <Field label="No. (비우면 자동)"><Input value={draft.no} onChange={(event) => set({ no: event.target.value })} /></Field>
              <Field label="교육과목명"><Input value={draft.subject} onChange={(event) => set({ subject: event.target.value })} /></Field>
            </div>


            <Box title="출력 양식">
              <div className="flex flex-wrap gap-1 self-start rounded-xl bg-muted p-1">
                {FORMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={draft.form === item.id}
                    onClick={() => set({ form: item.id })}
                    className={cn(
                      'rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors',
                      draft.form === item.id ? 'bg-background text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.id === 'ed' ? `${edTitle(draft.cat)} (첨부 양식)` : item.label}
                  </button>
                ))}
              </div>
            </Box>

            {draft.form === 'sh' && (
            <div className="grid grid-cols-1 gap-4 rounded-2xl border bg-muted/20 p-4 sm:col-span-2 sm:grid-cols-2">
              <p className="-mb-1 text-sm font-bold sm:col-span-2">안전보건 교육일지 양식 칸</p>
              <Field label="작성자"><Input value={draft.writer} onChange={(event) => set({ writer: event.target.value })} className="bg-background" /></Field>
              <div className="hidden sm:block" />

              <Box title="교육의 구분 · 하나만 고름">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {SH_KINDS.map((label, index) => {
                    const kind = index + 1
                    const on = draft.kind === kind
                    return (
                      <div key={kind} className={cn('flex flex-col gap-2 rounded-xl border px-3 py-2.5 transition-colors', on ? 'border-primary/60 bg-primary/5 ring-1 ring-primary/30' : 'bg-background hover:bg-muted/50')}>
                        <button type="button" aria-pressed={on} onClick={() => set({ kind })} className="flex items-center gap-2.5 text-left">
                          <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background')}>
                            {on && <span className="size-2 rounded-full bg-primary-foreground" />}
                          </span>
                          <span className={cn('text-sm', on ? 'font-bold' : 'font-medium')}>{kind === 6 ? '기타 교육' : label}</span>
                        </button>
                        {kind === 6 && (
                          <Input value={draft.kindEtc} onChange={(event) => set({ kindEtc: event.target.value, ...(event.target.value.trim() ? { kind: 6 } : {}) })} placeholder="교육명 입력" className="h-8 bg-background" />
                        )}
                      </div>
                    )
                  })}
                </div>
              </Box>

              <Box title="교육인원">
                <div className="overflow-hidden rounded-xl border bg-background">
                  <div className="grid grid-cols-[7.5rem_repeat(3,minmax(0,1fr))] gap-2 bg-muted/50 px-3 py-2 text-center text-xs font-semibold text-muted-foreground">
                    <span className="text-left">구분</span><span>계</span><span>남</span><span>여</span>
                  </div>
                  {CNT_ROWS.map(([key, label]) => (
                    <div key={key} className="grid grid-cols-[7.5rem_repeat(3,minmax(0,1fr))] items-center gap-2 border-t px-3 py-2">
                      <span className="whitespace-nowrap text-sm font-semibold">{label}</span>
                      {['T', 'M', 'F'].map((col) => (
                        <input key={col} aria-label={`${label} ${col}`} inputMode="numeric" value={draft.cnt[key + col] ?? ''} onChange={(event) => setCnt(key + col, event.target.value)} className={cn(CELL_INPUT, 'text-center tabular-nums', col === 'T' && 'font-semibold')} />
                      ))}
                    </div>
                  ))}
                </div>
              </Box>
              <Field label="교육 미실시 사유" className="sm:col-span-2"><Input value={draft.reason} onChange={(event) => set({ reason: event.target.value })} className="bg-background" /></Field>

              <Box title="교육실시자 및 장소">
                <div className="overflow-hidden rounded-xl border bg-background">
                  <div className="grid grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.4fr)] gap-2 bg-muted/50 px-3 py-2 text-center text-xs font-semibold text-muted-foreground">
                    <span>성명</span><span>직명</span><span>교육일자</span><span>교육장소</span>
                  </div>
                  {draft.conductors.map((row, index) => (
                    <div key={index} className="grid grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.4fr)] items-center gap-2 border-t px-3 py-2">
                      {(['name', 'title', 'date', 'place'] as const).map((key) => (
                        <input key={key} aria-label={`교육실시자 ${index + 1} ${key}`} value={row[key]} onChange={(event) => setShConductor(index, key, event.target.value)} className={CELL_INPUT} />
                      ))}
                    </div>
                  ))}
                </div>
              </Box>

              <Field label="특기사항" className="sm:col-span-2"><Textarea rows={2} value={draft.special} onChange={(event) => set({ special: event.target.value })} className="bg-background" /></Field>
            </div>
            )}

            {draft.form === 'ed' && (
            <div className="grid grid-cols-1 gap-4 rounded-2xl border bg-muted/20 p-4 sm:col-span-2 sm:grid-cols-2">
              <p className="-mb-1 text-sm font-bold sm:col-span-2">{sheetTitle(draft)} 양식 칸</p>
            <Box title="교육의 구분 · 여러 개 고를 수 있음">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {KIND_CARDS.map((item, index) => {
                  const kind = index + 1
                  const on = draft.kinds.includes(kind)
                  return (
                    <div
                      key={kind}
                      className={cn(
                        'flex flex-col gap-2 rounded-xl border px-3 py-2.5 transition-colors',
                        on ? 'border-primary/60 bg-primary/5 ring-1 ring-primary/30' : 'hover:bg-muted/50',
                      )}
                    >
                      <button type="button" aria-pressed={on} onClick={() => toggleKind(kind)} className="flex items-center gap-2.5 text-left">
                        <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background')}>
                          {on && <Check className="size-3.5" strokeWidth={3} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('block text-sm', on ? 'font-bold' : 'font-medium')}>{item.title}</span>
                          {item.note && <span className="block text-xs text-muted-foreground">{item.note}</span>}
                        </span>
                      </button>
                      {kind === 6 && (
                        // 적으면 기타 교육이 저절로 체크된다
                        <Input
                          value={draft.kindEtc}
                          onChange={(event) => set({ kindEtc: event.target.value, ...(event.target.value.trim() && !on ? { kinds: [...draft.kinds, 6].sort() } : {}) })}
                          placeholder="교육명 입력"
                          className="h-8 bg-background"
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </Box>

            <Box title="교육인원">
              <div className="overflow-hidden rounded-xl border">
                <div className="grid grid-cols-[7.5rem_repeat(3,minmax(0,1fr))_minmax(0,2fr)] gap-2 bg-muted/50 px-3 py-2 text-center text-xs font-semibold text-muted-foreground">
                  <span className="text-left">구분</span><span>계</span><span>남</span><span>여</span><span>비고</span>
                </div>
                {CNT_ROWS.map(([key, label]) => (
                  <div key={key} className="grid grid-cols-[7.5rem_repeat(3,minmax(0,1fr))_minmax(0,2fr)] items-center gap-2 border-t px-3 py-2">
                    <span className="whitespace-nowrap text-sm font-semibold">{label}</span>
                    {['T', 'M', 'F', 'R'].map((col) => (
                      <input
                        key={col}
                        aria-label={`${label} ${col}`}
                        inputMode={col === 'R' ? undefined : 'numeric'}
                        value={draft.cnt[key + col] ?? ''}
                        onChange={(event) => setCnt(key + col, event.target.value)}
                        className={cn(CELL_INPUT, col !== 'R' && 'text-center tabular-nums', col === 'T' && 'font-semibold')}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </Box>

            <Field label="교육목표" className="sm:col-span-2"><Textarea rows={2} value={draft.goal} onChange={(event) => set({ goal: event.target.value })} /></Field>
            <Box title="교육자료 · 쓴 것을 고르면 양식에 ○ 표시">
              <div className="grid grid-cols-3 gap-2">
                {MAT_ITEMS.map(([key, label]) => {
                  const on = !!draft.mats[key]
                  return (
                    <div key={key} className={cn('flex flex-col gap-2 rounded-xl border px-3 py-2.5 transition-colors', key === 'e' && 'col-span-3', on ? 'border-primary/60 bg-primary/5 ring-1 ring-primary/30' : 'hover:bg-muted/50')}>
                      <button type="button" aria-pressed={on} onClick={() => set({ mats: { ...draft.mats, [key]: on ? 0 : 1 } })} className="flex items-center gap-2.5 text-left">
                        <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background')}>
                          {on && <Check className="size-3.5" strokeWidth={3} />}
                        </span>
                        <span className={cn('text-sm', on ? 'font-bold' : 'font-medium')}>{label}</span>
                      </button>
                      {key === 'e' && (
                        // 적으면 기타가 저절로 체크되고, 양식의 기타 칸에 ○ 대신 이 이름이 들어간다
                        <Input
                          value={draft.mats.eTxt}
                          onChange={(event) => set({ mats: { ...draft.mats, eTxt: event.target.value, ...(event.target.value.trim() ? { e: 1 } : {}) } })}
                          placeholder="자료명 입력"
                          className="h-8 bg-background"
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </Box>

            <Box title="교육실시자">
              <div className="overflow-hidden rounded-xl border">
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)_2rem] gap-2 bg-muted/50 px-3 py-2 text-center text-xs font-semibold text-muted-foreground">
                  <span>직명</span><span>성명</span><span>교육실시 장소</span><span />
                </div>
                {draft.conds.map((row, index) => (
                  <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)_2rem] items-center gap-2 border-t px-3 py-2">
                    {(['title', 'name', 'place'] as const).map((key) => (
                      <input key={key} aria-label={`교육실시자 ${index + 1} ${key}`} value={row[key]} onChange={(event) => setCond(index, key, event.target.value)} className={CELL_INPUT} />
                    ))}
                    {draft.conds.length > 1 ? (
                      <button type="button" aria-label="줄 삭제" title="줄 삭제" onClick={() => set({ conds: draft.conds.filter((_, rowIndex) => rowIndex !== index) })} className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-rose-50 hover:text-rose-600">
                        <Trash2 className="size-4" />
                      </button>
                    ) : <span />}
                  </div>
                ))}
                <button type="button" onClick={() => set({ conds: [...draft.conds, { title: '', name: '', place: '' }] })} className="flex w-full items-center justify-center gap-1 border-t py-2 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground">
                  <Plus className="size-3.5" />줄 추가
                </button>
              </div>
            </Box>

            <Field label="특기사항" className="sm:col-span-2"><Textarea rows={3} value={draft.special} onChange={(event) => set({ special: event.target.value })} /></Field>
            </div>
            )}

            <Field label="강사 구분">
              <select value={draft.instType} onChange={(event) => set({ instType: event.target.value })} className="h-9 rounded-md border bg-background px-2 text-sm">
                <option>사내</option><option>사외</option>
              </select>
            </Field>
            <Field label="강사"><Input value={draft.inst} onChange={(event) => set({ inst: event.target.value })} /></Field>
            <Field label="교육일자(시작)"><Input type="date" value={draft.date} onChange={(event) => set({ date: event.target.value })} /></Field>
            <Field label="종료일 (다일 교육 시)"><Input type="date" value={draft.dateEnd} onChange={(event) => set({ dateEnd: event.target.value })} /></Field>
            <Field label="시간대 (예: 13시 ~ 14시)"><Input value={draft.time} onChange={(event) => set({ time: event.target.value })} /></Field>
            <Field label="교육시간(Hr)"><Input type="number" step="0.1" min="0" value={draft.hours} onChange={(event) => set({ hours: event.target.value })} /></Field>
            {draft.form === 'rec' && <Field label="참석인원(명)"><Input type="number" min="0" value={draft.attend} onChange={(event) => set({ attend: event.target.value })} /></Field>}
            <Field label="교육대상"><Input value={draft.target} onChange={(event) => set({ target: event.target.value })} /></Field>
            <Field label="교육장소"><Input value={draft.place} onChange={(event) => set({ place: event.target.value })} /></Field>
            {draft.form === 'rec' && <Field label="준비물"><Input value={draft.prep} onChange={(event) => set({ prep: event.target.value })} /></Field>}
            <Box title={`연결 계획 · ${planYear || ''}년 ${EDU_CATEGORIES.find((item) => item.id === draft.cat)?.title ?? ''}`}>
              {plans === null ? (
                <div className="flex h-11 items-center gap-2 rounded-xl border bg-muted/30 px-3 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />계획서 불러오는 중…
                </div>
              ) : !planOptions.length ? (
                <div className="flex items-center gap-3 rounded-xl border border-dashed bg-muted/20 px-4 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><CalendarX2 className="size-[18px]" /></span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">연결할 계획 항목이 없습니다</p>
                    <p className="text-xs text-muted-foreground">{planYear || ''}년 계획서에 항목을 등록하면 여기서 고를 수 있습니다.</p>
                  </div>
                </div>
              ) : (
                <Select value={planId || 'none'} onValueChange={(value) => set({ planId: !value || value === 'none' ? '' : String(value) })}>
                  <SelectTrigger aria-label="연결 계획" className="h-11 w-full rounded-xl bg-background px-3">
                    {(() => {
                      const picked = planOptions.find((plan) => plan.id === planId)
                      return picked ? (
                        <span className="flex min-w-0 items-center gap-2">
                          <Link2 className="size-4 shrink-0 text-primary" />
                          <span className="truncate font-semibold">{picked.subject}</span>
                          {picked.target && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">{picked.target}</span>}
                        </span>
                      ) : (
                        <span className="flex items-center gap-2 text-muted-foreground"><Link2Off className="size-4" />연결 안 함</span>
                      )
                    })()}
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="none" className="py-2 text-muted-foreground">연결 안 함</SelectItem>
                      {planOptions.map((plan) => (
                        <SelectItem key={plan.id} value={plan.id} className="py-2">
                          <span className="font-medium">{plan.subject}</span>
                          {plan.target && <span className="ml-2 text-xs text-muted-foreground">{plan.target}</span>}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}
            </Box>

            <Box title="교육내용 (양식의 「교육」 칸) — 1쪽당 약 15~20줄, 쪽 추가 시 여러 장으로 출력">
              {draft.pages.map((page, index) => (
                <div key={index} className="flex flex-col gap-1">
                  {draft.pages.length > 1 && (
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{index + 1}쪽</span>
                      <button type="button" onClick={() => removePage(index)} className="inline-flex items-center gap-1 text-rose-600 hover:underline"><Trash2 className="size-3" />쪽 삭제</button>
                    </div>
                  )}
                  <Textarea rows={12} value={page} className="min-h-64 leading-relaxed" onChange={(event) => set({ pages: draft.pages.map((item, pageIndex) => (pageIndex === index ? event.target.value : item)) })} />
                </div>
              ))}
              <button type="button" onClick={() => set({ pages: [...draft.pages, ''] })} className="flex items-center justify-center gap-1 rounded-xl border-2 border-dashed py-2 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-primary">
                <Plus className="size-4" />쪽 추가
              </button>
            </Box>

            <Box title="사진·도표 (자동 축소 저장)">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {draft.images.map((image, index) => (
                  <div key={image.fileId} className="group overflow-hidden rounded-xl border bg-background shadow-sm">
                    <div className="relative aspect-[4/3] bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element -- 로그인한 사람만 받는 저장소 사진 */}
                      <img src={`/api/files/${image.fileId}`} alt="" className="size-full object-cover" />
                      <span className="absolute left-2 top-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-bold text-white">사진{index + 1}</span>
                      <button
                        type="button"
                        aria-label="사진 삭제"
                        title="사진 삭제"
                        onClick={() => set({ images: draft.images.filter((_, imageIndex) => imageIndex !== index) })}
                        className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-md bg-black/60 text-white transition-colors hover:bg-rose-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 p-2">
                      <input value={image.caption} onChange={(event) => setImage(index, { caption: event.target.value })} placeholder="사진 설명" className={cn(CELL_INPUT, 'h-8')} />
                      {draft.pages.length > 1 && (
                        <select value={Math.min(image.page, draft.pages.length - 1)} onChange={(event) => setImage(index, { page: Number(event.target.value) })} className="h-8 shrink-0 rounded-lg border bg-background px-1 text-xs" aria-label="붙일 쪽">
                          {draft.pages.map((_, pageIndex) => <option key={pageIndex} value={pageIndex}>{pageIndex + 1}쪽</option>)}
                        </select>
                      )}
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={uploading > 0}
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => { event.preventDefault(); void addPhotos(event.dataTransfer.files) }}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-primary disabled:opacity-60',
                    draft.images.length ? 'min-h-40' : 'col-span-2 py-8 sm:col-span-3',
                  )}
                >
                  {uploading > 0 ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
                  <span className="text-sm font-semibold">{uploading > 0 ? `올리는 중 (${uploading})` : '사진 추가'}</span>
                  <span className="text-xs">누르거나 여기로 끌어다 놓기</span>
                </button>
              </div>
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(event) => { void addPhotos(event.target.files); event.target.value = '' }} />
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                본문에 <b className="font-mono text-foreground">{'{{사진1}}'}</b>처럼 쓰면 해당 위치에 1번 사진이 들어갑니다.
              </p>
            </Box>

            {draft.form === 'rec' && (
              <>
                <Field label="교육 참가자 명 (쉼표·줄바꿈 구분)" className="sm:col-span-2"><Textarea rows={2} value={draft.participants} onChange={(event) => set({ participants: event.target.value })} /></Field>
                <Field label="교육 결과 평가"><Textarea rows={3} value={draft.evalTxt} onChange={(event) => set({ evalTxt: event.target.value })} /></Field>
                <Field label="건의사항"><Textarea rows={3} value={draft.suggest} onChange={(event) => set({ suggest: event.target.value })} /></Field>
              </>
            )}

          </div>

          <DialogFooter className="m-0 shrink-0 rounded-none border-t px-6 py-3">
            <Button type="button" variant="outline" className="h-10 px-5" disabled={saving} onClick={onClose}>취소</Button>
            <Button type="button" className="h-10 px-6 font-bold" disabled={saving || uploading > 0} onClick={() => void save()}>
              {saving && <Loader2 className="size-4 animate-spin" />}저장
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
