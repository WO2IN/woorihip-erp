'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { TriangleAlert } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'

/** 화면을 그리다 오류가 나면 흰 화면 대신 보여 준다. 메뉴와 탭은 그대로 두고 이 영역만 바뀐다. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <main className="flex min-h-[60vh] flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
        <TriangleAlert className="size-7" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-bold">화면을 불러오는 중 문제가 생겼습니다</h1>
        <p className="text-sm text-muted-foreground">잠시 뒤 다시 시도해 주세요. 계속되면 관리자에게 알려 주세요.</p>
        {error.digest ? <p className="text-xs text-muted-foreground/70">오류 번호 {error.digest}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" onClick={reset}>다시 시도</Button>
        <Link href="/" className={buttonVariants({ variant: 'outline' })}>대시보드로</Link>
      </div>
    </main>
  )
}
