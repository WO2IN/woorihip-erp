'use client'

import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/components/auth/auth-context'
import { FeatureMapView } from '@/components/system-map/feature-map-view'
import { canSeeNav } from '@/lib/nav'

export default function SystemMapPage() {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user || !canSeeNav(user.role, 'editor')) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/30">
            <ShieldAlert className="h-7 w-7 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold">접근 권한이 없습니다.</h1>
          <p className="mt-2 text-muted-foreground">기능 연결도는 편집자 이상만 볼 수 있습니다.</p>
        </div>
      </div>
    )
  }
  return <FeatureMapView />
}
