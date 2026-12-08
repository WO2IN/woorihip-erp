import { LiquidAnalysisView } from '@/components/checksheets/liquid-analysis-view'

export default async function LiquidAnalysisPage({ searchParams }: { searchParams: Promise<{ floor?: string }> }) {
  const floor = Number((await searchParams).floor)
  return <LiquidAnalysisView initialFloor={floor === 1 || floor === 3 ? floor : 2} />
}
