import { Check, TriangleAlert } from 'lucide-react'
import {
  ProcessCheckRecord,
  ProcessFieldSpec,
  ProcessTemplate,
  answersForDisplay,
  displayProcessAnswer,
  isOutOfRange,
  processValuesRevealed,
  sectionsOf,
} from '@/lib/process-checklist'
import { cn } from '@/lib/utils'

type Point = { id: string; group: string; kind: string; min: number; max: number; value: number | null; text: string; out: boolean }

/** '[건조] 온도', '1차 전압', '액온도', '전류 (한랙 기준)' → 온도, 전압, 온도, 전류 */
function kindOf(label: string) {
  const name = label.replace(/^\s*(\[[^\]]+\]|\d+차)\s*/, '').replace(/\s*\([^)]*\)\s*$/, '').trim() || label
  return name === '액온도' ? '온도' : name
}

/** 상한은 주황, 하한은 파랑. 빨강은 벗어난 값에만 쓴다. */
const LIMITS = [
  { side: 'max', name: '상한', line: 'stroke-orange-300 dark:stroke-orange-700', text: 'fill-orange-500', key: 'border-orange-300 dark:border-orange-700', offset: -7 },
  { side: 'min', name: '하한', line: 'stroke-blue-300 dark:stroke-blue-700', text: 'fill-blue-500', key: 'border-blue-300 dark:border-blue-700', offset: 15 },
] as const

/** 점들을 부드럽게 잇는 SVG 경로. 점 자리에서는 평평해서 그 공정의 값이 그대로 읽힌다. */
function smoothPath(dots: [x: number, y: number][]) {
  return dots.map(([px, py], index) => {
    if (index === 0) return `M ${px} ${py}`
    const [bx, by] = dots[index - 1]
    const mid = (bx + px) / 2
    return `C ${mid} ${by} ${mid} ${py} ${px} ${py}`
  }).join(' ')
}

/** 측정값 글자 자리: 보통 점 위. 상한선에 바짝 붙었으면 점 아래, 위아래가 다 좁으면 점 오른쪽. */
function valueSpot(cx: number, cy: number, top: number, bottom: number) {
  if (cy - top >= 26 || cy < top) return { x: cx, y: cy - 11, textAnchor: 'middle' as const }
  if (bottom - cy > 30) return { x: cx, y: cy + 21, textAnchor: 'middle' as const }
  return { x: cx + 10, y: cy + 5, textAnchor: 'start' as const }
}

/** 한 종류(온도·전압…)의 그래프. 상한선·하한선 사이에 이번 값을 점과 선으로 그린다. */
function KindChart({ points, width }: { points: Point[]; width: number }) {
  const low = Math.min(...points.flatMap((point) => [point.min, point.value ?? point.min]))
  const high = Math.max(...points.flatMap((point) => [point.max, point.value ?? point.max]))
  const y = (value: number) => 178 - ((value - low) / (high - low || 1)) * 148
  const step = width / Math.max(points.length, width > 500 ? 6 : 3)
  const start = (width - step * points.length) / 2
  const x = (index: number) => start + step * (index + 0.5)
  // 상한·하한은 끊지 않고 양끝까지 부드럽게 잇는다.
  const limitDots = (side: 'max' | 'min'): [number, number][] => [
    [start + 6, y(points[0][side])],
    ...points.map((point, index): [number, number] => [x(index), y(point[side])]),
    [start + step * points.length - 6, y(points[points.length - 1][side])],
  ]
  // 기준 띠: 상한 경로를 따라간 뒤 하한 경로를 거꾸로 돌아온다.
  const band = `${smoothPath(limitDots('max'))} ${smoothPath(limitDots('min').reverse()).replace('M', 'L')} Z`

  return (
    <svg viewBox={`0 0 ${width} 220`} className="w-full" role="img" aria-label={`${points[0].kind} 그래프`}>
      <path d={band} className="fill-slate-50 dark:fill-white/5" />
      {LIMITS.map((limit) => (
        <g key={limit.side}>
          <path d={smoothPath(limitDots(limit.side))} fill="none" strokeWidth="2" strokeLinecap="round" className={limit.line} />
          {/* 숫자는 기준이 바뀌는 자리에만 적는다. */}
          {points.map((point, index) => point[limit.side] !== points[index - 1]?.[limit.side] && (
            <text key={point.id} x={x(index)} y={y(point[limit.side]) + limit.offset} textAnchor="middle" className={cn('text-[11px] font-bold tabular-nums', limit.text)}>{point[limit.side]}</text>
          ))}
        </g>
      ))}
      <path d={smoothPath(points.flatMap((point, index): [number, number][] => (point.value == null ? [] : [[x(index), y(point.value)]])))} fill="none" strokeWidth="2" className="stroke-emerald-600" />
      {points.map((point, index) => (
        <g key={point.id}>
          <title>{`${point.group} ${point.kind} ${point.text} (하한 ${point.min} · 상한 ${point.max})`}</title>
          {point.value != null && (
            <>
              <circle cx={x(index)} cy={y(point.value)} r="5" strokeWidth="2.5" className={cn('fill-white dark:fill-slate-900', point.out ? 'stroke-rose-600' : 'stroke-emerald-600')} />
              <text {...valueSpot(x(index), y(point.value), y(point.max), y(point.min))} strokeWidth="4" paintOrder="stroke" className={cn('stroke-white text-[14px] font-extrabold tabular-nums dark:stroke-slate-900', point.out ? 'fill-rose-600' : 'fill-slate-900 dark:fill-white')}>{point.value}</text>
            </>
          )}
          <text x={x(index)} y="214" textAnchor="middle" className="fill-current text-[12px] font-semibold">{point.group}</text>
        </g>
      ))}
    </svg>
  )
}

/**
 * 공정검사 기록 보기: 측정값은 종류(온도·전압·전류…)마다 그래프를 하나씩 그린다.
 * 예/아니오 항목은 그래프 아래에 모두 적고, No·빠진 항목은 위 요약에도 띄운다.
 */
export function ProcessCheckSheet({ record, template, secretReveal }: { record: ProcessCheckRecord; template?: ProcessTemplate; secretReveal: boolean }) {
  const sections = template ? sectionsOf(template) : []
  if (sections.length === 0) return <p className="text-sm text-muted-foreground">점검표 항목을 찾지 못했습니다.</p>

  const fields = sections.flatMap((section) => section.fields)
  const displayed = answersForDisplay(record, fields, secretReveal)
  const revealed = processValuesRevealed(record, secretReveal)
  const isOut = (field: ProcessFieldSpec) => revealed && isOutOfRange(field, record.answers[field.id] ?? '', true)

  const measured = fields.filter((field) => field.type === 'number')
  const yesNo = fields.filter((field) => field.type === 'yesno')
  const outCount = measured.filter(isOut).length
  const failed = sections.flatMap((section) => section.fields
    .filter((field) => field.type === 'yesno' && displayed[field.id] !== 'yes')
    .map((field) => ({ section: section.title, field })))
  const bad = outCount + failed.length > 0

  const ranged = (field: ProcessFieldSpec) => field.min != null && field.max != null && field.max > field.min
  const unranged = measured.filter((field) => !ranged(field))
  const points: Point[] = sections.flatMap((section) => section.fields
    .filter((field) => field.type === 'number' && ranged(field))
    .map((field) => {
      const value = displayed[field.id]
      // 1차·2차처럼 한 공정에 같은 종류가 여럿이면 이름에 붙여 구분한다.
      const order = field.label.match(/^\s*(\d+차)/)?.[1]
      return {
        id: field.id,
        group: [section.title, order].filter(Boolean).join(' '),
        kind: kindOf(field.label),
        min: field.min!,
        max: field.max!,
        value: typeof value === 'number' ? value : null,
        text: displayProcessAnswer(field, value),
        out: isOut(field),
      }
    }))
  const kinds = [...new Set(points.map((point) => point.kind))]


  return (
    <div className="space-y-3">
      <div className={cn('rounded-xl border px-4 py-3', bad ? 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30' : 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30')}>
        <div className="flex items-center gap-3">
          <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-white', bad ? 'bg-rose-600' : 'bg-emerald-600')}>
            {bad ? <TriangleAlert className="size-5" /> : <Check className="size-5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn('block text-lg font-extrabold', bad ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-800 dark:text-emerald-300')}>
              {bad ? [outCount && `기준 이탈 ${outCount}건`, failed.length && `미확인 ${failed.length}건`].filter(Boolean).join(' · ') : '전부 정상'}
            </span>
            <span className="block text-xs text-muted-foreground">측정 {measured.length}개 · 확인 항목 {yesNo.length - failed.length}/{yesNo.length}</span>
          </span>
        </div>
        {failed.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-sm font-semibold text-rose-700 dark:text-rose-300">
            {failed.map(({ section, field }) => <li key={field.id}>{section} · {field.label}: {displayProcessAnswer(field, displayed[field.id])}</li>)}
          </ul>
        )}
      </div>

      {points.length > 0 && (
        <div className="flex justify-end gap-4 text-xs font-semibold text-muted-foreground">
          {LIMITS.map((limit) => <span key={limit.side} className="flex items-center gap-1.5"><span className={cn('w-5 border-t-[3px]', limit.key)} />{limit.name}</span>)}
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-emerald-600" />측정값</span>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {kinds.map((kind) => {
          const shown = points.filter((point) => point.kind === kind)
          const wide = shown.length > 4
          return (
            <section key={kind} className={cn('rounded-xl border px-3 pt-2 pb-1', wide && 'md:col-span-2')}>
              <h3 className="text-sm font-bold">{kind}</h3>
              <KindChart points={shown} width={wide ? 900 : 440} />
            </section>
          )
        })}
      </div>
      {unranged.length > 0 && (
        <p className="text-[13px] text-muted-foreground">
          기준 범위가 없는 항목 — {unranged.map((field) => `${field.label} ${displayProcessAnswer(field, displayed[field.id])}`).join(' · ')}
        </p>
      )}
      <h3 className="pt-1 text-sm font-bold">확인 항목</h3>
      {/* 격자로 놓아 같은 줄의 공정 제목·항목이 나란히 맞는다. */}
      <div className="grid items-start gap-x-4 gap-y-4 rounded-xl border p-3 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((section) => {
          const checks = section.fields.filter((field) => field.type !== 'number')
          if (checks.length === 0) return null
          return (
            <section key={section.id}>
              <h3 className="rounded-md bg-slate-100 px-2.5 py-1 text-[13px] font-bold dark:bg-white/10">{section.title}</h3>
              <ul className="mt-1 px-2.5 text-[12px]">
                {checks.map((field) => (
                  <li key={field.id} className="flex h-6 items-center justify-between gap-2">
                    <span className="truncate text-muted-foreground" title={field.label}>{field.label}</span>
                    {displayed[field.id] === 'yes'
                      ? <Check className="size-4 shrink-0 text-emerald-600" aria-label="Yes" />
                      : <span className={cn('shrink-0 font-bold', field.type === 'yesno' && 'text-destructive')}>{displayProcessAnswer(field, displayed[field.id])}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
