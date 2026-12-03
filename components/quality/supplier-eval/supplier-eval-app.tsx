'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import {
  AlertTriangle, BookUser, CalendarClock, ClipboardList, FilePlus2, FlaskConical, Handshake, LayoutDashboard, Package, Plus,
  Printer, Save, Trash2, Wrench, type LucideIcon,
} from 'lucide-react'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { SectionTabs } from '@/components/shared/section-tabs'
import { Pick, BTN, BTN_BLUE, BTN_DANGER, BTN_PRIMARY, BTN_SM, Card, Empty, Field, INPUT, TABLE, TD, TH, Tag, type TagTone } from '@/components/quality/iatf/ui'
import { JSON_HEADERS } from '@/lib/auth-client'
import {
  addD, blankEv, CERTS, evGrade, fmt, latest, sampleDb, SETS, SUP_STATES, supInfo, today, total, TYPES, uid,
  type Evaluation, type Grade, type Supplier, type SupplierDb, type SupType,
} from '@/lib/supplier-eval'
import { cn } from '@/lib/utils'
import { EvalSheet, Ledger, SEV_CSS } from './sheets'

type Tab = 'list' | 'led' | 'sup' | 'ev'
const TABS = [
  { key: 'list', label: '평가현황', icon: LayoutDashboard },
  { key: 'led', label: '관리대장', icon: BookUser },
  { key: 'sup', label: '업체관리', icon: Handshake },
  { key: 'ev', label: '평가작성', icon: ClipboardList },
] as const

const TYPE_TONE: Record<SupType, TagTone> = { 약품: 'blue', 프레스: 'amber', 기타: 'gray' }
const TYPE_ICON: Record<SupType, LucideIcon> = { 약품: FlaskConical, 프레스: Wrench, 기타: Package }
const GRADE_TONE: Record<Grade, TagTone> = { A: 'green', B: 'blue', C: 'amber', D: 'red' }

function TypeTag({ type }: { type: SupType }) {
  const Icon = TYPE_ICON[type]
  return <Tag tone={TYPE_TONE[type]} className="gap-1"><Icon className="size-3" />{type}</Tag>
}
function GradeTag({ g }: { g: Grade | '' }) {
  return g ? <Tag tone={GRADE_TONE[g]} className="min-w-7 justify-center">{g}</Tag> : <span className="text-[13px] text-muted-foreground">작성중</span>
}

/** 품질관리 › 협력업체 평가 */
export function SupplierEvalApp() {
  const [db, setDb] = useState<SupplierDb | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('list')
  const [ev, setEv] = useState<(Evaluation & { isNew?: boolean }) | null>(null)
  const [ledType, setLedType] = useState('전체')
  const [ledState, setLedState] = useState('전체')
  const [pendingDelete, setPendingDelete] = useState<{ title: string; run: () => void } | null>(null)
  const dbRef = useRef<SupplierDb | null>(null)

  useEffect(() => {
    fetch('/api/quality/supplier-eval', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body.error || '협력업체평가 데이터를 불러오지 못했습니다.')
        const data = body.data && Array.isArray(body.data.sup) ? (body.data as SupplierDb) : sampleDb()
        dbRef.current = data
        setDb(data)
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  /** 데이터를 바꾸고 서버에 저장한다. */
  const commit = useCallback(async (next: SupplierDb) => {
    dbRef.current = next
    setDb(next)
    const response = await fetch('/api/quality/supplier-eval', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(next) }).catch(() => null)
    if (!response?.ok) {
      const body = await response?.json().catch(() => ({}))
      toast.error(body?.error || '저장하지 못했습니다.')
      return false
    }
    return true
  }, [])

  function newEv(supId?: string) {
    if (!db) return
    const id = supId || db.sup[0]?.id || ''
    const s = db.sup.find((x) => x.id === id)
    setEv({ ...blankEv(id, s?.type || '기타'), isNew: true })
    setTab('ev')
  }
  function openEv(id: string) {
    const found = db?.ev.find((x) => x.id === id)
    if (!found) return
    setEv(JSON.parse(JSON.stringify(found)))
    setTab('ev')
  }
  function print() {
    document.body.classList.add('sev-printing')
    const doneFn = () => { document.body.classList.remove('sev-printing'); window.removeEventListener('afterprint', doneFn) }
    window.addEventListener('afterprint', doneFn)
    window.setTimeout(() => window.print(), 50)
  }
  async function saveEv() {
    if (!db || !ev) return
    if (!ev.sup) { toast.error('업체를 먼저 등록하세요.'); return }
    const { isNew: _isNew, ...clean } = ev
    void _isNew
    const exists = db.ev.some((x) => x.id === clean.id)
    const ok = await commit({ ...db, ev: exists ? db.ev.map((x) => (x.id === clean.id ? clean : x)) : [...db.ev, clean], sample: false })
    if (ok) { setEv(clean); toast.success('평가를 저장했습니다') }
  }

  if (error) return <main className={PAGE_SHELL}><p className="py-20 text-center text-sm text-red-600">{error}</p></main>

  return (
    <main className={cn(PAGE_SHELL, 'sev-root')}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&display=swap" />
      <style>{SEV_CSS}</style>
      <div className="sev-noprint flex flex-col gap-5">
        <PageHeader tone="green" icon={Handshake} eyebrow="QUALITY · 품질관리" title="협력업체 평가" />
        <SectionTabs items={TABS} value={tab} onChange={(key) => { if (key === 'ev' && !ev) newEv(); else setTab(key) }} label="협력업체 평가 메뉴" />
      </div>
      {!db ? <p className="py-20 text-center text-sm text-muted-foreground">불러오는 중…</p> : (
        <>
          {tab === 'list' && (
            <ListView
              db={db}
              onOpenSupplier={(id) => { const e = latest(db, id); if (e) openEv(e.id); else newEv(id) }}
              onOpenEv={openEv}
              onNewEv={() => newEv()}
              onNewSupplier={() => setTab('sup')}
            />
          )}

          {tab === 'led' && (
            <>
              <Toolbar>
                <h2 className="mr-2 text-base font-bold">협력업체 관리대장</h2>
                <label className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">구분
                  <Pick value={ledType} options={['전체', ...TYPES]} onChange={setLedType} className="h-9 w-32" />
                </label>
                <label className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">거래상태
                  <Pick value={ledState} options={['전체', ...SUP_STATES]} onChange={setLedState} className="h-9 w-32" />
                </label>
                <span className="flex-1" />
                <button type="button" className={cn(BTN, BTN_BLUE)} onClick={print}><Printer className="size-4" />인쇄 (A4 가로)</button>
              </Toolbar>
              <Ledger db={db} type={ledType} state={ledState} />
              {createPortal(<div className="sev-print-root"><Ledger db={db} type={ledType} state={ledState} /></div>, document.body)}
            </>
          )}

          {tab === 'sup' && (
            <SupplierView
              db={db}
              onSave={(sup) => commit({ ...db, sup })}
              onDelete={(s) => setPendingDelete({ title: `'${s.name}' 업체를 삭제할까요?`, run: () => void commit({ ...db, sup: db.sup.filter((x) => x.id !== s.id) }) })}
            />
          )}

          {tab === 'ev' && ev && (
            <>
              <Toolbar>
                <h2 className="mr-1 text-base font-bold">평가표</h2>
                <Tag tone={ev.isNew ? 'amber' : 'green'}>{ev.isNew ? '새 평가 · 저장 전' : '저장된 평가'}</Tag>
                <span className="flex-1" />
                <button type="button" className={BTN} onClick={() => newEv()}><FilePlus2 className="size-4" />새 평가</button>
                <button type="button" className={cn(BTN, BTN_PRIMARY)} onClick={() => void saveEv()}><Save className="size-4" />저장</button>
                <button type="button" className={cn(BTN, BTN_BLUE)} onClick={print}><Printer className="size-4" />인쇄</button>
                <button
                  type="button"
                  className={cn(BTN, BTN_DANGER)}
                  onClick={() => setPendingDelete({
                    title: '이 평가를 삭제할까요?',
                    run: () => { void commit({ ...db, ev: db.ev.filter((x) => x.id !== ev.id) }); setEv(null); setTab('list') },
                  })}
                >
                  <Trash2 className="size-4" />삭제
                </button>
              </Toolbar>
              {db.sup.length
                ? <EvalSheet db={db} ev={ev} onChange={(next) => setEv({ ...next, isNew: ev.isNew })} />
                : <Card><Empty>업체관리에서 협력업체를 먼저 등록하세요.</Empty></Card>}
            </>
          )}
        </>
      )}
      <ConfirmDeleteDialog open={pendingDelete != null} onOpenChange={(open) => { if (!open) setPendingDelete(null) }} title="삭제 확인" onConfirm={() => { pendingDelete?.run(); setPendingDelete(null) }}>
        {pendingDelete?.title}
      </ConfirmDeleteDialog>
    </main>
  )
}

/** 서식 위에 붙는 도구 줄 (인쇄되지 않는다) */
function Toolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sev-noprint sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-2xl border bg-card/95 px-4 py-2.5 shadow-xs backdrop-blur">
      {children}
    </div>
  )
}

/* ===== 평가현황 ===== */
const KPI_TONE = {
  blue: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  slate: 'bg-muted text-muted-foreground',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  red: 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300',
  green: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
} as const

function Kpi({ icon: Icon, tone, label, value, unit, sub }: { icon: LucideIcon; tone: keyof typeof KPI_TONE; label: string; value: React.ReactNode; unit?: string; sub?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-xs">
      <div className="flex items-center gap-2">
        <span className={cn('flex size-8 items-center justify-center rounded-lg', KPI_TONE[tone])}><Icon className="size-4" /></span>
        <span className="text-[13px] font-semibold text-muted-foreground">{label}</span>
      </div>
      <div className="mt-3 text-[28px] font-bold leading-none tabular-nums">{value}{unit && <small className="ml-1 text-sm font-medium text-muted-foreground">{unit}</small>}</div>
      {sub && <div className="mt-1.5 text-xs text-muted-foreground">{sub}</div>}
    </div>
  )
}

function ListView({ db, onOpenSupplier, onOpenEv, onNewEv, onNewSupplier }: {
  db: SupplierDb; onOpenSupplier: (id: string) => void; onOpenEv: (id: string) => void; onNewEv: () => void; onNewSupplier: () => void
}) {
  const rows = db.sup.map((s) => ({ s, ...supInfo(db, s) }))
  const cnt = (k: Grade) => rows.filter((r) => r.g === k).length
  const dueSoon = rows.filter((r) => r.next && r.next <= addD(today(), 30)).length
  const open = rows.reduce((a, r) => a + r.open, 0)
  const graded = rows.filter((r) => r.g).length
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">협력업체 평가현황</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            업체를 누르면 최근 평가표가 열립니다.{db.sample && ' 처음 들어 있는 업체 4곳과 평가 3건은 예시 데이터입니다.'}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={BTN} onClick={onNewSupplier}><Plus className="size-4" />업체 등록</button>
          <button type="button" className={cn(BTN, BTN_PRIMARY)} onClick={onNewEv}><FilePlus2 className="size-4" />새 평가</button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Handshake}
          tone="blue"
          label="협력업체"
          value={db.sup.length}
          unit="곳"
          sub={TYPES.map((t) => `${t} ${db.sup.filter((s) => s.type === t).length}`).join(' · ')}
        />
        <Kpi
          icon={ClipboardList}
          tone="green"
          label="등급 분포"
          value={graded}
          unit="곳 평가"
          sub={(
            <span className="flex flex-wrap gap-1">
              {(['A', 'B', 'C', 'D'] as Grade[]).map((g) => <Tag key={g} tone={GRADE_TONE[g]} className="px-1.5 text-xs">{g} {cnt(g)}</Tag>)}
            </span>
          )}
        />
        <Kpi icon={CalendarClock} tone="amber" label="30일 내 평가 도래" value={dueSoon} unit="곳" sub="다음 평가일 기준" />
        <Kpi icon={AlertTriangle} tone={open ? 'red' : 'slate'} label="개선 미완료" value={open} unit="건" sub="개선요구 중 완료 표시 안 된 것" />
      </div>

      <Card flush title={<>협력업체 <Tag tone="gray">{rows.length}곳</Tag></>}>
        <div className="overflow-x-auto">
          <table className={cn(TABLE, 'min-w-[900px]')}>
            <thead><tr>
              <th className={TH}>구분</th><th className={TH}>업체명</th><th className={TH}>공급품목</th><th className={TH}>최근 평가일</th>
              <th className={cn(TH, 'text-right')}>총점</th><th className={cn(TH, 'text-center')}>등급</th><th className={TH}>다음 평가</th><th className={cn(TH, 'text-center')}>개선 미완료</th>
            </tr></thead>
            <tbody>
              {rows.length ? rows.map((r) => {
                const overdue = !!r.next && r.next < today()
                return (
                  <tr key={r.s.id} className="cursor-pointer hover:bg-muted/40" onClick={() => onOpenSupplier(r.s.id)}>
                    <td className={TD}><TypeTag type={r.s.type} /></td>
                    <td className={cn(TD, 'font-bold')}>{r.s.name}</td>
                    <td className={cn(TD, 'text-muted-foreground')}>{r.s.item}</td>
                    <td className={cn(TD, !r.e && 'text-muted-foreground')}>{r.e?.date || '미평가'}</td>
                    <td className={cn(TD, 'text-right font-semibold tabular-nums')}>{r.e ? fmt(r.t) : '—'}</td>
                    <td className={cn(TD, 'text-center')}>{r.e ? <GradeTag g={r.g} /> : '—'}</td>
                    <td className={TD}>{r.next ? (overdue ? <Tag tone="red">{r.next} · 지남</Tag> : r.next) : '—'}</td>
                    <td className={cn(TD, 'text-center')}>{r.open ? <Tag tone="red">{r.open}건</Tag> : <span className="text-muted-foreground">0</span>}</td>
                  </tr>
                )
              }) : <tr><td colSpan={8}><Empty>업체관리에서 협력업체를 먼저 등록하세요.</Empty></td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <Card flush title={<>평가 이력 <Tag tone="gray">{db.ev.length}건</Tag></>}>
        <div className="overflow-x-auto">
          <table className={cn(TABLE, 'min-w-[900px]')}>
            <thead><tr>
              <th className={TH}>평가일</th><th className={TH}>구분</th><th className={TH}>업체명</th><th className={TH}>평가구분</th>
              <th className={TH}>평가기간</th><th className={cn(TH, 'text-right')}>총점</th><th className={cn(TH, 'text-center')}>등급</th><th className={TH}>평가자</th>
            </tr></thead>
            <tbody>
              {db.ev.length ? [...db.ev].sort((a, b) => b.date.localeCompare(a.date)).map((e) => {
                const s = db.sup.find((x) => x.id === e.sup)
                return (
                  <tr key={e.id} className="cursor-pointer hover:bg-muted/40" onClick={() => onOpenEv(e.id)}>
                    <td className={TD}>{e.date}</td>
                    <td className={TD}><TypeTag type={e.type} /></td>
                    <td className={cn(TD, 'font-bold')}>{s?.name || <span className="text-muted-foreground">(삭제된 업체)</span>}</td>
                    <td className={TD}>{e.kind}</td>
                    <td className={cn(TD, 'text-muted-foreground')}>{e.from} ~ {e.to}</td>
                    <td className={cn(TD, 'text-right font-semibold tabular-nums')}>{fmt(total(e))}</td>
                    <td className={cn(TD, 'text-center')}><GradeTag g={evGrade(e)} /></td>
                    <td className={TD}>{e.who || <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                )
              }) : <tr><td colSpan={8}><Empty>아직 평가가 없습니다.</Empty></td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

/* ===== 업체관리 ===== */
const EMPTY_SUP = (): Omit<Supplier, 'id'> => ({ type: '기타', name: '', item: '', ceo: '', man: '', cert: 'ISO 9001', certTo: '', qc: '', reg: today(), st: '거래중', memo: '' })
const STATE_TONE: Record<string, TagTone> = { 거래중: 'green', 신규검토: 'blue', 거래중지: 'gray' }

function SupplierView({ db, onSave, onDelete }: { db: SupplierDb; onSave: (sup: Supplier[]) => void; onDelete: (s: Supplier) => void }) {
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_SUP)
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }))
  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!form.name.trim()) { toast.error('업체명을 입력하세요'); return }
    const clean = { ...form, name: form.name.trim(), item: form.item.trim(), ceo: form.ceo.trim(), man: form.man.trim(), memo: form.memo.trim() }
    onSave(editId ? db.sup.map((x) => (x.id === editId ? { ...x, ...clean } : x)) : [...db.sup, { id: uid(), ...clean }])
    toast.success(editId ? '업체 정보를 고쳤습니다' : '업체를 등록했습니다')
    setEditId(null)
    setForm(EMPTY_SUP())
  }
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">업체관리</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">협력업체를 등록하면 업체 구분(약품 · 프레스 · 기타)에 맞는 평가표로 평가할 수 있습니다.</p>
      </div>
      <form onSubmit={submit}>
        <Card
          title={<><span className="flex size-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">{editId ? <ClipboardList className="size-4" /> : <Plus className="size-4" />}</span>{editId ? '업체 정보 수정' : '업체 등록'}</>}
          extra={editId ? <Tag tone="amber">수정 중</Tag> : undefined}
        >
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="업체 구분 *">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {TYPES.map((t) => (
                  <button key={t} type="button" onClick={() => set('type', t)} className={cn('rounded-md py-1 text-sm font-semibold transition', form.type === t ? 'bg-background text-blue-700 shadow-sm dark:text-blue-300' : 'text-muted-foreground hover:text-foreground')}>{t}</button>
                ))}
              </div>
            </Field>
            <Field label="업체명 *"><input value={form.name} onChange={(e) => set('name', e.target.value)} className={INPUT} /></Field>
            <Field label="공급품목"><input value={form.item} onChange={(e) => set('item', e.target.value)} className={INPUT} /></Field>
            <Field label="대표자"><input value={form.ceo} onChange={(e) => set('ceo', e.target.value)} className={INPUT} /></Field>
            <Field label="담당자 / 연락처"><input value={form.man} onChange={(e) => set('man', e.target.value)} className={INPUT} /></Field>
            <Field label="품질인증"><Pick value={form.cert} options={CERTS} onChange={(v) => set('cert', v)} /></Field>
            <Field label="인증 유효기간"><input type="date" value={form.certTo} onChange={(e) => set('certTo', e.target.value)} className={INPUT} /></Field>
            <Field label="품질 인원(명)"><input type="number" min={0} value={form.qc} onChange={(e) => set('qc', e.target.value)} className={INPUT} /></Field>
            <Field label="등록일"><input type="date" value={form.reg} onChange={(e) => set('reg', e.target.value)} className={INPUT} /></Field>
            <Field label="거래상태"><Pick value={form.st} options={SUP_STATES} onChange={(v) => set('st', v)} /></Field>
            <Field label="비고" className="lg:col-span-2"><input value={form.memo} onChange={(e) => set('memo', e.target.value)} className={INPUT} /></Field>
          </div>
          <div className="mt-4 flex justify-end gap-2 border-t pt-4">
            {editId && <button type="button" className={BTN} onClick={() => { setEditId(null); setForm(EMPTY_SUP()) }}>취소</button>}
            <button type="submit" className={cn(BTN, BTN_PRIMARY, 'px-5')}>{editId ? '수정 저장' : '업체 등록'}</button>
          </div>
        </Card>
      </form>

      <Card flush title={<>협력업체 목록 <Tag tone="gray">{db.sup.length}곳</Tag></>}>
        <div className="overflow-x-auto">
          <table className={cn(TABLE, 'min-w-[960px]')}>
            <thead><tr>
              <th className={TH}>구분</th><th className={TH}>업체명</th><th className={TH}>공급품목</th><th className={TH}>담당자 / 연락처</th>
              <th className={TH}>인증</th><th className={TH}>유효기간</th><th className={TH}>거래상태</th><th className={TH} />
            </tr></thead>
            <tbody>
              {db.sup.length ? db.sup.map((x) => {
                const exp = !!x.certTo && x.certTo < addD(today(), 60)
                return (
                  <tr key={x.id} className={cn('hover:bg-muted/30', editId === x.id && 'bg-amber-50/60 dark:bg-amber-500/5')}>
                    <td className={TD}><TypeTag type={x.type} /></td>
                    <td className={cn(TD, 'font-bold')}>{x.name}</td>
                    <td className={cn(TD, 'text-muted-foreground')}>{x.item}</td>
                    <td className={TD}>{x.man}</td>
                    <td className={TD}>{x.cert}</td>
                    <td className={TD}>{exp ? <Tag tone="red">{x.certTo} · 만료 임박</Tag> : (x.certTo || <span className="text-muted-foreground">—</span>)}</td>
                    <td className={TD}><Tag tone={STATE_TONE[x.st || '거래중'] ?? 'gray'}>{x.st || '거래중'}</Tag></td>
                    <td className={cn(TD, 'text-right')}>
                      <div className="inline-flex gap-1.5">
                        <button type="button" className={BTN_SM} onClick={() => { setEditId(x.id); const { id: _id, ...rest } = x; void _id; setForm(rest); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>수정</button>
                        <button type="button" className={cn(BTN_SM, BTN_DANGER)} onClick={() => onDelete(x)}>삭제</button>
                      </div>
                    </td>
                  </tr>
                )
              }) : <tr><td colSpan={8}><Empty>등록된 업체가 없습니다.</Empty></td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
