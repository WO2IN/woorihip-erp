import { getSetting } from '@/lib/records'
import { LIQUID_LINES_KEY, type LiquidFloor, type LiquidLineBook } from '@/lib/liquid-analysis'
import { linesOf } from '@/lib/production-lines'

/** 서버 전용: 저장된 액분석 라인 목록. 아직 고친 적 없는 층은 생산 라인 목록을 쓴다. */
export async function liquidLinesOf(floor: LiquidFloor) {
  const book = await getSetting<LiquidLineBook>(LIQUID_LINES_KEY, {})
  return book[floor]?.lines ?? linesOf(floor)
}

export async function isLiquidLine(floor: LiquidFloor, lineNo: unknown): Promise<boolean> {
  return typeof lineNo === 'number' && (await liquidLinesOf(floor)).some((line) => line.no === lineNo)
}
