import { type CSSProperties, type Ref } from 'react'
import {
  THICKNESS_MAX_VALUES, collimatorText, layerStackText, thicknessDateText, thicknessStats,
  type ThicknessLayer, type ThicknessSheet, type ThicknessStats,
} from '@/lib/plating-thickness'
import { cn } from '@/lib/utils'

/*
 * 도금두께 성적서 한 장 (A4). 엑셀 '도금두께' 시트 · X-Ray 측정기 출력과 같은 모양:
 * 업체명 / 품명 · 구분 · LOT NO · DATE / 측정값 표(1~20) + tolerance 막대 / XBar Chart / 통계 / 우리하이피
 */

const HATCH: CSSProperties = {
  backgroundImage: 'repeating-linear-gradient(-45deg, #1e293b 0 1px, transparent 1px 6px)',
  border: '1px solid #1e293b',
}

const GULIM = "Gulim, '굴림', GulimChe, '굴림체', sans-serif"

/** 측정기 화면 그림을 따로 넣지 않았을 때 쓰는 기본 그림 */
const DEFAULT_XRF_IMAGE = '/thickness-xrf.png'

const fixed = (value: number) => value.toFixed(3)

function valueText(value: string | undefined) {
  const text = value?.trim() ?? ''
  if (!text) return ''
  const number = Number(text)
  return Number.isFinite(number) ? fixed(number) : text
}

/** tolerance 막대 눈금: 평균을 가운데에 두고, 평균에서 가장 먼 값까지를 양 끝으로 */
function toleranceScale(stats: ThicknessStats | null) {
  if (!stats) return null
  const half = Math.max(stats.max - stats.mean, stats.mean - stats.min) || 0.001
  return { lo: stats.mean - half, mid: stats.mean, hi: stats.mean + half }
}

function ToleranceBar({ scale, from, to }: { scale: NonNullable<ReturnType<typeof toleranceScale>>; from: number; to: number }) {
  const at = (value: number) => Math.min(100, Math.max(0, ((value - scale.lo) / (scale.hi - scale.lo)) * 100))
  const left = Math.min(at(from), at(to))
  const width = Math.max(Math.abs(at(to) - at(from)), 0.8)
  return <span className="absolute top-[0.6mm] bottom-[0.6mm]" style={{ ...HATCH, left: `${left}%`, width: `${width}%` }} />
}

function XBarChart({ layer, stats }: { layer: ThicknessLayer; stats: ThicknessStats }) {
  const values = layer.values.map((value) => Number(value.trim())).filter((value, index) => layer.values[index]?.trim() && Number.isFinite(value))
  const spread = stats.sd ? stats.sd * 3 : Math.max(stats.mean * 0.02, 0.01)
  // USL·LSL 은 관리범위(최대·최소)가 있으면 그것을, 없는 쪽은 평균 ± 3σ 로 잡는다.
  const limit = (text: string) => (text.trim() && Number.isFinite(Number(text)) ? Number(text) : null)
  const usl = limit(layer.max) ?? stats.mean + spread
  const lsl = limit(layer.min) ?? stats.mean - spread
  const pad = (usl - lsl) * 0.15
  const top = Math.max(usl, stats.max) + pad
  const bottom = Math.min(lsl, stats.min) - pad
  const W = 300
  const H = 130
  const L = 34
  const R = 266
  const T = 6
  const B = 112
  const y = (value: number) => T + ((top - value) / (top - bottom)) * (B - T)
  const x = (index: number) => (values.length > 1 ? L + (index / (values.length - 1)) * (R - L) : (L + R) / 2)
  const step = (top - bottom) / 6
  const ticks = Array.from({ length: 7 }, (_, index) => bottom + step * index)
  const points = values.map((value, index) => `${x(index)},${y(value)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H + 14}`} className="w-full" aria-label={`${layer.element} XBar Chart`}>
      {values.map((_, index) => <line key={index} x1={x(index)} x2={x(index)} y1={T} y2={B} stroke="#cbd5e1" strokeWidth="0.6" strokeDasharray="2 2" />)}
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={L} x2={R} y1={y(tick)} y2={y(tick)} stroke="#cbd5e1" strokeWidth="0.6" strokeDasharray="2 2" />
          <text x={L - 3} y={y(tick) + 3} textAnchor="end" fontSize="8" fill="#0f172a">{tick.toFixed(2)}</text>
        </g>
      ))}
      <rect x={L} y={T} width={R - L} height={B - T} fill="none" stroke="#0f172a" strokeWidth="1.5" />
      <line x1={L} x2={R} y1={y(usl)} y2={y(usl)} stroke="#e11d74" strokeWidth="1.4" />
      <line x1={L} x2={R} y1={y(lsl)} y2={y(lsl)} stroke="#e11d74" strokeWidth="1.4" />
      <line x1={L} x2={R} y1={y(stats.mean)} y2={y(stats.mean)} stroke="#2563eb" strokeWidth="1.4" />
      <text x={R + 3} y={y(usl) + 3} fontSize="8" fill="#0f172a">USL</text>
      <text x={R + 3} y={y(stats.mean) + 3} fontSize="8" fill="#0f172a">Mean</text>
      <text x={R + 3} y={y(lsl) + 3} fontSize="8" fill="#0f172a">LSL</text>
      <polyline points={points} fill="none" stroke="#0f172a" strokeWidth="1.2" />
      {values.map((value, index) => <rect key={index} x={x(index) - 1.8} y={y(value) - 1.8} width="3.6" height="3.6" fill="#0f172a" />)}
      {values.map((_, index) => <text key={index} x={x(index)} y={B + 10} textAnchor="middle" fontSize="8" fill="#0f172a">{index + 1}</text>)}
      <text x={(L + R) / 2} y={H + 10} textAnchor="middle" fontSize="11" fill="#0f172a">{layer.element} µm  XBar Chart</text>
    </svg>
  )
}

export function ThicknessSheetPage({ sheet, customer, product, style, className, ref }: {
  sheet: ThicknessSheet
  customer: string
  product: string
  style?: CSSProperties
  className?: string
  ref?: Ref<HTMLElement>
}) {
  const layers = sheet.layers
  const stats = layers.map((layer) => thicknessStats(layer.values))
  const scales = stats.map(toleranceScale)
  const charted = layers.flatMap((layer, index) => (stats[index] ? [{ layer, stats: stats[index] }] : []))
  const rows = Array.from({ length: THICKNESS_MAX_VALUES }, (_, index) => index)
  const cell = 'border-x border-slate-900 px-[1.5mm]'
  /** 측정값 칸(Ni·Sn …): 칸 사이의 세로 선은 없애고 맨 왼쪽·맨 오른쪽 선만 둔다. */
  const valueCell = (index: number) => cn('border-slate-900 px-[1.5mm]', index === 0 && 'border-l', index === layers.length - 1 && 'border-r')
  // tolerance 막대는 맨 위 층(첫 번째 층) 하나만 그린다 (X-Ray 측정기 출력과 같음). 칸 폭은 넓게, 측정값 칸은 남는 폭을 나눠 가진다.
  const toleranceWidth = 50
  const scale0 = scales[0]

  return (
    <article
      ref={ref}
      // 글꼴은 굴림 (X-Ray 측정기 출력물과 같게). 차트 안의 숫자·글자도 이 글꼴을 따른다.
      style={{ fontFamily: GULIM, ...style }}
      className={cn('thickness-sheet mx-auto flex h-[297mm] w-[210mm] shrink-0 flex-col bg-white pl-[8mm] pr-[13mm] pt-[21mm] pb-[8mm] text-[14px] leading-tight text-slate-900 shadow-md ring-1 ring-black/10', className)}
    >
      <p className="text-[16px]">업체명 :&nbsp; {sheet.customer ?? customer}</p>
      <p className="mt-[5mm] flex flex-wrap gap-x-[7mm] text-[16px]">
        <span>품명 : {(sheet.product ?? product).replace(/\*/g, 'x')}</span>
        {sheet.label && <span>{sheet.label}</span>}
        <span>LOT NO : {sheet.lotNo}</span>
        <span>DATE : {thicknessDateText(sheet.date)}</span>
      </p>

      {/* 측정값 표가 남는 세로 공간을 채운다 (줄 높이가 늘어난다): 차트·통계·발행처·그림이 위아래로 벌어지지 않고 이어진다. */}
      <div className="mb-[7mm] mt-[4mm] flex min-h-0 flex-1 items-stretch gap-[4mm]">
        <div className="min-w-0 flex-1">
        {/* 표는 좌우로 꽉 채운다 (오른쪽 정보 칸 34mm 만 남기고). */}
        <table className="h-full w-full table-fixed border-collapse border border-slate-900 text-[17px]">
          <colgroup>
            <col className="w-[15mm]" />
            {layers.map((_, index) => <col key={`v-${index}`} />)}
            <col className="w-[6mm]" />
            <col style={{ width: `${toleranceWidth}mm` }} />
          </colgroup>
          <thead>
            <tr className="border-b border-slate-900 align-middle">
              <th className={`${cell} text-center font-normal`}>No</th>
              {layers.map((layer, index) => (
                <th key={index} className={cn(valueCell(index), 'font-normal')}>µm<br />{layer.element}</th>
              ))}
              <th className={cell} />
              <th className={`${cell} px-[0.5mm] text-left font-normal`}>
                <span className="text-[17px]">{layers[0]?.element}</span>
                <span className="block text-center text-[14px]">tolerance</span>
                <span className="flex justify-between text-[13px]">
                  <span>{scale0 ? fixed(scale0.lo) : ''}</span>
                  <span>{scale0 ? fixed(scale0.mid) : ''}</span>
                  <span>{scale0 ? fixed(scale0.hi) : ''}</span>
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row} className="h-[4.6mm]">
                <td className={`${cell} text-center`}>{layers.some((layer) => layer.values[row]?.trim()) ? row + 1 : ''}</td>
                {layers.map((layer, index) => <td key={index} className={cn(valueCell(index), 'text-center tabular-nums')}>{valueText(layer.values[row])}</td>)}
                <td className={cell} />
                {(() => {
                  const value = Number(layers[0]?.values[row]?.trim())
                  return (
                    <td className={`${cell} relative p-0`}>
                      <span className="absolute inset-y-0 left-1/2 border-l border-slate-400" />
                      {scale0 && layers[0]?.values[row]?.trim() && Number.isFinite(value) && <ToleranceBar scale={scale0} from={scale0.mid} to={value} />}
                    </td>
                  )
                })()}
              </tr>
            ))}
            <tr className="h-[4.6mm] border-t border-slate-900">
              <td className={`${cell} whitespace-nowrap px-0 text-center`}>Mean</td>
              {stats.map((item, index) => <td key={index} className={cn(valueCell(index), 'text-center tabular-nums')}>{item ? fixed(item.mean) : ''}</td>)}
              <td className={cell} />
              <td className={cell} />
            </tr>
            <tr className="h-[4.6mm]">
              <td className={`${cell} whitespace-nowrap px-0 text-center`}>S.Dev</td>
              {stats.map((item, index) => <td key={index} className={cn(valueCell(index), 'text-center tabular-nums')}>{item ? fixed(item.sd) : ''}</td>)}
              <td className={cell} />
              <td className={`${cell} relative p-0`}>
                {scale0 && stats[0] && <ToleranceBar scale={scale0} from={stats[0].mean - stats[0].sd} to={stats[0].mean + stats[0].sd} />}
              </td>
            </tr>
          </tbody>
        </table>
        </div>

        <div className="flex w-[34mm] shrink-0 flex-col text-[14px]">
          <p>FUNC: {sheet.func ?? 'MEASURE'}</p>
          <p>DATE: {sheet.date}</p>
          <p>COL : {collimatorText(sheet.collimator) && `${collimatorText(sheet.collimator)} mm`}</p>
          <div className="mt-[16mm] ml-[6mm] flex w-[14mm] flex-col items-center">
            {layerStackText(sheet).split(/\/+/).filter(Boolean).map((name, index, all) => (
              <span key={`${name}-${index}`} className={index < all.length - 1 ? 'w-full border-b border-slate-900 text-center' : 'w-full text-center'}>{name}</span>
            ))}
          </div>
          <p className="mt-[5mm]">SEC : {sheet.seconds} Sec</p>
        </div>
      </div>

      <div className="mt-[3mm] grid grid-cols-2 gap-[6mm]">
        {charted.map(({ layer, stats: item }, index) => <XBarChart key={index} layer={layer} stats={item} />)}
      </div>

      <div className="flex shrink-0 items-stretch justify-between gap-[6mm] pt-[3mm]">
      <div className="flex flex-col justify-between">
      <table className="w-fit table-fixed border-collapse text-[17px] leading-tight">
        <colgroup>
          <col className="w-[26mm]" />
          {layers.map((_, index) => <col key={index} className="w-[15mm]" />)}
        </colgroup>
        <tbody>
          <tr>
            <td colSpan={layers.length + 1} className="whitespace-nowrap">도금원소 : {layerStackText(sheet)}</td>
          </tr>
          {([
            ['측정값 개수', (item: ThicknessStats) => String(item.count)],
            ['최대값', (item: ThicknessStats) => fixed(item.max)],
            ['최소값', (item: ThicknessStats) => fixed(item.min)],
            ['범위', (item: ThicknessStats) => fixed(item.range)],
            ['평균값', (item: ThicknessStats) => fixed(item.mean)],
            ['표준편차', (item: ThicknessStats) => fixed(item.sd)],
            ['변동계수', (item: ThicknessStats) => fixed(item.cv)],
          ] as const).map(([label, format]) => (
            <tr key={label}>
              <td className="whitespace-nowrap">{label}</td>
              {stats.map((item, index) => <td key={index} className="text-right tabular-nums">{item ? format(item) : ''}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-[6mm] text-[15px]">발행처 : 우리하이피</p>
      </div>

      {/* 측정기 화면 그림: 따로 넣지 않으면 기본 그림(public/thickness-xrf.png)을 쓴다. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sheet.image || DEFAULT_XRF_IMAGE} alt="측정기 화면" className="h-[52mm] w-[70mm] shrink-0 self-end border border-slate-400 object-cover" />
      </div>
    </article>
  )
}
