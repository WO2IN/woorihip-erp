import { LiquidAnalysisView } from '@/components/checksheets/liquid-analysis-view'
import { currentActor } from '@/lib/check-access'

export default async function LiquidAnalysisPage({ searchParams }: { searchParams: Promise<{ floor?: string; line?: string }> }) {
  const { floor: rawFloor, line: rawLine } = await searchParams
  const floor = Number(rawFloor)
  // 층이 주소에 없으면(즐겨찾기 등) 일반 계정은 자기 층, 그 밖에는 2층으로 연다
  const actor = await currentActor()
  const home = actor && actor.role !== 'admin' ? Number(actor.floor) : NaN
  const initial = [1, 2, 3].includes(floor) ? floor : [1, 2, 3].includes(home) ? home : 2
  const line = Number(rawLine)
  return <LiquidAnalysisView initialFloor={initial === 1 || initial === 3 ? initial : 2} lineNo={Number.isInteger(line) && line > 0 ? line : undefined} />
}
