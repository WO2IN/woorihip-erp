'use client'

import { ClipboardCheck } from 'lucide-react'
import { MyExams } from '@/components/quality/my-exams'
import { PAGE_SHELL_RELATIVE, PageHeader } from '@/components/shared/page-header'
import { cn } from '@/lib/utils'

export default function Page() {
  return (
    <main className={cn(PAGE_SHELL_RELATIVE, 'max-w-3xl')}>
      <PageHeader tone="green" icon={ClipboardCheck} eyebrow="QUALITY · 품질관리" title="내 시험" description="나에게 배정된 검사원 시험을 보고 결과를 확인합니다." />
      <MyExams />
    </main>
  )
}
