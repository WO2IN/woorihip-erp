import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { ConfirmModalHost } from '@/components/shared/confirm-modal'
import { AppShell } from '@/components/layout/app-shell'

export const metadata: Metadata = {
  title: 'WOORI-HIP',
  description: 'WOORI-HIP 통합 업무 관리 시스템',
  icons: {
    icon: '/logo.png',
    apple: '/pwa/icon-180.png',
  },
  // 아이폰 '홈 화면에 추가'로 설치하면 주소창 없이 앱처럼 열린다.
  appleWebApp: {
    capable: true,
    title: 'WOORI-HIP',
    statusBarStyle: 'black-translucent',
  },
}

export const viewport: Viewport = {
  themeColor: '#0078D4',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body className="bg-background antialiased font-sans">
        <AppShell>
          {children}
        </AppShell>

        <Toaster richColors position="top-right" />
        <ConfirmModalHost />
      </body>
    </html>
  )
}
