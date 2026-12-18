'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { grade, type Val } from '@/lib/customer-satisfaction'
import { cn } from '@/lib/utils'

/**
 * 화면은 ERP 모양(섹션 카드 · 공용 표 색 · 알약 선택 · 다크 모드), 인쇄는 결재칸이 있는 문서 양식(WR-COP-0302).
 */
export const CS_CSS = `
.cs-doc .paper{display:flex;flex-direction:column;gap:16px}
.cs-doc .paper+.paper{margin-top:16px}
.cs-doc .cs-sec,.cs-doc .dh,.cs-doc .cs-intro{background:var(--card);border:1px solid var(--border);border-radius:16px;box-shadow:0 1px 2px rgba(15,23,42,.05)}
.cs-doc .cs-sec{padding:20px;min-width:0}
.cs-doc .cs-sec>h3{margin:0 0 14px;font-size:15px;font-weight:700;color:var(--foreground)}
.cs-doc .dh{display:flex;justify-content:space-between;gap:16px;padding:16px 20px}
.cs-doc .dh h2{font-size:18px;font-weight:800;margin:2px 0 6px;letter-spacing:-.01em}
.cs-doc .meta{font-size:13px;color:var(--muted-foreground)}
.cs-doc .dh input[type=date]{height:32px;border:1px solid var(--border);border-radius:8px;background:var(--background);color:var(--foreground);padding:0 8px}
.cs-doc .sign{border-collapse:collapse;font-size:12px;text-align:center;align-self:flex-start;flex-shrink:0}
.cs-doc .sign td,.cs-doc .sign th{border:1px solid var(--border);padding:3px 8px;min-width:64px}
.cs-doc .sign th{background:color-mix(in oklab,var(--muted) 60%,transparent);font-weight:600;color:var(--muted-foreground)}
.cs-doc .sign td{height:42px}
.cs-doc .cs-intro{padding:16px 20px;font-size:14px;line-height:1.7;margin:0}
.cs-doc .hint{font-size:13px;color:var(--muted-foreground);margin:6px 0 8px;line-height:1.6}
.cs-doc .small{font-size:12.5px;color:var(--muted-foreground)}
.cs-doc .scroll{overflow-x:auto}
.cs-doc table.f{width:100%;border-collapse:collapse;font-size:13.5px}
.cs-doc table.f th{background:color-mix(in oklab,var(--muted) 60%,transparent);color:var(--muted-foreground);font-weight:600;font-size:13px;text-align:center;white-space:nowrap;padding:8px 10px;border-bottom:1px solid var(--border)}
.cs-doc table.f td{padding:7px 10px;vertical-align:middle;border-bottom:1px solid color-mix(in oklab,var(--border) 65%,transparent)}
.cs-doc table.f tbody tr:hover td{background:color-mix(in oklab,var(--muted) 30%,transparent)}
.cs-doc table.f td.c{text-align:center}.cs-doc table.f td.r{text-align:right;font-variant-numeric:tabular-nums}
.cs-doc .paper input:not([type=radio]):not([type=checkbox]),.cs-doc .paper textarea,.cs-doc .paper .cs-none{width:100%;border:1px solid var(--border);background:var(--background);color:var(--foreground);border-radius:8px;padding:6px 8px;font-size:13.5px;outline:none;transition:border-color .15s,box-shadow .15s}
.cs-doc .paper .dh input[type=date]{width:150px!important}
.cs-doc .paper input:focus,.cs-doc .paper textarea:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.18)}
.cs-doc .paper textarea{min-height:76px;resize:vertical;line-height:1.6}
.cs-doc .paper input.n:not([type=radio]):not([type=checkbox]){text-align:center;font-variant-numeric:tabular-nums;font-weight:600;min-width:0;padding:4px 2px;background:transparent;border-color:transparent}
.cs-doc .paper input.n:not([type=radio]):not([type=checkbox]):hover{border-color:var(--border);background:var(--background)}
.cs-doc .paper input.n:not([type=radio]):not([type=checkbox]):placeholder-shown:not(:focus){border:1px dashed color-mix(in oklab,var(--border) 90%,transparent)}
.cs-doc .paper input.n::placeholder{color:var(--muted-foreground);opacity:.45;font-weight:400}
.cs-doc .paper input.n:not([type=radio]):not([type=checkbox]):focus{background:var(--background);text-align:right}
.cs-doc table.kpi-t{table-layout:fixed}
.cs-doc table.kpi-t td{text-align:center;padding:3px 2px}
.cs-doc table.kpi-t tbody tr:not(.sum) td:nth-child(-n+2){text-align:left;padding-left:8px}
.cs-doc table.kpi-t tbody tr:not(.sum) td.c{text-align:center;padding-left:2px}
.cs-doc .cs-cell{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:46px}
.cs-doc .cs-val{display:block;width:100%;text-align:center;font-variant-numeric:tabular-nums;font-weight:700;font-size:13.5px;padding:4px 2px}
.cs-doc table.kpi-t tr.sum td{font-variant-numeric:tabular-nums}
.cs-doc table.kpi-t tr.sum td.lab{font-weight:600;color:var(--muted-foreground)}
.cs-doc .paper input:disabled,.cs-doc .paper textarea:disabled{border-color:transparent;background:transparent;cursor:default;opacity:1}
.cs-doc .cs-choice{display:inline-flex;cursor:pointer;margin:0 3px}
.cs-doc .cs-choice input{position:absolute;opacity:0;width:1px;height:1px}
.cs-doc .cs-choice span{display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:30px;padding:0 12px;border:1px solid var(--border);border-radius:8px;background:var(--background);font-size:13px;font-weight:600;color:var(--muted-foreground);transition:all .12s}
.cs-doc .cs-choice:hover span{border-color:#60a5fa;color:var(--foreground)}
.cs-doc .cs-choice input:checked+span{background:#2563eb;border-color:#2563eb;color:#fff}
.cs-doc .cs-choice input:focus-visible+span{outline:2px solid #93c5fd;outline-offset:1px}
.cs-doc .cs-choice input:disabled+span{cursor:default}
.cs-doc .g{display:inline-flex;justify-content:center;min-width:24px;padding:1px 7px;border-radius:6px;font-weight:700;font-size:12px}
.cs-doc .gA{background:#dbeafe;color:#1d4ed8}.cs-doc .gB{background:#d1fae5;color:#047857}.cs-doc .gC{background:#fef3c7;color:#b45309}.cs-doc .gD{background:#ffedd5;color:#c2410c}.cs-doc .gE,.cs-doc .gF{background:#fee2e2;color:#dc2626}
.dark .cs-doc .gA{background:rgba(59,130,246,.18);color:#93c5fd}.dark .cs-doc .gB{background:rgba(16,185,129,.18);color:#6ee7b7}.dark .cs-doc .gC{background:rgba(245,158,11,.18);color:#fcd34d}.dark .cs-doc .gD{background:rgba(249,115,22,.18);color:#fdba74}.dark .cs-doc .gE,.dark .cs-doc .gF{background:rgba(239,68,68,.2);color:#fca5a5}
.cs-doc .bad{color:#e11d48;font-weight:700}.cs-doc .ok{color:#059669;font-weight:700}
.cs-doc .kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:0 0 14px}
.cs-doc .kp div{border:1px solid var(--border);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column-reverse;gap:8px}
.cs-doc .kp b{display:block;font-size:28px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.cs-doc .kp span{font-size:13px;font-weight:600;color:var(--muted-foreground)}
.cs-doc .bar{display:grid;grid-template-columns:130px minmax(0,1fr) 54px;gap:10px;align-items:center;font-size:13.5px;margin:8px 0}
.cs-doc .bar .tr{position:relative;background:var(--muted);height:10px;border-radius:99px}
.cs-doc .bar i{display:block;height:10px;background:#3b82f6;border-radius:99px}
.cs-doc .bar .tg{position:absolute;top:-4px;bottom:-4px;width:2px;background:#e11d48}
.cs-doc .gantt td.m{cursor:pointer;width:38px;padding:0}
.cs-doc .gantt td.m span{display:block;height:22px;margin:3px;border-radius:6px;background:var(--muted)}
.cs-doc .gantt td.m:hover span{box-shadow:inset 0 0 0 2px #60a5fa}
.cs-doc .gantt td.m.on span{background:#2563eb}
.cs-doc .qcat td{background:color-mix(in oklab,#3b82f6 10%,var(--card))!important;font-weight:700;font-size:13px}
.cs-doc .link{display:inline-block;margin-left:5px;padding:0 6px;border-radius:5px;background:#dbeafe;color:#1d4ed8;font-size:11px;font-weight:700;vertical-align:middle}
.dark .cs-doc .link{background:rgba(59,130,246,.18);color:#93c5fd}
.cs-doc .auto td{background:color-mix(in oklab,#3b82f6 5%,transparent)}
.cs-doc tr.sum td{background:color-mix(in oklab,var(--muted) 70%,transparent)!important}
.cs-print-only{display:none}
@page cs-a4{size:A4;margin:10mm}
@page cs-land{size:A4 landscape;margin:8mm}
@media print{
 body.cs-printing .app-shell>aside,body.cs-printing .app-shell-column>header,body.cs-printing .no-print,body.cs-printing .cs-noprint{display:none!important}
 body.cs-printing .app-shell-column>div{display:block!important;height:auto!important;min-height:0!important;overflow:visible!important}
 body.cs-printing .app-shell-column>.no-print{display:none!important}
 body.cs-printing .app-shell,body.cs-printing .app-shell-column,body.cs-printing .app-shell-main{display:block!important;height:auto!important;min-height:0!important;overflow:visible!important;padding:0!important;background:#fff!important;background-image:none!important}
 html:has(body.cs-printing),body.cs-printing{height:auto!important;overflow:visible!important;background:#fff!important}
 body.cs-printing .cs-root{padding:0!important;margin:0!important;max-width:none!important;gap:0!important}
 body.cs-printing{page:cs-a4}
 body.cs-printing:has(.cs-doc .paper.land){page:cs-land}
 .cs-doc{--card:#fff;--background:#fff;--foreground:#14202e;--muted:#eef3f8;--muted-foreground:#5b6b7b;--border:#9aa7b4;color:#14202e}
 .cs-doc .paper{display:block;break-after:page}
 .cs-doc .paper:last-child{break-after:auto}
 .cs-doc .paper+.paper{margin-top:0}
 .cs-doc .cs-sec,.cs-doc .cs-intro{border:0;box-shadow:none;border-radius:0;padding:0;margin:14px 0 0}
 .cs-doc .cs-sec>h3{color:#0a2540;border-left:4px solid #0a2540;padding-left:9px;margin-bottom:8px;break-after:avoid}
 .cs-doc .dh{border:0;border-bottom:3px solid #0a2540;border-radius:0;box-shadow:none;padding:0 0 12px}
 .cs-doc .dh h2{font-size:26px}
 .cs-doc .sign td,.cs-doc .sign th{border-color:#33414f}
 .cs-doc .sign th{background:#eef3f8;color:#14202e}
 .cs-doc input[type=date]::-webkit-calendar-picker-indicator{display:none}
 .cs-doc input[type=date][data-empty]{visibility:hidden}
 .cs-doc .paper textarea{field-sizing:content}
 /* 평가계획서 · 설문 · 보고서: 촘촘하게. 섹션은 되도록 페이지 중간에서 끊지 않는다 */
 .cs-doc .paper.one .cs-sec{break-inside:avoid}
 .cs-doc .paper.one .kp{gap:6px;margin-bottom:4px}
 .cs-doc .paper.one .kp div{padding:5px 8px;gap:2px;border-radius:6px}
 .cs-doc .paper.one .kp b{font-size:17px}
 .cs-doc .paper.one .kp span{font-size:9.5px}
 .cs-doc .paper.one .bar{font-size:10px;margin:2px 0;grid-template-columns:100px minmax(0,1fr) 40px}
 .cs-doc .paper.one .bar .tr,.cs-doc .paper.one .bar i{height:6px}
 .cs-doc .paper.one .cs-intro{font-size:10.5px;line-height:1.5;margin-top:7px}
 .cs-doc .paper.one .cs-choice span{font-size:10px;padding:0 5px;line-height:1.3}
 .cs-doc .paper.one .g{font-size:9.5px;padding:0 5px}
 .cs-doc .paper.one{zoom:.86}
 .cs-doc .paper.one.land{zoom:1}
 .cs-doc .paper.one.land table.f{width:100%!important;min-width:0!important;table-layout:fixed}
 .cs-doc .paper.one.land table.kpi-t td{padding:2px 1px}
 .cs-doc .paper.one.land .cs-val,.cs-doc .paper.one.land input.n{font-size:11px!important;padding:1px;line-height:1.2}
 .cs-doc .paper.one.land .cs-cell{gap:2px}
 .cs-doc .paper.one.land .g{font-size:9px;padding:0 4px}
 .cs-doc .paper.one .dh{padding-bottom:6px}
 .cs-doc .paper.one .dh h2{font-size:21px;margin:0 0 2px}
 .cs-doc .paper.one .sign td{height:34px}
 .cs-doc .paper.one .cs-sec{margin-top:7px}
 .cs-doc .paper.one .cs-sec>h3{font-size:12.5px;margin-bottom:3px}
 .cs-doc .paper.one table.f{font-size:10px}
 .cs-doc .paper.one table.f th,.cs-doc .paper.one table.f td{padding:1px 3px}
 .cs-doc .paper.one input,.cs-doc .paper.one textarea,.cs-doc .paper.one .cs-pick{font-size:10.5px!important;line-height:1.35!important;min-height:0!important}
 .cs-doc .paper.one table input,.cs-doc .paper.one table .cs-pick{font-size:10px!important}
 .cs-doc .paper.one .hint{font-size:9.5px;margin:2px 0;line-height:1.35}
 .cs-doc .paper.one .small{font-size:9.5px}
 .cs-doc .paper.one .gantt td.m span{height:10px;margin:1px 3px}
 .cs-doc .scroll{overflow:visible}
 .cs-doc table.f{font-size:11px;min-width:0!important}
 .cs-doc table.f th,.cs-doc table.f td{padding:3px 4px;border:1px solid #9aa7b4}
 .cs-doc tr{break-inside:avoid}
 .cs-doc .paper input.n::placeholder{color:transparent}
 .cs-doc .paper input.n{text-align:center!important}
 .cs-doc .cs-cell{min-height:0;gap:1px}
 .cs-doc .paper .cs-pick svg{display:none}
 .cs-doc .paper .cs-pick [role=button]{display:none}
 .cs-doc .paper .cs-pick{height:auto!important;width:auto!important;min-height:0!important;color:inherit!important}
 .cs-doc .paper input,.cs-doc .paper .cs-pick,.cs-doc .paper textarea{border:0!important;padding:0!important;background:transparent!important;box-shadow:none!important;-webkit-appearance:none;appearance:none;resize:none}
 .cs-doc .paper textarea{min-height:0}
 .cs-doc .cs-choice{margin:0}
 .cs-doc .cs-choice span{border:0;background:transparent;min-width:0;height:auto;padding:0 6px;color:#14202e;font-weight:400}
 .cs-doc .cs-choice input:checked+span{background:#14202e;color:#fff;font-weight:700;border-radius:99px}
 .cs-print-only{display:block}
 .cs-doc .gantt td.m.on span,.cs-doc .kp div,.cs-doc .bar i,.cs-doc .cs-choice input:checked+span,.cs-doc .g{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`

/** 섹션 카드 (인쇄할 때는 양식의 소제목) */
export function Section({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('cs-sec', className)}>
      <h3>{title}</h3>
      {children}
    </section>
  )
}

/** 업체 고르기: 검색해서 고르고, 목록에 없으면 새로 추가 */
export function CompanyPick({ value, companies, onChange, onCompanies, disabled, placeholder = '업체 고르기' }: {
  value: string
  companies: string[]
  onChange: (name: string) => void
  onCompanies: (companies: string[]) => void
  disabled?: boolean
  placeholder?: string
}) {
  return (
    <SearchableCombobox
      configName="companies"
      options={companies}
      listAll
      value={value}
      onChange={onChange}
      onOptionsChange={onCompanies}
      placeholder={placeholder}
      clearable={false}
      disabled={disabled}
      className="cs-pick min-w-[150px]"
      listClassName="max-h-60"
    />
  )
}

/** 등급 표시 */
export function GradeBadge({ v }: { v: Val | undefined }) {
  const g = grade(v)
  return g ? <span className={`g g${g}`}>{g}</span> : null
}

/** 양식 머리: 문서번호 · 제목 · 결재칸 */
export function DocHead({ company, code, title, sub, signs = ['작성', '검토', '검토', '승인'] }: { company: string; code: string; title: string; sub: ReactNode; signs?: string[] }) {
  return (
    <div className="dh">
      <div>
        <div className="meta">{company} · {code} · Rev.3</div>
        <h2>{title}</h2>
        <div className="meta">{sub}</div>
      </div>
      <table className="sign">
        <tbody>
          <tr><th rowSpan={2} style={{ minWidth: 26, writingMode: 'vertical-rl' }}>결재</th>{signs.map((s, i) => <th key={i}>{s}</th>)}</tr>
          <tr>{signs.map((_, i) => <td key={i} />)}</tr>
        </tbody>
      </table>
    </div>
  )
}

/** 글자 칸: 칠 때마다 저장하지 않고, 잠깐 멈추면 부모가 묶어서 저장한다 */
export function TextIn({ value, onChange, disabled, className, placeholder, list }: { value: string; onChange: (value: string) => void; disabled?: boolean; className?: string; placeholder?: string; list?: string }) {
  return <input value={value} disabled={disabled} placeholder={placeholder} list={list} className={className} onChange={(event) => onChange(event.target.value)} />
}

export function Area({ value, onChange, disabled, minHeight }: { value: string; onChange: (value: string) => void; disabled?: boolean; minHeight?: number }) {
  return <textarea value={value} disabled={disabled} style={minHeight ? { minHeight } : undefined} onChange={(event) => onChange(event.target.value)} />
}

/** 숫자 칸: 치는 동안은 글자 그대로 두고(예: "95."), 칸을 벗어날 때 숫자로 바꾼다. 비우면 값 없음 */
export function NumIn({ value, onChange, disabled, className, label, digits }: { value: Val | undefined; onChange: (value: Val) => void; disabled?: boolean; className?: string; label?: string; /** 칸을 벗어나 있을 때 보여 줄 소수점 자리 (95 → 95.0) */ digits?: number }) {
  const [textValue, setTextValue] = useState(value == null ? '' : String(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setTextValue(value == null ? '' : String(value))
  }, [value])
  const commit = () => {
    const trimmed = textValue.trim()
    if (trimmed === '') { onChange(null); return }
    const n = Number(trimmed.replace(/,/g, ''))
    if (Number.isFinite(n)) onChange(n)
    else setTextValue(value == null ? '' : String(value))
  }
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      className={cn('n', className)}
      value={!focused.current && digits != null && value != null ? value.toFixed(digits) : textValue}
      placeholder="–"
      disabled={disabled}
      onFocus={() => { focused.current = true; setTextValue(value == null ? '' : String(value)) }}
      onBlur={() => { focused.current = false; commit() }}
      onKeyDown={(event) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur() }}
      onChange={(event) => setTextValue(event.target.value)}
    />
  )
}

/** 화면 위 도구 줄 (인쇄할 때 숨김) */
export function SheetBar({ children }: { children: ReactNode }) {
  return <div className="cs-noprint mb-3 flex flex-wrap items-center justify-end gap-2">{children}</div>
}
