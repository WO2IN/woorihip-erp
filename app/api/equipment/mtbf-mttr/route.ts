import { NextRequest, NextResponse } from 'next/server'
import { requireManager } from '@/lib/check-access'
import {
  DEFAULT_RELIABILITY_TARGETS,
  normalizeReliabilityTargets,
  summarizeReliabilityMonths,
  summarizeReliabilityYear,
} from '@/lib/equipment-reliability'
import { selectAll } from '@/lib/local-store'
import { getSetting, setSetting } from '@/lib/records'
import { apiError, authorize } from '@/lib/api-helpers'

const SETTINGS_KEY = 'equipment-reliability-targets'

export async function GET(request: NextRequest) {
  const auth = await authorize(request)
  if ('response' in auth) return auth.response

  const year = Number(new URL(request.url).searchParams.get('year')) || new Date().getFullYear()
  const [histories, equipment, saved] = await Promise.all([
    selectAll('equipmentEmergencyHistories'),
    selectAll('equipment'),
    getSetting<unknown>(SETTINGS_KEY, null),
  ])
  const targets = normalizeReliabilityTargets(saved)
  const summary = summarizeReliabilityYear(year, histories, equipment.length, targets)
  const months = summarizeReliabilityMonths(year, histories, equipment.length, targets)

  return NextResponse.json({
    summary,
    months,
    targets,
    defaults: DEFAULT_RELIABILITY_TARGETS,
    historyCount: histories.filter((row) => row.occurredDate?.trim()).length,
  })
}

export async function PUT(request: NextRequest) {
  try {
    await requireManager()
  } catch {
    return apiError('관리자만 수정할 수 있습니다.', 403)
  }

  const auth = await authorize(request)
  if ('response' in auth) return auth.response

  const body = await request.json().catch(() => null)
  const targets = normalizeReliabilityTargets(body?.targets ?? body)
  await setSetting(SETTINGS_KEY, targets)

  const year = Number(body?.year) || new Date().getFullYear()
  const [histories, equipment] = await Promise.all([
    selectAll('equipmentEmergencyHistories'),
    selectAll('equipment'),
  ])
  const summary = summarizeReliabilityYear(year, histories, equipment.length, targets)

  return NextResponse.json({ summary, targets })
}

export const dynamic = 'force-dynamic'
