import { PrintSheet, weekdayOf, type SheetApproval } from '@/components/checksheets/print-parts'
import { getCheckerInitial, getDayRange, isDayOffDate } from '@/lib/date-utils'
import { cn } from '@/lib/utils'

type Entry = { day: number; temperature?: string | null; humidity?: string | null; checker?: string | null }
type Limits = { lower: number; upper: number }

const WIDTH = 288
const LABEL = 8
const HEIGHT = 60
const numberOf = (value: string | null | undefined) => (value == null || value === '' || Number.isNaN(Number(value)) ? null : Number(value))

/** 한 가지 값의 월간 꺾은선. 화면의 그래프와 같은 모양(색 상자·제목 알약·점선 기준선)으로 그린다 (단위 mm). */
function MonthLine({ title, unit, color, tint, days, off, values, limits }: { title: string; color: string; tint: string; unit: string; days: number[]; off: (day: number) => boolean; values: (number | null)[]; limits: Limits }) {
  const known = values.filter((value): value is number => value != null)
  const top = Math.ceil((Math.max(limits.upper, ...known) + 5) / 10) * 10
  const bottom = Math.max(0, Math.floor((Math.min(limits.lower, ...known) - 5) / 10) * 10)
  const step = (WIDTH - LABEL) / days.length
  const x = (index: number) => LABEL + step * (index + 0.5)
  const y = (value: number) => 4 + ((top - value) / (top - bottom)) * (HEIGHT - 10)
  const ticks = Array.from({ length: (top - bottom) / 10 + 1 }, (_, index) => bottom + index * 10)
  const points = values.flatMap((value, index) => (value == null ? [] : [{ value, index }]))
  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-[2mm] border px-[3mm] py-[1.5mm]" style={{ backgroundColor: tint, borderColor: color }}>
      <h2 className="flex shrink-0 items-center gap-[1.5mm] text-[9pt]! font-bold">
        <i className="inline-block h-[0.8mm] w-[4mm] rounded-full" style={{ backgroundColor: color }} />
        {title} <span className="font-normal text-slate-600">{unit}</span>
        <span className="ml-[1mm] rounded-full border bg-white px-[2mm] py-[0.3mm] text-[7.5pt] font-bold" style={{ borderColor: color, color }}>관리기준 {limits.lower}~{limits.upper}{unit}</span>
      </h2>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="min-h-0 w-full flex-1" role="img" aria-label={`${title} 월간 추이`}>
        {days.map((day, index) => off(day) && <rect key={day} x={LABEL + step * index} y={2} width={step} height={HEIGHT - 8} fill="#e2e8f0" fillOpacity={0.7} />)}
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={LABEL} x2={WIDTH} y1={y(tick)} y2={y(tick)} stroke="#cbd5e1" strokeWidth={0.15} />
            <text x={LABEL - 1.5} y={y(tick) + 1} textAnchor="end" fontSize={2.8} fill="#475569">{tick}</text>
          </g>
        ))}
        {days.map((day, index) => <text key={day} x={x(index)} y={HEIGHT - 2} textAnchor="middle" fontSize={2.8} fill="#475569">{day}</text>)}
        {([['상한', limits.upper], ['하한', limits.lower]] as const).filter(([, value]) => value > bottom || value > 0).map(([label, value]) => (
          <g key={label}>
            <line x1={LABEL} x2={WIDTH} y1={y(value)} y2={y(value)} stroke="#dc2626" strokeWidth={0.3} strokeDasharray="2 1.2" />
            <text x={LABEL + 1} y={y(value) - 1.2} fontSize={2.8} fontWeight={700} fill="#0f172a">{label} {value}{unit}</text>
          </g>
        ))}
        <polyline points={points.map(({ value, index }) => `${x(index)},${y(value)}`).join(' ')} fill="none" stroke={color} strokeWidth={0.55} strokeLinejoin="round" />
        {points.map(({ value, index }) => {
          const bad = value > limits.upper || value < limits.lower
          return (
            <g key={index}>
              <circle cx={x(index)} cy={y(value)} r={bad ? 1.2 : 0.9} fill={bad ? '#b91c1c' : color} stroke="#fff" strokeWidth={0.3} />
              {bad && <text x={x(index)} y={y(value) - 2} textAnchor="middle" fontSize={2.8} fontWeight={700} fill="#991b1b">{value}</text>}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** 온/습도 인쇄 양식 */
export function TempHumidityPrintSheet({ year, month, target, approval, entries, holidays, workdays, remarks, temperature, humidity }: {
  year: number
  month: number
  target: { name: string; department: string; manager: string }
  approval: SheetApproval
  entries: Entry[]
  holidays: number[]
  workdays: number[]
  remarks: string
  temperature: Limits
  humidity: Limits
}) {
  const days = getDayRange(year, month)
  const off = (day: number) => isDayOffDate(year, month, day, holidays, workdays)
  const byDay = new Map(entries.map((entry) => [entry.day, entry]))
  const metrics = [
    { key: 'temperature', title: '온도', unit: '℃', color: '#ea7a0c', tint: '#fff7ed', limits: temperature },
    { key: 'humidity', title: '습도', unit: '%', color: '#257de0', tint: '#eff6ff', limits: humidity },
  ] as const

  return (
    <PrintSheet
      title="온·습도 체크시트"
      sub={<><b>{year}년 {month}월</b> · {target.name} · {target.department || '부서 미지정'} · 담당 {target.manager || '미지정'} · <b>관리기준 온도 {temperature.lower}~{temperature.upper}℃, 습도 {humidity.lower}~{humidity.upper}%</b></>}
      approval={approval}
    >
      {metrics.map((metric) => (
        <MonthLine key={metric.key} title={metric.title} unit={metric.unit} color={metric.color} tint={metric.tint} days={days} off={off} limits={metric.limits} values={days.map((day) => numberOf(byDay.get(day)?.[metric.key]))} />
      ))}
      {/* 화면의 표와 같은 모양: 둥근 테두리, 옅은 칸 선, 점검자는 날마다 한 글자씩 */}
      <div className="shrink-0 overflow-hidden rounded-[2mm] border border-slate-400">
        <table className="w-full table-fixed border-collapse">
          <colgroup><col style={{ width: '20mm' }} />{days.map((day) => <col key={day} />)}</colgroup>
          <thead>
            <tr className="h-[5mm] bg-slate-100">
              <th rowSpan={2} className="border-r border-slate-300 font-bold">구분</th>
              {days.map((day) => <th key={day} className={cn('border-l border-slate-300 text-[8pt] font-bold', off(day) && 'bg-slate-200')}>{day}</th>)}
            </tr>
            <tr className="h-[4mm] bg-slate-100">
              {days.map((day) => <th key={day} className={cn('border-l border-slate-300 text-[6.5pt] font-normal text-slate-600', off(day) && 'bg-slate-200')}>{weekdayOf(year, month, day)}</th>)}
            </tr>
          </thead>
          <tbody>
            {metrics.map((metric) => (
              <tr key={metric.key} className="h-[6.5mm]">
                <th className="border-r border-t border-slate-300 bg-slate-100 font-bold">{metric.title} ({metric.unit})</th>
                {days.map((day) => {
                  const value = numberOf(byDay.get(day)?.[metric.key])
                  const bad = value != null && (value > metric.limits.upper || value < metric.limits.lower)
                  return <td key={day} className={cn('border-l border-t border-slate-300 p-0 text-center text-[9pt]', off(day) && 'bg-slate-200', bad && 'bg-red-100 font-bold text-red-700')}>{value}</td>
                })}
              </tr>
            ))}
            <tr className="h-[7mm]">
              <th className="border-r border-t border-slate-300 bg-slate-100 font-bold">점검자</th>
              {days.map((day) => <td key={day} className={cn('border-l border-t border-slate-300 p-0 text-center text-[8.5pt] font-semibold', off(day) && 'bg-slate-200')}>{getCheckerInitial(byDay.get(day)?.checker ?? '')}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex min-h-[13mm] shrink-0 overflow-hidden rounded-[2mm] border border-slate-400">
        <b className="flex w-[20mm] shrink-0 items-center justify-center border-r border-slate-300 bg-slate-100">특기사항</b>
        <p className="whitespace-pre-line px-[2mm] py-[1.2mm] text-[8.5pt]">{remarks}</p>
      </div>
    </PrintSheet>
  )
}
