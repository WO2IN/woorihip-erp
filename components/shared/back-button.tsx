'use client'

import Link from 'next/link'
import { ArrowLeftIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { BAND_BUTTON_PRIMARY } from '@/components/shared/page-header'
import { cn } from '@/lib/utils'

/** 항상 `href` 목록 화면으로 돌아간다. (브라우저 기록을 따라가지 않는다) */
export function BackButton({ href, label = '목록으로' }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'size-10 shrink-0', BAND_BUTTON_PRIMARY)}
    >
      <ArrowLeftIcon className="size-4" />
    </Link>
  )
}
