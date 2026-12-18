'use client'

import { useState } from 'react'
import { ClipboardCheck, LayoutList } from 'lucide-react'
import { MobileStatusBoard } from '@/components/mobile/mobile-status-board'
import { unlockAudio } from '@/components/layout/notification-bell'
import { cn } from '@/lib/utils'

const TABS = [
  { key: 'status', label: '작업 현황', icon: LayoutList },
  { key: 'process', label: '공정관리', icon: ClipboardCheck },
] as const
type TabKey = (typeof TABS)[number]['key']

/**
 * 폰 앱(/m): 아래 탭으로 작업 현황 ↔ 공정관리를 오간다.
 * 공정관리는 PC와 같은 화면(/checksheets)을 메뉴 없이 안에 띄운다. 한 번 연 뒤에는 탭을 바꿔도 보던 화면이 남는다.
 */
export function MobileApp() {
  const [tab, setTab] = useState<TabKey>('status')
  const [processOpened, setProcessOpened] = useState(false)

  const choose = (key: TabKey) => {
    if (key === 'process') setProcessOpened(true)
    setTab(key)
  }

  return (
    <div className="min-h-dvh bg-slate-100 dark:bg-background">
      <div hidden={tab !== 'status'}>
        <MobileStatusBoard />
      </div>
      {processOpened && (
        <iframe
          src="/checksheets?tabmode=1&m=1"
          // 공정관리 화면 안에서 누른 것도 알림 소리 장치를 깨우게 한다 (iframe 안 터치는 바깥에 안 전해짐).
          onLoad={(event) => {
            const frameWindow = event.currentTarget.contentWindow
            frameWindow?.addEventListener('touchend', unlockAudio)
            frameWindow?.addEventListener('pointerdown', unlockAudio)
          }}
          title="공정관리"
          className={cn('fixed inset-x-0 top-0 h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] w-full border-0 bg-background', tab !== 'process' && 'hidden')}
        />
      )}

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/10 dark:bg-card/95">
        <div className="mx-auto grid h-16 w-full max-w-md grid-cols-2">
          {TABS.map((item) => {
            const Icon = item.icon
            const active = tab === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => choose(item.key)}
                className={cn('flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors', active ? 'text-slate-900 dark:text-white' : 'text-slate-400')}
              >
                <span className={cn('flex h-8 w-14 items-center justify-center rounded-full transition-colors', active && 'bg-slate-900 text-white dark:bg-white dark:text-slate-900')}>
                  <Icon className="h-5 w-5" />
                </span>
                {item.label}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
