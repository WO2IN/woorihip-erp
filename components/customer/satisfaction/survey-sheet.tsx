'use client'

import { useRef, useState } from 'react'
import { ArrowLeft, Check, Download, FileUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { BTN_BLUE, BTN_DANGER, BTN_SM, Pick } from '@/components/quality/iatf/ui'
import {
  CATS, COMPARE, CTYPE, IND, MON, QS, SCALE, SELF_REASON, STYPE, actionFor, avg, evidence, f1, grade, kpiData, kpiYear, sum, surveyScore,
  type CsCustomer, type CsDoc, type CsFile, type CsLinked, type CsSurvey, type SurveyType,
} from '@/lib/customer-satisfaction'
import { cn } from '@/lib/utils'
import { newId, removeCustomer, type Update } from './plan-sheet'
import { parseReply, surveyDocx, type ParsedReply } from './survey-docx'
import { Area, CompanyPick, DocHead, GradeBadge, Section, TextIn } from './ui'

const FILES_API = '/api/customer-satisfaction/files'
const today = () => new Date().toLocaleDateString('sv-SE')
const fileSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const fileName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, '_')

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  window.setTimeout(() => { URL.revokeObjectURL(url); a.remove() }, 1500)
}

function blankSurvey(cid: string, year: number, type: SurveyType, ctype: string): CsSurvey {
  return {
    id: newId('s'), cid, yr: year, date: today(), who: type === 'self' ? '품질팀 평가자' : '', pos: type === 'self' ? '품질팀' : '',
    type, ctype, period: type === 'self' ? `${year}.01 ~ ${year}.12` : '', reason: type === 'self' ? SELF_REASON : '',
    scores: {}, cmp: {}, c1: '', c2: '', files: [],
  }
}

/** 회신에서 읽은 응답을 설문에 넣는다. 넣은 문항 수를 돌려준다 */
function applyReply(survey: CsSurvey, reply: ParsedReply | null) {
  if (!reply) return 0
  Object.assign(survey.scores, reply.scores)
  Object.assign(survey.cmp, reply.cmp)
  for (const key of ['who', 'pos', 'date', 'c1', 'c2'] as const) if (reply[key]) survey[key] = reply[key]!
  return Object.keys(reply.scores).length
}

/** 파일을 올리고, Word 회신이면 응답을 읽어 둔다 */
async function uploadFiles(surveyId: string, files: File[]) {
  const saved: CsFile[] = []
  let reply: ParsedReply | null = null
  for (const file of files) {
    if (file.size > 30 * 1048576) { toast.error(`${file.name}: 30MB 를 넘는 파일은 올릴 수 없습니다.`); continue }
    if (/\.docx$/i.test(file.name) && !reply) reply = await parseReply(await file.arrayBuffer()).catch(() => null)
    const form = new FormData()
    form.append('file', file)
    form.append('surveyId', surveyId)
    const response = await fetch(FILES_API, { method: 'POST', body: form }).catch(() => null)
    const body = await response?.json().catch(() => ({}))
    if (!response?.ok || !body?.data) { toast.error(body?.error || `${file.name} 을(를) 올리지 못했습니다.`); continue }
    saved.push(body.data as CsFile)
  }
  return { saved, reply }
}

/** WR-COP-0302-02 고객만족 설문조사서 (목록 · 작성) */
export function SurveySheet({ doc, year, linked, update, canEdit, companies, onCompanies }: { doc: CsDoc; year: number; linked: CsLinked; update: Update; canEdit: boolean; companies: string[]; onCompanies: (companies: string[]) => void }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [replyCustomer, setReplyCustomer] = useState('')
  const [busy, setBusy] = useState(false)
  const list = doc.surveys.filter((s) => s.yr === year)
  const open = list.find((s) => s.id === openId)
  const name = (cid: string) => doc.customers.find((c) => c.id === cid)?.name || '-'

  async function downloadDocx(cid: string) {
    const c = doc.customers.find((x) => x.id === cid)
    if (!c) return
    const blob = await surveyDocx({ company: doc.cfg.company, year, customer: c.name, product: c.prod })
    download(blob, `${fileName(`WR-COP-0302-02_고객만족설문조사서_${c.name}_${year}`)}.docx`)
  }

  function create(type: SurveyType, cid = doc.customers[0]?.id) {
    if (!cid) { toast.error('평가계획서에 고객사를 먼저 등록하세요.'); return }
    const c = doc.customers.find((x) => x.id === cid)
    const survey = blankSurvey(cid, year, type, c?.ctype ?? '')
    update((d) => { d.surveys.push(survey) })
    setOpenId(survey.id)
  }

  async function registerReply(files: File[]) {
    const cid = replyCustomer || doc.customers[0]?.id
    if (!cid || !files.length) return
    setBusy(true)
    const c = doc.customers.find((x) => x.id === cid)
    const survey = blankSurvey(cid, year, 'send', c?.ctype ?? '')
    survey.who = ''
    const { saved, reply } = await uploadFiles(survey.id, files)
    setBusy(false)
    if (!saved.length) return
    survey.files = saved
    const read = applyReply(survey, reply)
    update((d) => { d.surveys.push(survey) })
    setOpenId(survey.id)
    toast.success(read ? `회신 파일을 등록하고 응답 ${read}문항을 읽어 넣었습니다. 확인 후 고치세요.` : '회신 파일을 등록했습니다. 응답을 직접 입력하세요.')
  }

  async function removeSurvey(survey: CsSurvey) {
    const ok = await confirmModal({ title: '설문을 지울까요?', description: `${name(survey.cid)} · ${survey.date}${survey.files.length ? ` · 회신 파일 ${survey.files.length}개도 지워집니다.` : ''}`, confirmLabel: '지우기', destructive: true })
    if (!ok) return
    await Promise.all(survey.files.map((f) => fetch(`${FILES_API}?id=${encodeURIComponent(f.id)}`, { method: 'DELETE' }).catch(() => null)))
    update((d) => { d.surveys = d.surveys.filter((s) => s.id !== survey.id) })
    if (openId === survey.id) setOpenId(null)
  }

  if (open) return <SurveyEditor doc={doc} year={year} linked={linked} survey={open} update={update} canEdit={canEdit} onBack={() => setOpenId(null)} onDownload={downloadDocx} />

  return (
    <div className="paper">
      <SendList doc={doc} year={year} update={update} canEdit={canEdit} companies={companies} onCompanies={onCompanies} onDownload={downloadDocx} />
      <section className="cs-sec">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b>{year}년 설문 목록 ({list.length}건 · 고객 발송 {list.filter((s) => s.type !== 'self').length} / 자체점검 {list.filter((s) => s.type === 'self').length})</b>
        {canEdit && (
          <span className="cs-noprint flex gap-1.5">
            <button type="button" className={cn(BTN_SM, BTN_BLUE)} onClick={() => create('send')}><Plus className="size-3.5" />고객 발송 설문 작성</button>
            <button type="button" className={cn(BTN_SM, BTN_BLUE)} onClick={() => create('self')}><Plus className="size-3.5" />자체점검 작성</button>
          </span>
        )}
      </div>
      <p className="hint">고객 발송: 고객에게 설문지를 보내 회신받은 응답을 입력한다. 자체점검: 원청·1차사 등 설문 회신이 어려운 고객사에 대해 품질팀이 실적을 근거로 점검한다.</p>
      {canEdit && doc.customers.length > 0 && (
        <div className="cs-noprint my-2 flex flex-wrap items-center gap-2 rounded-xl border bg-muted/40 p-3">
          <b className="text-sm">회신 파일 등록</b>
          <Pick
            className="w-48"
            menuClass="max-h-60 w-48 overflow-y-auto"
            value={name(replyCustomer || doc.customers[0].id)}
            options={doc.customers.map((c) => c.name).filter(Boolean)}
            onChange={(v) => setReplyCustomer(doc.customers.find((c) => c.name === v)?.id ?? '')}
          />
          <label className={cn(BTN_SM, BTN_BLUE, 'cursor-pointer', busy && 'pointer-events-none opacity-60')}>
            <FileUp className="size-3.5" />{busy ? '올리는 중…' : '회신 파일 선택'}
            <input type="file" multiple hidden accept=".pdf,.docx,.xlsx,.xls,.hwp,.hwpx,.jpg,.jpeg,.png" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void registerReply(files) }} />
          </label>
          <span className="small">고객사가 회신한 설문지(PDF·Word·한글·스캔 이미지 등)를 올리면 고객 발송 설문이 새로 만들어집니다. 당사 Word 설문지로 회신된 경우 체크한 응답을 자동으로 읽어 넣습니다.</span>
        </div>
      )}
      <div className="scroll">
        <table className="f">
          <thead><tr><th>No</th><th>구분</th><th>고객사</th><th>작성일</th><th>응답자·평가자</th>{CATS.map((c) => <th key={c.k}>{c.n}</th>)}<th>환산점수</th><th>등급</th><th>회신 파일</th><th className="cs-noprint" /></tr></thead>
          <tbody>
            {list.length ? list.map((s, n) => {
              const r = surveyScore(doc.cfg, s)
              return (
                <tr key={s.id}>
                  <td className="c">{n + 1}</td>
                  <td className="c">{STYPE[s.type]}</td>
                  <td>{name(s.cid)}</td>
                  <td className="c">{s.date}</td>
                  <td>{s.who}</td>
                  {CATS.map((c) => <td key={c.k} className="r">{f1(r.cat[c.k])}</td>)}
                  <td className="r"><b>{f1(r.tot)}</b></td>
                  <td className="c"><GradeBadge v={r.tot} /></td>
                  <td className="c">{s.files.length ? <b>{s.files.length}건</b> : s.type === 'self' ? '-' : <span className="bad">미등록</span>}</td>
                  <td className="c cs-noprint" style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className={BTN_SM} onClick={() => setOpenId(s.id)}>{canEdit ? '열기' : '보기'}</button>
                    {canEdit && <button type="button" className={cn(BTN_SM, BTN_DANGER, 'ml-1')} aria-label="설문 삭제" onClick={() => void removeSurvey(s)}><Trash2 className="size-3.5" /></button>}
                  </td>
                </tr>
              )
            }) : <tr><td colSpan={13} className="c small">등록된 설문이 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>
      </section>
    </div>
  )
}

/** 업체 발송용 설문지(Word) 목록: 고르기 · 받기 · 수정 · 삭제 */
function SendList({ doc, year, update, canEdit, companies, onCompanies, onDownload }: {
  doc: CsDoc
  year: number
  update: Update
  canEdit: boolean
  companies: string[]
  onCompanies: (companies: string[]) => void
  onDownload: (cid: string) => Promise<void>
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const list = doc.customers.filter((c) => c.stype !== 'self')
  const chosen = list.filter((c) => picked.includes(c.id))
  const set = (id: string, patch: Partial<CsCustomer>) => update((d) => { const c = d.customers.find((x) => x.id === id); if (c) Object.assign(c, patch) })

  function add(companyName: string) {
    const existing = doc.customers.find((c) => c.name === companyName)
    if (existing) {
      if (existing.stype === 'self') set(existing.id, { stype: 'send' })
      else toast.error('이미 목록에 있는 업체입니다.')
      return
    }
    update((d) => { d.customers.push({ id: newId('c'), name: companyName, prod: '', who: '', stype: 'send', ctype: '기타', target: d.cfg.target }) })
  }

  async function downloadPicked() {
    for (const c of chosen) await onDownload(c.id)
  }

  return (
    <section className="cs-sec cs-noprint">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="!mb-0">{year}년 업체 발송용 설문지 ({list.length}곳)</h3>
        <span className="flex flex-wrap items-center gap-2">
          <button type="button" className={cn(BTN_SM, BTN_BLUE)} disabled={!chosen.length} onClick={() => void downloadPicked()}><Download className="size-3.5" />선택 {chosen.length || ''} 설문지 받기</button>
          {canEdit && <div className="w-48"><CompanyPick value="" placeholder="+ 업체 추가" companies={companies} onCompanies={onCompanies} onChange={add} /></div>}
        </span>
      </div>
      <div className="scroll">
        <table className="f">
          <thead>
            <tr>
              <th style={{ width: 36 }}><input type="checkbox" aria-label="모두 선택" checked={list.length > 0 && chosen.length === list.length} onChange={(e) => setPicked(e.target.checked ? list.map((c) => c.id) : [])} /></th>
              <th>고객사</th><th>공급 제품</th><th>응답 대상</th><th style={{ width: 250 }}>작업</th>
            </tr>
          </thead>
          <tbody>
            {list.length ? list.map((c) => {
              const edit = editing === c.id
              return (
                <tr key={c.id}>
                  <td className="c"><input type="checkbox" aria-label={`${c.name} 선택`} checked={picked.includes(c.id)} onChange={(e) => setPicked((now) => (e.target.checked ? [...now, c.id] : now.filter((x) => x !== c.id)))} /></td>
                  <td>{edit ? <CompanyPick value={c.name} companies={companies} onCompanies={onCompanies} onChange={(v) => set(c.id, { name: v })} /> : <b>{c.name || '(이름 없음)'}</b>}</td>
                  <td>{edit ? <input className="h-9 w-full rounded-lg border bg-background px-2" value={c.prod} onChange={(e) => set(c.id, { prod: e.target.value })} /> : c.prod || <span className="small">-</span>}</td>
                  <td>{edit ? <input className="h-9 w-full rounded-lg border bg-background px-2" value={c.who} onChange={(e) => set(c.id, { who: e.target.value })} /> : c.who || <span className="small">-</span>}</td>
                  <td className="c" style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className={BTN_SM} onClick={() => void onDownload(c.id)}><Download className="size-3.5" />받기</button>
                    {canEdit && <button type="button" className={cn(BTN_SM, 'ml-1')} onClick={() => setEditing(edit ? null : c.id)}>{edit ? <Check className="size-3.5" /> : <Pencil className="size-3.5" />}{edit ? '완료' : '수정'}</button>}
                    {canEdit && <button type="button" className={cn(BTN_SM, BTN_DANGER, 'ml-1')} onClick={() => void removeCustomer(doc, c.id, update)}><Trash2 className="size-3.5" />삭제</button>}
                  </td>
                </tr>
              )
            }) : <tr><td colSpan={5} className="c small">발송 대상 업체가 없습니다. 오른쪽 위 ‘+ 업체 추가’로 넣으세요.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function SurveyEditor({ doc, year, linked, survey, update, canEdit, onBack, onDownload }: {
  doc: CsDoc
  year: number
  linked: CsLinked
  survey: CsSurvey
  update: Update
  canEdit: boolean
  onBack: () => void
  onDownload: (cid: string) => Promise<void>
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const off = !canEdit
  const self = survey.type === 'self'
  const r = surveyScore(doc.cfg, survey)
  const customer = doc.customers.find((c) => c.id === survey.cid)
  const data = customer ? kpiData(doc, linked, customer, year) : null
  const ky = data ? kpiYear(doc.cfg, data) : null
  const set = (recipe: (s: CsSurvey) => void) => update((d) => { const s = d.surveys.find((x) => x.id === survey.id); if (s) recipe(s) })
  const n0 = self ? 3 : 2

  async function addFiles(files: File[]) {
    if (!files.length) return
    setBusy(true)
    const { saved, reply } = await uploadFiles(survey.id, files)
    setBusy(false)
    if (!saved.length) return
    let read = 0
    set((s) => { s.files.push(...saved); read = applyReply(s, reply) })
    toast.success(read ? `파일을 올리고 응답 ${read}문항을 읽어 넣었습니다.` : '파일을 올렸습니다.')
  }

  async function readFile(file: CsFile) {
    const response = await fetch(`${FILES_API}?id=${encodeURIComponent(file.id)}`).catch(() => null)
    if (!response?.ok) { toast.error('파일을 열지 못했습니다.'); return }
    const reply = await parseReply(await response.arrayBuffer()).catch(() => null)
    let read = 0
    set((s) => { read = applyReply(s, reply) })
    toast[read ? 'success' : 'error'](read ? `응답 ${read}문항을 읽어 넣었습니다.` : '체크한 응답을 찾지 못했습니다. 당사 Word 설문지로 회신된 파일인지 확인하세요.')
  }

  async function removeFile(file: CsFile) {
    const ok = await confirmModal({ title: '회신 파일을 지울까요?', description: file.name, confirmLabel: '지우기', destructive: true })
    if (!ok) return
    await fetch(`${FILES_API}?id=${encodeURIComponent(file.id)}`, { method: 'DELETE' }).catch(() => null)
    set((s) => { s.files = s.files.filter((f) => f.id !== file.id) })
  }

  function suggest() {
    if (!data) return
    let count = 0
    set((s) => {
      for (const q of QS) {
        const e = evidence(doc.cfg, data, q.id)
        if (e.s) { s.scores[q.id] = e.s; count += 1 }
      }
    })
    toast.success(`실적으로 ${count}문항 점수를 넣었습니다. 가격·기술 문항은 직접 고르세요.`)
  }

  return (
    <>
      <div className="cs-noprint mb-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={BTN_SM} onClick={onBack}><ArrowLeft className="size-3.5" />설문 목록으로</button>
        <span className="flex flex-wrap items-center gap-1.5">
          {canEdit && (['send', 'self'] as const).map((t) => (
            <button key={t} type="button" className={cn(BTN_SM, survey.type === t && 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800')} onClick={() => set((s) => { s.type = t; if (t === 'self' && !s.reason) s.reason = SELF_REASON; if (t === 'self' && !s.period) s.period = `${year}.01 ~ ${year}.12` })}>{STYPE[t]}</button>
          ))}
          {!self && <button type="button" className={cn(BTN_SM, BTN_BLUE)} onClick={() => void onDownload(survey.cid)}><Download className="size-3.5" />업체 발송용 설문지(Word)</button>}
        </span>
      </div>
      <div className="paper one">
        <DocHead company={doc.cfg.company} code="WR-COP-0302-02" title={self ? '고객만족 설문조사서 (자체점검)' : '고객만족 설문조사서'} sub={`${year}년 고객만족도 조사 · ${self ? '품질팀 자체점검' : '고객 응답'}`} />
        {self
          ? <Section title="자체점검 사유"><Area disabled={off} minHeight={110} value={survey.reason} onChange={(v) => set((s) => { s.reason = v })} /></Section>
          : <p className="cs-intro">귀사의 변함없는 협조에 감사드립니다. 당사는 공급 제품과 서비스에 대한 고객의 평가를 바탕으로 품질과 납기, 서비스 수준을 지속적으로 개선하고자 합니다. 각 문항에 대해 해당하는 만족 수준을 표시해 주시고, 개선이 필요한 사항은 자유롭게 기재해 주시기 바랍니다. 응답 내용은 고객만족 향상 목적 외에는 사용하지 않습니다.</p>}

        <Section title={<>1. {self ? '점검 대상 및 평가자' : '응답자 정보'}</>}>
        <table className="f">
          <tbody>
            <tr>
              <th style={{ width: 110 }}>고객사</th>
              <td>
                <Pick
                  className="cs-pick"
                  menuClass="max-h-60 w-48 overflow-y-auto"
                  value={customer?.name ?? ''}
                  options={doc.customers.map((c) => c.name).filter(Boolean)}
                  onChange={(v) => set((s) => { s.cid = doc.customers.find((c) => c.name === v)?.id ?? s.cid })}
                />
              </td>
              <th style={{ width: 110 }}>{self ? '점검일' : '응답일'}</th>
              <td><input type="date" disabled={off} value={survey.date} onChange={(e) => set((s) => { s.date = e.target.value })} /></td>
            </tr>
            {self && (
              <tr>
                <th>고객사 구분</th>
                <td><Pick className="cs-pick" value={survey.ctype} options={CTYPE} onChange={(v) => set((s) => { s.ctype = v })} /></td>
                <th>평가 기간</th>
                <td><TextIn disabled={off} value={survey.period} onChange={(v) => set((s) => { s.period = v })} /></td>
              </tr>
            )}
            <tr>
              <th>{self ? '평가자' : '응답자'}</th><td><TextIn disabled={off} value={survey.who} onChange={(v) => set((s) => { s.who = v })} /></td>
              <th>부서 / 직위</th><td><TextIn disabled={off} value={survey.pos} onChange={(v) => set((s) => { s.pos = v })} /></td>
            </tr>
            <tr><th>공급 제품</th><td colSpan={3}>{customer?.prod}</td></tr>
          </tbody>
        </table>
        </Section>

        {!self && (
          <Section title="회신 파일" className="cs-noprint">
            <div className="scroll">
              <table className="f">
                <thead><tr><th>No</th><th>파일명</th><th>크기</th><th>등록일</th><th className="cs-noprint" /></tr></thead>
                <tbody>
                  {survey.files.length ? survey.files.map((f, j) => (
                    <tr key={f.id}>
                      <td className="c">{j + 1}</td>
                      <td>{f.name}</td>
                      <td className="r">{fileSize(f.size)}</td>
                      <td className="c">{f.date}</td>
                      <td className="c cs-noprint" style={{ whiteSpace: 'nowrap' }}>
                        <a className={BTN_SM} href={`${FILES_API}?id=${encodeURIComponent(f.id)}`} target="_blank" rel="noreferrer">열기</a>
                        {canEdit && /\.docx$/i.test(f.name) && <button type="button" className={cn(BTN_SM, 'ml-1')} onClick={() => void readFile(f)}>응답 읽기</button>}
                        {canEdit && <button type="button" className={cn(BTN_SM, BTN_DANGER, 'ml-1')} aria-label="파일 삭제" onClick={() => void removeFile(f)}><Trash2 className="size-3.5" /></button>}
                      </td>
                    </tr>
                  )) : <tr><td colSpan={5} className="c small">등록된 회신 파일이 없습니다.</td></tr>}
                </tbody>
              </table>
            </div>
            {canEdit && (
              <div className="cs-noprint mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className={cn(BTN_SM, busy && 'pointer-events-none opacity-60')} onClick={() => fileInput.current?.click()}><FileUp className="size-3.5" />{busy ? '올리는 중…' : '회신 파일 추가'}</button>
                <input ref={fileInput} type="file" multiple hidden onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(files) }} />
                <span className="small">파일은 ERP 문서 저장소에 보관됩니다.</span>
              </div>
            )}
          </Section>
        )}

        {self && data && ky && (
          <Section title={<>2. 점검 근거 실적 ({year}년 월 성과지표)</>}>
            <div className="scroll">
              <table className="f">
                <thead><tr>{IND.map((x) => <th key={x.k}>{x.n}</th>)}<th>성과지표 종합</th></tr></thead>
                <tbody><tr>{IND.map((x) => { const v = avg(data.ind[x.k]); return <td key={x.k} className="c">{f1(v)} <GradeBadge v={v} /></td> })}<td className="c"><b>{f1(ky.tot)}</b> <GradeBadge v={ky.tot} /></td></tr></tbody>
              </table>
            </div>
            <div className="scroll" style={{ marginTop: 6 }}>
              <table className="f">
                <thead><tr>{MON.map((x) => <th key={x.k}>{x.n}</th>)}</tr></thead>
                <tbody><tr>{MON.map((x) => <td key={x.k} className="c">{x.k === 'portal' ? f1(avg(data.mon[x.k].map((v) => v || null))) : `${sum(data.mon[x.k])}${x.u}`}</td>)}</tr></tbody>
              </table>
            </div>
            {canEdit && (
              <div className="cs-noprint mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className={cn(BTN_SM, BTN_BLUE)} onClick={suggest}>실적 기반 점수 반영</button>
                <span className="small">환산 기준: 실적 95% 이상 5점 · 90~94 4점 · 85~89 3점 · 80~84 2점 · 80 미만 1점 / 고객불만 0건 5점 · 1건 4점 · 2건 3점 · 3건 2점 · 4건 이상 1점. 가격·기술 문항은 품질팀이 직접 판단해 표시한다.</span>
              </div>
            )}
          </Section>
        )}

        <Section title={<>{n0}. 부문별 만족도{self ? ' (고객 관점 점검)' : ''}</>}>
        <div className="scroll">
          <table className="f">
            <thead><tr><th style={{ width: 40 }}>No</th><th>평가 문항</th>{self && <th>근거 실적 → 제안</th>}{SCALE.map((t, i) => <th key={t} style={{ width: 64 }}>{t}<br /><span className="small">{i + 1}</span></th>)}</tr></thead>
            <tbody>
              {CATS.map((c) => (
                <QuestionGroup key={c.k} cat={c} self={self} survey={survey} disabled={off} evidenceFor={(id) => (data ? evidence(doc.cfg, data, id) : { t: '-', s: null })} onScore={(id, v) => set((s) => { s.scores[id] = v })} onCompare={(v) => set((s) => { s.cmp[c.k] = v })} />
              ))}
            </tbody>
          </table>
        </div>
        </Section>
        <Section title={<>{n0 + 1}. {self ? '고객 통지·불만 이력 및 확인 사항' : '불만 및 개선 요청 사항'}</>}>
        <Area disabled={off} value={survey.c1} onChange={(v) => set((s) => { s.c1 = v })} />
        </Section>
        <Section title={<>{n0 + 2}. {self ? '개선 필요 사항 (품질팀 의견)' : '기타 의견 및 당사에 바라는 점'}</>}>
        <Area disabled={off} value={survey.c2} onChange={(v) => set((s) => { s.c2 = v })} />
        </Section>
        <Section title={<>{n0 + 3}. 집계 (품질팀 기재)</>}>
        <table className="f">
          <thead><tr><th>구분</th>{CATS.map((c) => <th key={c.k}>{c.n} ({doc.cfg.cw[c.k]}%)</th>)}<th>환산 종합점수</th><th>등급</th><th>조치 구분</th></tr></thead>
          <tbody>
            <tr><td className="c">환산점수</td>{CATS.map((c) => <td key={c.k} className="r">{f1(r.cat[c.k])}</td>)}<td className="r"><b>{f1(r.tot)}</b></td><td className="c"><GradeBadge v={r.tot} /></td><td className="small">{actionFor(grade(r.tot))}</td></tr>
            <tr><td className="c">동종업체 비교</td>{CATS.map((c) => <td key={c.k} className={cn('c', survey.cmp[c.k] === '미흡' && 'bad')}>{survey.cmp[c.k] || '-'}</td>)}<td colSpan={3} className="small">‘미흡’ 부문은 점수와 관계없이 개선 검토 대상으로 관리</td></tr>
          </tbody>
        </table>
        <p className="hint">{self ? '본 자체점검은 고객 응답을 대신하는 참고 평가이며, 고객사의 평가 결과나 의견을 받는 경우 이를 우선 반영한다.' : `작성해 주셔서 감사합니다. 회신: ${doc.cfg.company} 품질팀`}</p>
        </Section>
      </div>
    </>
  )
}

function QuestionGroup({ cat, self, survey, disabled, evidenceFor, onScore, onCompare }: {
  cat: (typeof CATS)[number]
  self: boolean
  survey: CsSurvey
  disabled: boolean
  evidenceFor: (id: string) => { t: string; s: number | null }
  onScore: (id: string, value: number) => void
  onCompare: (value: string) => void
}) {
  const cols = self ? 8 : 7
  return (
    <>
      <tr className="qcat"><td colSpan={cols}>{cat.n} 부문</td></tr>
      {QS.filter((q) => q.c === cat.k).map((q) => {
        const e = self ? evidenceFor(q.id) : null
        return (
          <tr key={q.id}>
            <td className="c">{QS.indexOf(q) + 1}</td>
            <td>{q.t}</td>
            {e && <td className="small" style={{ whiteSpace: 'nowrap' }}>{e.t}{e.s ? <> → <b>{e.s}</b></> : null}</td>}
            {[1, 2, 3, 4, 5].map((n) => (
              <td key={n} className="c">
                <label className="cs-choice">
                  <input type="radio" name={`${survey.id}-${q.id}`} disabled={disabled} checked={survey.scores[q.id] === n} onChange={() => onScore(q.id, n)} aria-label={`${q.t} ${SCALE[n - 1]}`} />
                  <span>{n}</span>
                </label>
              </td>
            ))}
          </tr>
        )
      })}
      <tr>
        <td />
        <td className="small">동종업체 대비 {cat.n} 수준{self ? ' (품질팀 판단)' : ''}</td>
        {self && <td />}
        <td colSpan={5} className="c">
          {COMPARE.map((v) => (
            <label key={v} className="cs-choice">
              <input type="radio" name={`${survey.id}-cmp-${cat.k}`} disabled={disabled} checked={survey.cmp[cat.k] === v} onChange={() => onCompare(v)} />
              <span>{v}</span>
            </label>
          ))}
        </td>
      </tr>
    </>
  )
}
