'use client'

import { FilterSelect } from '@/components/shared/list-filters'
import {
  addD, addM, autoImp, done, fmt, GNEXT, grade, GTXT, hint, isN, pts, raw, RATE, SETS, supInfo, today, total, TYPES,
  type Evaluation, type Level, type SupplierDb,
} from '@/lib/supplier-eval'

/** 평가표 · 관리대장 서식 CSS (원본 HTML 과 같은 값). .sev-doc 안에서만 쓴다. */
export const SEV_CSS = `
.sev-doc{--line:#9aa3ad;--soft:#f3f5f8;--blue:#1d4e89;--mute:#5b6570;--pk:#15181c;font:15px/1.5 'Noto Sans KR','Malgun Gothic',sans-serif}
.sev-doc .wrap{overflow-x:auto;padding-bottom:8px}
.sev-doc .page{width:210mm;min-height:297mm;margin:0 auto 18px;background:#fff;color:var(--pk);padding:14mm 13mm;box-shadow:0 1px 3px rgba(0,0,0,.18);box-sizing:border-box}
.sev-doc .page.land{width:297mm;min-height:210mm;padding:12mm 11mm}
.sev-doc .page h2{font-size:22px;font-weight:700;text-align:center;margin:0 0 4px;letter-spacing:.02em}
.sev-doc .page .sub{text-align:center;font-size:12px;color:var(--mute);margin:0 0 14px}
.sev-doc table.f{width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:12px}
.sev-doc table.f th,.sev-doc table.f td{border:1px solid var(--line);padding:5px 6px;vertical-align:middle}
.sev-doc table.f th{background:var(--soft);font-weight:500;white-space:nowrap}
.sev-doc table.f td.c{text-align:center}
.sev-doc table.f td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.sev-doc table.f.sm{font-size:11px}.sev-doc table.f.sm th,.sev-doc table.f.sm td{padding:4px 4px}
.sev-doc .page input,.sev-doc .page select,.sev-doc .page textarea{font:inherit;font-size:12.5px;color:var(--pk);background:#fff;border:1px solid #cfd5db;border-radius:3px;padding:3px 5px;width:100%;box-sizing:border-box}
.sev-doc .page textarea{resize:vertical;min-height:70px}
.sev-doc .page input[type=checkbox]{width:18px;height:18px}
.sev-doc .num{display:flex;gap:4px;align-items:center}.sev-doc .num input{width:84px}
.sev-doc .nab{display:inline-flex;align-items:center;gap:3px;margin-left:auto;font-size:11.5px;color:var(--mute);white-space:nowrap}.sev-doc .nab input{width:16px!important;height:16px}
.sev-doc .sec{font-size:14px;font-weight:700;margin:16px 0 6px;color:var(--blue)}
.sev-doc .score{font-weight:700}
.sev-doc .total{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--line);margin-bottom:12px}
.sev-doc .total div{padding:10px;text-align:center;border-right:1px solid var(--line)}.sev-doc .total div:last-child{border-right:0}
.sev-doc .total b{display:block;font-size:30px;line-height:1.1;font-variant-numeric:tabular-nums}
.sev-doc .total span{font-size:12px;color:var(--mute)}
.sev-doc .g-A{color:#1b7f3b}.sev-doc .g-B{color:#1d4e89}.sev-doc .g-C{color:#b06a00}.sev-doc .g-D{color:#b3261e}
.sev-doc .sign td{height:56px}
.sev-doc .note{font-size:11.5px;color:var(--mute);margin:4px 0 0}
.sev-doc .lhead{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:10px}
.sev-doc .lhead h2{text-align:left;margin:0}
.sev-doc .lhead table.f{width:auto;margin:0}.sev-doc .lhead .sign td{height:40px;width:64px}
.sev-doc .over{color:#b3261e;font-weight:700}
/* 인쇄 때는 관리대장 사본만 body 바로 밑에 두고 나머지 화면은 모두 숨긴다 */
.sev-print-root{display:none}
@page sev-a4{size:A4;margin:0}
@page sev-land{size:A4 landscape;margin:0}
@media print{
 body.sev-printing:has(>.sev-print-root)>*:not(.sev-print-root){display:none!important}
 body.sev-printing>.sev-print-root{display:block!important}
 body.sev-printing{background:#fff!important;margin:0!important}
 body.sev-printing .app-shell>aside,body.sev-printing .app-shell-column>header,body.sev-printing .no-print,body.sev-printing .sev-noprint{display:none!important}
 body.sev-printing .app-shell-column>div{display:block!important;height:auto!important;min-height:0!important;overflow:visible!important}
 body.sev-printing .app-shell,body.sev-printing .app-shell-column,body.sev-printing .app-shell-main{display:block!important;height:auto!important;min-height:0!important;overflow:visible!important;padding:0!important;background:#fff!important;background-image:none!important}
 body.sev-printing .sev-root{padding:0!important;margin:0!important;max-width:none!important;gap:0!important}
 .sev-doc .wrap{overflow:visible;padding:0}
 .sev-doc .page{box-shadow:none;margin:0;break-after:page;min-height:296mm;page:sev-a4}
 .sev-doc .page.land{min-height:0;height:auto;padding:8mm 10mm;break-after:auto;page:sev-land}
 .sev-doc .page.land thead{display:table-header-group}
 .sev-doc .page.land tr{break-inside:avoid}
 html:has(body.sev-printing),body.sev-printing{height:auto!important;overflow:visible!important}
 .sev-doc .page:last-child{break-after:auto}
 .sev-doc .page input,.sev-doc .page select,.sev-doc .page textarea{border:0;padding:0;background:transparent;-webkit-appearance:none;appearance:none;resize:none}
 .sev-doc .page textarea{min-height:0}
 .sev-doc .nab{display:none}
}
`

/* ===== 관리대장 (A4 가로) ===== */
export function Ledger({ db, type, state }: { db: SupplierDb; type: string; state: string }) {
  const list = db.sup
    .filter((s) => (type === '전체' || s.type === type) && (state === '전체' || (s.st || '거래중') === state))
    .sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || a.name.localeCompare(b.name, 'ko'))
  const sum = TYPES.map((t) => `${t} ${list.filter((s) => s.type === t).length}`).join(' · ')
  return (
    <div className="sev-doc"><div className="wrap"><div className="page land">
      <div className="lhead">
        <div><h2>협력업체 관리대장</h2><p className="note">작성일 {today()} · 구분 {type} · 거래상태 {state} · 총 {list.length}개 업체 ({sum})</p></div>
        <table className="f sign"><thead><tr><th>작성</th><th>검토</th><th>승인</th></tr></thead><tbody><tr><td /><td /><td /></tr></tbody></table>
      </div>
      <table className="f sm">
        <thead><tr>{['No', '구분', '업체명', '공급품목', '대표자', '담당자 / 연락처', '품질인증', '유효기간', '품질인원', '등록일', '최근 평가일', '총점', '등급', '다음 평가', '거래상태', '비고'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {list.length ? list.map((s, i) => {
            const r = supInfo(db, s)
            const exp = !!s.certTo && s.certTo < addD(today(), 60)
            return (
              <tr key={s.id}>
                <td className="c">{i + 1}</td><td className="c">{s.type}</td><td>{s.name}</td><td>{s.item}</td><td>{s.ceo}</td><td>{s.man}</td>
                <td className="c">{s.cert}</td><td className={`c ${exp ? 'over' : ''}`}>{s.certTo}</td><td className="n">{s.qc}</td><td className="c">{s.reg}</td>
                <td className="c">{r.e?.date || ''}</td><td className="n">{r.e ? fmt(r.t) : ''}</td><td className={`c g-${r.g}`}><b>{r.g}</b></td><td className="c">{r.next}</td>
                <td className="c">{s.st || '거래중'}</td><td>{s.memo}</td>
              </tr>
            )
          }) : <tr><td colSpan={16} className="c">해당 업체가 없다.</td></tr>}
        </tbody>
      </table>
      <p className="note">등급: A 90점 이상 · B 80~89 · C 70~79 · D 70 미만. 다음 평가: A·B 1년, C 6개월, D 3개월. 붉은 유효기간은 60일 안에 만료.</p>
    </div></div></div>
  )
}

/* ===== 평가표 (A4 세로 2~3장) ===== */
export function EvalSheet({ db, ev, onChange }: { db: SupplierDb; ev: Evaluation; onChange: (next: Evaluation) => void }) {
  const S = SETS[ev.type]
  const s = db.sup.find((x) => x.id === ev.sup)
  const p = pts(ev)
  const t = total(ev)
  const fin = done(ev)
  const g = fin ? grade(t) : ''
  const r = raw(ev)
  const nPage = S.split.length + 1
  // 바뀔 때마다 개선요구를 다시 맞춘다 (원본과 같이).
  const set = (patch: Partial<Evaluation>) => { const next = { ...ev, ...patch }; next.imp = autoImp(next); onChange(next) }
  const setLv = (i: number, v: Level) => set({ lv: ev.lv.map((x, k) => (k === i ? v : x)) })
  const title = <h2>협력업체 평가표 ({ev.type}업체)</h2>

  function itemRows(from: number, to: number) {
    return S.items.slice(from, to).map((it, k) => {
      const i = from + k
      const first = i === from || S.items[i - 1].g !== it.g
      let span = 0
      if (first) for (let j = i; j < to && S.items[j].g === it.g; j += 1) span += 1
      const na = ev.lv[i] === 'na'
      const crit = it.num ? (
        <>
          <div className="num">
            {na ? <span>해당 없음 (N/A)</span> : (
              <>
                <input type="number" step="any" value={ev.num[it.num] ?? ''} onChange={(e) => set({ num: { ...ev.num, [it.num as string]: e.target.value } })} />
                <span>{it.unit}</span>
              </>
            )}
            <label className="nab"><input type="checkbox" checked={na} onChange={(e) => setLv(i, e.target.checked ? 'na' : null)} />N/A</label>
          </div>
          {!na && <div className="note">{hint(it, S.max)}</div>}
        </>
      ) : (
        <FilterSelect
          compact
          label="평가 등급"
          className="h-7 w-full justify-between gap-1 rounded-[3px] border-[#cfd5db] bg-white px-1.5 text-[12.5px] print:border-0 print:bg-transparent print:px-0 print:[&>svg]:hidden"
          value={ev.lv[i] == null ? '' : String(ev.lv[i])}
          options={['', ...(it.lv ?? []).map((_, k2) => String(k2)), 'na']}
          format={(v) => (v === '' ? '선택' : v === 'na' ? '해당 없음 (N/A)' : `${(it.lv ?? [])[+v]} (${fmt(S.max * RATE[+v])}점)`)}
          onChange={(v) => setLv(i, v === '' ? null : v === 'na' ? 'na' : +v)}
        />
      )
      return (
        <tr key={i}>
          <td className="c">{i + 1}</td>
          {first && <td className="c" rowSpan={span}>{it.g}</td>}
          <td>{it.n}</td>
          <td>{crit}</td>
          <td className="n score">{na ? 'N/A' : fmt(p[i])}</td>
        </tr>
      )
    })
  }

  function subtotal() {
    const groups = [...new Set(S.items.map((i) => i.g))]
    return (
      <>
        {groups.map((grp) => {
          let v = 0
          let m = 0
          let na = 0
          S.items.forEach((it, i) => { if (it.g === grp) { const x = p[i]; if (x === 'NA') na += 1; else { m += S.max; if (isN(x)) v += x } } })
          return <tr key={grp}><th colSpan={3}>{grp} 소계</th><td className="n">{m}점 만점{na ? ` (N/A ${na}개 제외)` : ''}</td><td className="n score">{fmt(v)}</td></tr>
        })}
        <tr><th colSpan={3}>원점수</th><td className="n">{r.m}점 만점{r.na ? ` (N/A ${r.na}개 제외)` : ''}</td><td className="n score">{fmt(r.v)}</td></tr>
        <tr><th colSpan={3}>총점 (100점 환산)</th><td className="n">원점수 ÷ {r.m} × 100</td><td className="n score">{fmt(t)}</td></tr>
      </>
    )
  }

  const head = (
    <table className="f"><tbody>
      <tr>
        <th>업체명</th>
        <td>
          <FilterSelect
            compact
            search
            label="업체"
            className="h-7 w-full justify-between gap-1 rounded-[3px] border-[#cfd5db] bg-white px-1.5 text-[12.5px] print:border-0 print:bg-transparent print:px-0 print:[&>svg]:hidden"
            value={ev.sup}
            options={db.sup.map((x) => x.id)}
            format={(id) => {
              const x = db.sup.find((item) => item.id === id)
              return x ? `[${x.type}] ${x.name}` : id
            }}
            onChange={(id) => {
              const sup = db.sup.find((x) => x.id === id)
              if (!sup) return
              if (sup.type !== ev.type) onChange({ ...ev, sup: sup.id, type: sup.type, lv: SETS[sup.type].items.map(() => null), num: {}, imp: [] })
              else set({ sup: sup.id })
            }}
          />
        </td>
        <th>공급품목</th><td>{s?.item}</td>
      </tr>
      <tr>
        <th>평가구분</th>
        <td>
          <FilterSelect compact label="평가구분" className="h-7 w-full justify-between gap-1 rounded-[3px] border-[#cfd5db] bg-white px-1.5 text-[12.5px] print:border-0 print:bg-transparent print:px-0 print:[&>svg]:hidden" value={ev.kind} options={['정기', '신규', '재평가']} onChange={(kind) => onChange({ ...ev, kind })} />
        </td>
        <th>품질인증 / 인원</th><td>{s?.cert || ''}{s?.certTo ? ` (${s.certTo}까지)` : ''} / {s?.qc ?? ''}명</td>
      </tr>
      <tr>
        <th>평가기간</th>
        <td><div className="num"><input type="date" value={ev.from} style={{ width: 'auto' }} onChange={(e) => onChange({ ...ev, from: e.target.value })} />~<input type="date" value={ev.to} style={{ width: 'auto' }} onChange={(e) => onChange({ ...ev, to: e.target.value })} /></div></td>
        <th>평가일 / 평가자</th>
        <td><div className="num"><input type="date" value={ev.date} style={{ width: 'auto' }} onChange={(e) => set({ date: e.target.value })} /><input value={ev.who} placeholder="성명" onChange={(e) => onChange({ ...ev, who: e.target.value })} /></div></td>
      </tr>
    </tbody></table>
  )
  const thead = <thead><tr><th style={{ width: 32 }}>No</th><th style={{ width: 78 }}>구분</th><th style={{ width: 132 }}>평가항목</th><th>평가 결과</th><th style={{ width: 48 }}>점수</th></tr></thead>
  let at = 0
  const pages = S.split.map((n, pi) => {
    const from = at
    at += n
    const last = pi === S.split.length - 1
    return (
      <div className="page" key={pi}>
        {title}
        <p className="sub">{pi + 1} / {nPage} · 평가항목{S.split.length > 1 ? (pi === 0 ? ' (조직·공정)' : ' (품질·실적)') : ''}</p>
        {pi === 0 ? head : <table className="f"><tbody><tr><th>업체명</th><td>{s?.name}</td><th>평가일</th><td>{ev.date}</td></tr></tbody></table>}
        <table className="f">{thead}<tbody>{itemRows(from, at)}</tbody>{last && <tfoot>{subtotal()}</tfoot>}</table>
        {last && <p className="note">점수: 항목별 {RATE.map((x) => fmt(S.max * x)).join(' · ')}점. 실적 항목은 평가기간의 수치를 넣으면 점수가 자동으로 정해진다. 해당 업체에 적용되지 않는 항목은 N/A로 두면 점수에서 빠지고, 나머지 항목 만점을 기준으로 100점 환산한다.</p>}
      </div>
    )
  })
  const setImp = (k: number, patch: Partial<Evaluation['imp'][number]>) => onChange({ ...ev, imp: ev.imp.map((x, j) => (j === k ? { ...x, ...patch } : x)) })

  return (
    <div className="sev-doc"><div className="wrap">
      {pages}
      <div className="page">
        {title}
        <p className="sub">{nPage} / {nPage} · 종합판정 및 개선요구</p>
        <table className="f"><tbody><tr><th>업체명</th><td>{s?.name}</td><th>평가일</th><td>{ev.date}</td></tr></tbody></table>
        <div className="sec">종합판정</div>
        <div className="total">
          <div><b>{fmt(t)}</b><span>총점 / 100</span></div>
          <div><b className={`g-${g}`}>{g || '—'}</b><span>등급</span></div>
          <div><b style={{ fontSize: 20, padding: '6px 0' }}>{fin && g ? addM(ev.date, GNEXT[g]) : '—'}</b><span>다음 평가 예정일</span></div>
        </div>
        <table className="f"><tbody>
          <tr><th>판정</th><td>{fin && g ? GTXT[g] : '모든 항목을 입력(또는 N/A 선택)하면 판정된다.'}</td></tr>
          <tr><th>점수 산출</th><td>원점수 {fmt(r.v)} / {r.m}점{r.na ? ` · N/A ${r.na}개 항목 제외` : ''} → 100점 환산 {fmt(t)}점{r.na > S.items.length / 2 && <> · <b className="g-D">N/A가 절반을 넘어 평가 근거가 부족하다. 항목 적용 여부를 다시 확인한다.</b></>}</td></tr>
        </tbody></table>
        <table className="f">
          <thead><tr><th>등급</th><th>A</th><th>B</th><th>C</th><th>D</th></tr></thead>
          <tbody>
            <tr><th>총점</th><td className="c">90 이상</td><td className="c">80~89</td><td className="c">70~79</td><td className="c">70 미만</td></tr>
            <tr><th>다음 평가</th><td className="c">1년 후</td><td className="c">1년 후</td><td className="c">6개월 후</td><td className="c">3개월 후</td></tr>
          </tbody>
        </table>
        <div className="sec">개선요구 사항 ({fmt(S.max * 0.4)}점 이하 항목 자동 등록)</div>
        <table className="f">
          <thead><tr><th style={{ width: 36 }}>항목</th><th>요구 내용</th><th style={{ width: 120 }}>조치 기한</th><th>조치 결과</th><th style={{ width: 44 }}>완료</th></tr></thead>
          <tbody>
            {ev.imp.length ? ev.imp.map((row, k) => (
              <tr key={row.i}>
                <td className="c">{row.i + 1}</td>
                <td><input value={row.text} onChange={(e) => setImp(k, { text: e.target.value })} /></td>
                <td><input type="date" value={row.due} onChange={(e) => setImp(k, { due: e.target.value })} /></td>
                <td><input value={row.result} onChange={(e) => setImp(k, { result: e.target.value })} /></td>
                <td className="c"><input type="checkbox" checked={row.done} onChange={(e) => setImp(k, { done: e.target.checked })} /></td>
              </tr>
            )) : <tr><td colSpan={5} className="c">{fmt(S.max * 0.4)}점 이하 항목이 없어 개선요구가 없다.</td></tr>}
          </tbody>
        </table>
        <div className="sec">평가자 종합의견</div>
        <textarea value={ev.opinion} onChange={(e) => onChange({ ...ev, opinion: e.target.value })} />
        <div className="sec">결재</div>
        <table className="f sign">
          <thead><tr><th>작성</th><th>검토</th><th>승인</th></tr></thead>
          <tbody><tr>{(['w', 'r', 'a'] as const).map((k) => (
            <td key={k} className="c"><input value={ev.sign[k] ?? ''} placeholder="성명" style={{ textAlign: 'center' }} onChange={(e) => onChange({ ...ev, sign: { ...ev.sign, [k]: e.target.value } })} /></td>
          ))}</tr></tbody>
        </table>
      </div>
    </div></div>
  )
}

