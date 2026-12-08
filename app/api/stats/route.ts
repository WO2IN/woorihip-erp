import { NextResponse } from 'next/server'
import { getDashboardStats } from '@/lib/dashboard-stats'
import { authorize } from '@/lib/api-helpers'

export async function GET(req: Request) {
  const auth = await authorize(req)
  if ('response' in auth) return auth.response
  return NextResponse.json(await getDashboardStats())
}
