'use client'

import { useEffect, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { ClipboardList, ImagePlus, Layers, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import {
  THICKNESS_ELEMENTS, THICKNESS_LABELS, THICKNESS_MAX_LAYERS, THICKNESS_MAX_VALUES, baseFromMaterial, collimatorNumber, collimatorText, defaultThicknessLot, emptyThicknessSheet,
  layersFromSpec, outOfRange, thicknessJudge, thicknessStats, type ThicknessLayer, type ThicknessSheet,
} from '@/lib/plating-thickness'
import { cn } from '@/lib/utils'
import type { Report } from './sheet-parts'

const FIELD = 'h-10 w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-sm font-medium text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100'
/** 카드 안 입력칸 이름표 */
const LABEL = 'flex flex-col gap-1.5 text-xs font-semibold tracking-wide text-slate-500'

/** 도금두께 입력 창: 성적서 한 장(초물·종물 …)마다 LOT·날짜·도금 층과 1~20번 측정값을 적는다. */
export function ThicknessDialog({ report, onClose, onSave }: {
  report: Report
  onClose: () => void
  onSave: (sheets: ThicknessSheet[]) => void
}) {
  const newSheet = (label: string) => emptyThicknessSheet({
    label,
    lotNo: defaultThicknessLot(report.lotNo, report.lotRange),
    date: report.issuedOn,
    base: baseFromMaterial(report.material),
    spec: report.platingSpec,
  })
  // 관리범위는 성적서의 도금스펙에서 가져온다. 도금스펙에 있는 원소는 열 때마다 지금 스펙으로 맞춘다.
  const specLayers = layersFromSpec(report.platingSpec)
  const specOf = (element: string) => specLayers.find((layer) => layer.element === element)
  const withSpec = (layer: ThicknessLayer): ThicknessLayer => {
    const spec = specOf(layer.element)
    return spec ? { ...layer, min: spec.min, max: spec.max } : layer
  }
  const [sheets, setSheets] = useState<ThicknessSheet[]>(() => (report.thickness?.length
    ? report.thickness.map((item) => ({ ...item, layers: item.layers.map(withSpec) }))
    : [newSheet('초물')]))
  const [activeId, setActiveId] = useState(sheets[0]?.id ?? '')
  const sheet = sheets.find((item) => item.id === activeId) ?? sheets[0]

  // FUNC 목록: MEASURE 는 항상 있고, 목록에서 추가한 이름은 설정에 저장돼 다음에도 나온다.
  const [funcs, setFuncs] = useState<string[]>([])
  useEffect(() => {
    fetch('/api/config?name=thickness-funcs')
      .then((response) => response.json())
      .then((body) => setFuncs(Array.isArray(body.data) ? body.data : []))
      .catch(() => {})
  }, [])

  function update(partial: Partial<ThicknessSheet>) {
    setSheets((current) => current.map((item) => (item.id === sheet.id ? { ...item, ...partial } : item)))
  }

  function updateLayer(index: number, partial: Partial<ThicknessLayer>) {
    update({ layers: sheet.layers.map((layer, i) => (i === index ? { ...layer, ...partial } : layer)) })
  }

  function addLayer() {
    const element = THICKNESS_ELEMENTS.find((name) => !sheet.layers.some((layer) => layer.element === name)) ?? ''
    update({ layers: [...sheet.layers, withSpec({ element, min: '', max: '', values: [] })] })
  }

  /** 도금 순서 칸에서 원소를 고른다. 이미 다른 층에 있는 원소면 두 층의 자리를 바꾼다 (측정값도 같이 옮겨진다). */
  function pickElement(index: number, element: string) {
    if (!element || element === sheet.layers[index].element) return
    const other = sheet.layers.findIndex((layer) => layer.element === element)
    if (other < 0) return updateLayer(index, withSpec({ ...sheet.layers[index], element, min: '', max: '' }))
    update({ layers: sheet.layers.map((layer, i) => (i === index ? sheet.layers[other] : i === other ? sheet.layers[index] : layer)) })
  }

  function setValue(layer: number, row: number, value: string) {
    const values = Array.from({ length: Math.max(sheet.layers[layer].values.length, row + 1) }, (_, i) => sheet.layers[layer].values[i] ?? '')
    values[row] = value
    updateLayer(layer, { values: trimEnd(values) })
  }

  /** 엑셀·측정기에서 여러 줄(탭이면 여러 층)을 붙여 넣으면 이 칸부터 아래로 채운다. */
  function paste(event: ClipboardEvent<HTMLInputElement>, layer: number, row: number) {
    const text = event.clipboardData.getData('text')
    if (!/[\n\t]/.test(text.trim())) return
    event.preventDefault()
    const lines = text.replace(/\r/g, '').split('\n').filter((line, index, all) => line.trim() || index < all.length - 1)
    update({
      layers: sheet.layers.map((item, layerIndex) => {
        const column = layerIndex - layer
        if (column < 0) return item
        const values = Array.from({ length: THICKNESS_MAX_VALUES }, (_, i) => item.values[i] ?? '')
        let touched = false
        lines.forEach((line, offset) => {
          const cellValue = line.split('\t')[column]
          if (cellValue === undefined || row + offset >= THICKNESS_MAX_VALUES) return
          values[row + offset] = cellValue.trim().replace(/[^0-9.\-]/g, '')
          touched = true
        })
        return touched ? { ...item, values: trimEnd(values) } : item
      }),
    })
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>, layer: number, row: number) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    document.querySelector<HTMLInputElement>(`[data-thickness-cell="${layer}-${event.shiftKey ? row - 1 : row + 1}"]`)?.focus()
  }

  function addSheet(label: string) {
    const next = { ...newSheet(label), layers: sheet ? sheet.layers.map((layer) => ({ ...layer, values: [] })) : newSheet(label).layers }
    setSheets((current) => [...current, next])
    setActiveId(next.id)
  }

  function removeSheet(id: string) {
    const rest = sheets.filter((item) => item.id !== id)
    setSheets(rest)
    if (id === activeId) setActiveId(rest[0]?.id ?? '')
  }

  const usedLabels = new Set(sheets.map((item) => item.label))
  const nextLabel = THICKNESS_LABELS.find((label) => !usedLabels.has(label)) ?? ''

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent overlayClassName="z-[80]" className="z-[80] flex max-h-[92dvh] w-[min(96vw,60rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-none">
        <DialogHeader className="flex-row items-center gap-3 border-b px-6 py-4 text-left">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-sm">
            <Layers className="size-5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-[17px] font-bold tracking-tight text-slate-900">도금두께 입력</DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-slate-500">
              {[report.customer, report.product || report.spec, report.platingSpec].filter(Boolean).join(' · ') || '성적서 정보를 먼저 적으면 기본값이 채워집니다'}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-1.5 border-b bg-white px-6 py-3">
          {sheets.map((item) => (
            <span key={item.id} className={cn('inline-flex items-center rounded-lg border text-sm', item.id === sheet?.id ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-slate-200 text-slate-600')}>
              <button type="button" className="px-3 py-1.5 font-semibold" onClick={() => setActiveId(item.id)}>
                {item.label || '구분 없음'}
                <span className="ml-1.5 font-normal text-slate-400">{item.lotNo}</span>
              </button>
              <button type="button" aria-label={`${item.label} 삭제`} className="pr-2 text-slate-400 hover:text-rose-600" onClick={() => removeSheet(item.id)}>
                <X className="size-3.5" />
              </button>
            </span>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => addSheet(nextLabel)}>
            <Plus className="size-4" /> 한 장 추가{nextLabel ? ` (${nextLabel})` : ''}
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-50/70 px-6 py-5">
          {!sheet ? (
            <p className="py-16 text-center text-sm text-slate-500">도금두께 성적서가 없습니다. 위에서 한 장 추가하세요. (모두 지우고 저장하면 성적서에 붙지 않습니다)</p>
          ) : (
            <div className="flex flex-col gap-4">
              {/* 측정 정보: 왼쪽은 성적서 머리글, 오른쪽은 측정기 출력의 오른쪽 칸(FUNC · COL · 도금 순서/소재 · SEC) */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-3">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-blue-100 text-blue-600"><ClipboardList className="size-4" /></span>
                  <h4 className="text-sm font-bold text-slate-900">측정 정보</h4>
                </div>
                <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_12rem_10rem]">
                  <div className="grid content-start gap-4 sm:grid-cols-2">
                    <label className={LABEL}>
                      업체명
                      <input value={sheet.customer ?? report.customer} onChange={(event) => update({ customer: event.target.value })} className={FIELD} />
                    </label>
                    <label className={LABEL}>
                      품명
                      <input value={sheet.product ?? (report.product || report.spec)} onChange={(event) => update({ product: event.target.value })} className={FIELD} />
                    </label>
                    <div className={cn(LABEL, 'sm:col-span-2')}>
                      구분
                      <div className="flex gap-1.5">
                        {['', ...THICKNESS_LABELS].map((label) => (
                          <button
                            key={label || 'none'}
                            type="button"
                            aria-pressed={sheet.label === label}
                            onClick={() => update({ label })}
                            className={cn('h-10 flex-1 rounded-lg border text-sm font-semibold transition', sheet.label === label ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50')}
                          >
                            {label || '없음'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className={LABEL}>
                      LOT NO
                      <input value={sheet.lotNo} onChange={(event) => update({ lotNo: event.target.value })} className={FIELD} placeholder="260914-01" />
                    </label>
                    <label className={LABEL}>
                      DATE
                      <input type="date" value={sheet.date} onChange={(event) => update({ date: event.target.value })} className={FIELD} />
                    </label>
                  </div>

                  <div className="flex flex-col gap-4 md:border-l md:border-slate-100 md:pl-5">
                    <div className={LABEL}>
                      FUNC
                      <SearchableCombobox
                        configName="thickness-funcs"
                        options={['MEASURE', ...funcs.filter((name) => name !== 'MEASURE')]}
                        onOptionsChange={setFuncs}
                        value={sheet.func ?? 'MEASURE'}
                        onChange={(func) => update({ func })}
                        listAll
                        clearable={false}
                        appearance="form"
                        className="font-medium tracking-normal"
                      />
                    </div>
                    <label className={LABEL}>
                      COL
                      <span className="flex items-center gap-2">
                        <input value={collimatorNumber(sheet.collimator)} inputMode="decimal" onChange={(event) => update({ collimator: collimatorNumber(event.target.value) })} onBlur={() => update({ collimator: collimatorText(sheet.collimator) })} className={cn(FIELD, 'bg-white')} placeholder="0.100" />
                        <span className="text-sm text-slate-500">mm</span>
                      </span>
                    </label>
                    <label className={LABEL}>
                      SEC (초)
                      <input value={sheet.seconds} inputMode="numeric" onChange={(event) => update({ seconds: event.target.value.replace(/\D/g, '') })} className={cn(FIELD, 'bg-white')} placeholder="15" />
                    </label>
                  </div>

                  <div className={LABEL}>
                    도금 순서 / 소재
                    <div className="flex flex-1 flex-col divide-y divide-slate-300 rounded-lg border border-slate-200 bg-white">
                      {sheet.layers.map((layer, index) => (
                        <div key={index} className="flex flex-1 items-center gap-1 px-2 py-1">
                          <Select value={layer.element} onValueChange={(value) => pickElement(index, String(value ?? ''))}>
                            <SelectTrigger aria-label={`${index + 1}번째 도금`} className="h-8 flex-1 justify-center border-0 bg-transparent text-sm font-bold text-slate-900 shadow-none">
                              <span>{layer.element || '선택'}</span>
                            </SelectTrigger>
                            <SelectContent className="min-w-28">
                              <SelectGroup>
                                {THICKNESS_ELEMENTS.map((name) => <SelectItem key={name} value={name} className="py-2 font-semibold">{name}</SelectItem>)}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                          {sheet.layers.length > 1 && (
                            <button type="button" aria-label="층 삭제" className="text-slate-300 hover:text-rose-600" onClick={() => update({ layers: sheet.layers.filter((_, i) => i !== index) })}>
                              <X className="size-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      <input value={sheet.base} onChange={(event) => update({ base: event.target.value })} className="min-h-10 w-full flex-1 rounded-b-lg bg-slate-50 text-center text-sm font-bold text-slate-900 outline-none focus:bg-blue-50" placeholder="소재 (Al)" aria-label="소재" />
                    </div>
                    {sheet.layers.length < THICKNESS_MAX_LAYERS && (
                      <button type="button" className="self-start text-xs font-semibold text-blue-600 hover:underline" onClick={addLayer}>+ 도금 층 추가</button>
                    )}
                  </div>
                </div>
              </section>

              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-teal-50/70 to-white px-5 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-600"><Layers className="size-4" /></span>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-900">도금 층 · 관리범위 <span className="font-normal text-slate-400">(위층부터)</span></h4>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {specLayers.length
                        ? <>도금스펙 <b className="text-slate-700">{report.platingSpec}</b> 에서 자동으로 들어갑니다</>
                        : '성적서에 도금스펙이 없어 관리범위를 직접 적어야 합니다'}
                    </p>
                  </div>
                  </div>
                  {sheet.layers.length < THICKNESS_MAX_LAYERS && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addLayer}
                    >
                      <Plus className="size-4" /> 층 추가
                    </Button>
                  )}
                </div>
                <div className="flex flex-col gap-2.5 p-5">
                {sheet.layers.map((layer, index) => {
                  const fromSpec = !!specOf(layer.element)
                  return (
                    <div key={index} className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2">
                      <Select
                        value={layer.element}
                        onValueChange={(value) => {
                          const element = String(value ?? '')
                          if (element && element !== layer.element) updateLayer(index, withSpec({ ...layer, element, min: '', max: '' }))
                        }}
                      >
                        <SelectTrigger aria-label="도금 원소" className="h-10 w-24 rounded-lg border-slate-200 bg-white px-3 text-[15px] font-extrabold text-slate-900 focus-visible:border-blue-500 focus-visible:ring-4 focus-visible:ring-blue-100">
                          <span className={cn(!layer.element && 'font-normal text-slate-400')}>{layer.element || '선택'}</span>
                        </SelectTrigger>
                        <SelectContent className="min-w-28">
                          <SelectGroup>
                            {THICKNESS_ELEMENTS.map((name) => {
                              const used = name !== layer.element && sheet.layers.some((other) => other.element === name)
                              return (
                                <SelectItem key={name} value={name} disabled={used} className="py-2">
                                  <span className="font-semibold">{name}</span>
                                  {used && <span className="ml-auto pl-3 text-xs text-slate-400">사용 중</span>}
                                </SelectItem>
                              )
                            })}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      <input value={layer.min} readOnly={fromSpec} inputMode="decimal" onChange={(event) => updateLayer(index, { min: event.target.value })} className={cn(FIELD, 'w-28', fromSpec && 'bg-slate-50 text-slate-600')} placeholder="최소 ㎛" aria-label="관리범위 최소" />
                      <span className="text-slate-400">~</span>
                      <input value={layer.max} readOnly={fromSpec} inputMode="decimal" onChange={(event) => updateLayer(index, { max: event.target.value })} className={cn(FIELD, 'w-28', fromSpec && 'bg-slate-50 text-slate-600')} placeholder="최대 ㎛" aria-label="관리범위 최대" />
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', fromSpec ? 'bg-teal-100 text-teal-700' : 'bg-amber-100 text-amber-700')}>{fromSpec ? '도금스펙' : '직접 입력'}</span>
                      {sheet.layers.length > 1 && (
                        <button type="button" aria-label="층 삭제" className="ml-auto text-slate-400 hover:text-rose-600" onClick={() => update({ layers: sheet.layers.filter((_, i) => i !== index) })}>
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  )
                })}
                </div>
              </section>

              <section className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><ImagePlus className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-slate-900">측정기 화면 그림 <span className="font-normal text-slate-400">(선택)</span></h4>
                  <p className="mt-0.5 text-xs text-slate-500">성적서 오른쪽 아래에 들어갑니다. 안 넣으면 기본 그림이 들어가요.</p>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sheet.image || '/thickness-xrf.png'} alt="측정기 화면" className="h-12 w-16 rounded-md border object-cover" />
                <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  {sheet.image ? '바꾸기' : '다른 그림 넣기'}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (!file) return
                      try { update({ image: await shrinkImage(file) }) } catch { /* 그림을 읽지 못하면 그대로 둔다 */ }
                    }}
                  />
                </label>
                {sheet.image && (
                  <button type="button" aria-label="그림 지우기" className="text-slate-400 hover:text-rose-600" onClick={() => update({ image: undefined })}>
                    <Trash2 className="size-4" />
                  </button>
                )}
              </section>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h4 className="mb-1 text-sm font-bold text-slate-900">측정값 <span className="font-normal text-slate-400">(최대 {THICKNESS_MAX_VALUES}개 · 엑셀이나 측정기에서 여러 줄을 복사해 붙여 넣으면 아래로 채워집니다)</span></h4>
                <div className="mb-3 flex flex-wrap gap-2 text-xs">
                  {sheet.layers.map((layer, index) => {
                    const stats = thicknessStats(layer.values)
                    const judge = thicknessJudge(layer)
                    return (
                      <span key={index} className={cn('rounded-full px-2.5 py-1 font-semibold tabular-nums', judge === 'FAIL' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600')}>
                        {layer.element || '층'} · {stats ? `n=${stats.count} · 평균 ${stats.mean.toFixed(3)} · 표준편차 ${stats.sd.toFixed(3)}` : '값 없음'}{judge ? ` · ${judge}` : ''}
                      </span>
                    )
                  })}
                </div>
                <table className="border-separate border-spacing-1 text-center text-sm">
                  <thead>
                    <tr>
                      <th className="w-10 text-xs font-semibold text-slate-500">No</th>
                      {sheet.layers.map((layer, index) => <th key={index} className="w-32 text-xs font-semibold text-slate-500">{layer.element || '층'} (㎛)</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {/* 기본 5칸. 마지막 칸까지 채우면 한 칸씩 더 나온다 (최대 20칸). */}
                    {Array.from({ length: Math.min(THICKNESS_MAX_VALUES, Math.max(5, ...sheet.layers.map((layer) => layer.values.length)) + (sheet.layers.some((layer) => layer.values.length >= 5) ? 1 : 0)) }, (_, row) => (
                      <tr key={row}>
                        <td className="text-xs text-slate-400 tabular-nums">{row + 1}</td>
                        {sheet.layers.map((layer, index) => {
                          const value = layer.values[row] ?? ''
                          return (
                            <td key={index}>
                              <input
                                data-thickness-cell={`${index}-${row}`}
                                value={value}
                                inputMode="decimal"
                                onChange={(event) => setValue(index, row, event.target.value)}
                                onPaste={(event) => paste(event, index, row)}
                                onKeyDown={(event) => onKeyDown(event, index, row)}
                                className={cn(FIELD, 'h-8 text-center tabular-nums', outOfRange(value, layer) && 'border-rose-400 bg-rose-50 text-rose-700')}
                              />
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t bg-white px-6 py-3">
          <Button type="button" variant="outline" onClick={onClose}>취소</Button>
          <Button type="button" onClick={() => onSave(sheets)}>저장</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** 측정기 화면 그림을 가로 640px 이하 JPEG 로 줄여 data URL 로 만든다 (성적서 데이터에 같이 저장하므로 작게). */
async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 640 / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.8)
}

function trimEnd(values: string[]) {
  const out = [...values]
  while (out.length && !out[out.length - 1].trim()) out.pop()
  return out
}
