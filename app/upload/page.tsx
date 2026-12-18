'use client'

import { Suspense } from 'react'
import { Upload } from 'lucide-react'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { UploadForm } from '@/components/upload/upload-form'
import { cn } from '@/lib/utils'
import { BackButton } from '@/components/shared/back-button'
import { useAuth } from '@/components/auth/auth-context'

export default function UploadPage() {
  const { user, loading } = useAuth()

  if (loading) {
    return null
  }

  if (user?.role === 'viewer') {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <div className="text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-red-50 dark:bg-red-950/30 flex items-center justify-center">
            <Upload className="w-7 h-7 text-red-500" />
          </div>

          <h1 className="text-2xl font-bold text-foreground">
            권한이 없습니다.
          </h1>

          <p className="mt-2 text-muted-foreground">
            문서 등록은 담당자 및 관리자만 사용할 수 있습니다.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className={cn(PAGE_SHELL, 'h-full min-h-0 -mb-8 pb-4 sm:pb-4')}>
      <PageHeader className="shrink-0" tone="teal" icon={Upload} eyebrow="DOCUMENTS · 문서관리" title="문서 등록"
        leading={<BackButton href="/explorer" label="문서관리로 돌아가기" />}
      />

      <div className="min-h-0 flex-1">
        <Suspense fallback={null}>
          <UploadForm />
        </Suspense>
      </div>
    </div>
  )
}