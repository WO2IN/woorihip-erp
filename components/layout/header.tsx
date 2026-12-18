'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Sun, Moon, Menu, Smartphone, ClipboardList } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Image from "next/image"
import { NotificationBell } from '@/components/layout/notification-bell'
import { BarcodeScanButton } from '@/components/dashboard/barcode-scan'
import { UserMenu } from '@/components/auth/user-menu'
import { useAuth } from '@/components/auth/auth-context'

interface HeaderProps {
  currentPage?: string
  onMenuToggle?: () => void
}

export function Header({ currentPage, onMenuToggle }: HeaderProps) {
  const router = useRouter()
  const { user } = useAuth()
  const [dark, setDark] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem('theme')
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const isDark = stored ? stored === 'dark' : prefersDark
    setDark(isDark)
    document.documentElement.classList.toggle('dark', isDark)
  }, [])

  const toggleDark = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('theme', next ? 'dark' : 'light')
  }

  return (
    <header className="no-print h-14 bg-card border-b border-border flex items-center px-3 gap-2 sm:px-4 sm:gap-3 sticky top-0 z-40 shadow-sm">
      <button
        onClick={onMenuToggle}
        className="lg:hidden shrink-0 p-1.5 rounded-md hover:bg-muted transition-colors"
        aria-label="메뉴 열기"
      >
        <Menu className="w-5 h-5 text-muted-foreground" />
      </button>

      {/* Logo */}
      <button
        onClick={() => router.push('/')}
        className="flex shrink-0 items-center gap-3 mr-0 cursor-pointer lg:hidden"
        aria-label="대시보드로 이동"
      >
        <div className="w-[76px] h-[44px] sm:w-[95px] sm:h-[50px] flex items-center justify-center flex-shrink-0">
          <Image
            src={dark ? "/new-logo-dark.png" : "/new-logo.png"}
            width={120}
            height={72}
            alt="logo"
            className="object-contain"
            priority
          />
        </div>
      </button>

      {/* Current page indicator */}
      {currentPage && (
        <div className="hidden md:flex items-center gap-2">
          <span className="text-muted-foreground text-lg">/</span>
          <span className="text-lg font-semibold text-foreground">{currentPage}</span>
        </div>
      )}

      <div className="flex-1" />
      {/* 작업자는 바코드 스캔 대신 작업 목록(재고 관리의 진행현황)으로 간다. */}
      {user?.role === 'guest' ? null : user?.duty === 'worker' ? (
        // 휴대폰에서는 폰 화면(/m)의 목록으로, PC 에서는 진행현황으로 간다.
        [['/m', 'inline-flex sm:hidden'], ['/shipment?tab=flow', 'hidden sm:inline-flex']].map(([href, show]) => (
          <Link key={href} href={href} className={`${show} h-8 shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-amber-600`}>
            <ClipboardList className="h-4 w-4" />
            작업 목록
          </Link>
        ))
      ) : (
        <BarcodeScanButton variant="header" />
      )}
      {user?.role !== 'guest' && (
        <>
        {/* 모바일 화면(/m)으로 바꾸기. /m 위쪽의 [PC] 로 다시 돌아온다. */}
        <Link
          href="/m"
          title="모바일 화면으로 보기"
          className={`${user?.duty === 'worker' ? 'hidden sm:inline-flex' : 'inline-flex'} h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground`}
        >
          <Smartphone className="h-4 w-4" />
          <span className="hidden sm:inline">모바일</span>
        </Link>
        <NotificationBell />
        </>
      )}
      {/* Dark mode toggle */}
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleDark}
        className="shrink-0 text-muted-foreground hover:text-foreground w-8 h-8"
        aria-label={dark ? '라이트 모드로 전환' : '다크 모드로 전환'}
      >
        {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </Button>

      {/* User menu */}
      <UserMenu />
    </header>
  )
}
