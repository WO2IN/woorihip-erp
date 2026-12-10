import { getSetting } from '@/lib/records'
import { LIQUID_LINES_KEY, type LiquidFloor, type LiquidLineBook } from '@/lib/liquid-analysis'
import { linesOf } from '@/lib/production-lines'

export async function liquidLinesOf(floor: LiquidFloor) {
  const book = await getSetting<LiquidLineBook>(LIQUID_LINES_KEY, {})
  return book[floor]?.lines ?? linesOf(floor)
}

export async function isLiquidLine(floor: LiquidFloor, lineNo: unknown): Promise<boolean> {
  return typeof lineNo === 'number' && (await liquidLinesOf(floor)).some((line) => line.no === lineNo)
}
