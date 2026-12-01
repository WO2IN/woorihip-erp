'use client'

import { useRouter } from 'next/navigation'
import { ArrowLeftIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BAND_BUTTON_PRIMARY } from '@/components/shared/page-header'
import { cn } from '@/lib/utils'

/** 이전 화면으로 돌아간다. 새 탭에서 바로 연 경우처럼 이전 기록이 없으면 `fallback` 으로 간다. */
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter()
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="뒤로 가기"
      className={cn('size-10 shrink-0', BAND_BUTTON_PRIMARY)}
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
    >
      <ArrowLeftIcon className="size-4" />
    </Button>
  )
}
