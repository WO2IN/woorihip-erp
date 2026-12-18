'use client'

import { useCallback, useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Header } from './header'
import { Sidebar } from './sidebar'
import { AuthProvider, useAuth } from '@/components/auth/auth-context'
import { MAIN_TAB, TabBar, TabsProvider, normalizeHref, samePage, useTabs, withTabMode } from './tab-bar'
import { cn } from '@/lib/utils'
import { pageLabelFor } from '@/lib/nav'

interface AppShellProps {
  children: React.ReactNode
  currentPage?: string
}

function ShellInner({ children, currentPage }: AppShellProps) {
  const { user, loading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const { frames, activeId, openTab, activate, close } = useTabs()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  // 탭 화면(iframe, ?tabmode=1)인지 여부. 서버에서는 알 수 없으므로 마운트 후에 정한다.
  const [framed, setFramed] = useState(false)

  useEffect(() => {
    // 탭 화면은 iframe 안에서 열리므로, 화면 안에서 주소가 바뀌어 ?tabmode=1 이 빠져도 iframe 이면 탭 화면으로 본다
    const isFrame = window.self !== window.top || new URLSearchParams(window.location.search).get('tabmode') === '1'
    setFramed(isFrame)
    // 새로고침(F5)하면 열어 둔 탭이 사라지므로, 보던 화면 하나만 남지 않게 홈으로 보낸다. (탭 화면·로그인·폰 화면은 제외)
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    const here = window.location.pathname
    if (!isFrame && nav?.type === 'reload' && here !== '/' && here !== '/login' && here !== '/m' && !here.startsWith('/m/')) {
      router.replace('/')
      return
    }
    if (!isFrame) return
    document.documentElement.classList.add('tab-frame')
    return () => document.documentElement.classList.remove('tab-frame')
  }, [router])

  // 화면 안의 링크 등으로 현재 화면이 이미 열려 있는 탭의 주소로 바뀌면, 그 탭은 없애고 현재 화면 탭 하나로 합친다.
  // (이걸 안 하면 같은 화면이 두 탭으로 남는다.)
  useEffect(() => {
    const here = normalizeHref(`${pathname}${window.location.search}`)
    const twin = frames.find((frame) => samePage(frame.href, here))
    if (!twin) return
    close(twin.id)
    activate(MAIN_TAB)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  // 탭 화면(iframe)은 별도 문서라서 부모의 다크 모드 상태를 따로 맞춰야 한다
  const syncFrameTheme = useCallback((frame: HTMLIFrameElement) => {
    const doc = frame.contentDocument
    if (!doc) return
    doc.documentElement.classList.toggle('dark', document.documentElement.classList.contains('dark'))
  }, [])

  useEffect(() => {
    const observer = new MutationObserver(() => {
      document.querySelectorAll<HTMLIFrameElement>('iframe[data-tab-frame]').forEach(syncFrameTheme)
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [syncFrameTheme])

  // Login page renders without shell chrome
  if (pathname === '/login') {
    return <>{children}</>
  }

  // While checking session, render a minimal placeholder to avoid flash
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  // No session — AuthProvider will redirect, just render nothing
  if (!user) return null

  // 폰 앱 화면(/m)은 메뉴·머리글 없이 그 화면만 그린다
  if (pathname === '/m' || pathname.startsWith('/m/')) {
    return <>{children}</>
  }

  // 탭 화면은 메뉴·머리글·탭 줄 없이 화면만 그린다
  if (framed) {
    return (
      <main className="app-shell-main relative flex h-screen min-w-0 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain bg-background pb-10">
        {children}
      </main>
    )
  }

  // 사이드바에서 누른 메뉴는 현재 화면을 바꾸지 않고 새 탭으로 연다 (Ctrl/Shift 클릭 등은 기존 동작 유지)
  const handleSidebarClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    // 게스트는 화면이 하나뿐이라 탭을 만들지 않는다
    if (user.role === 'guest') return
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const anchor = (event.target as HTMLElement).closest('a[href]')
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target) return
    const href = anchor.getAttribute('href') ?? ''
    if (!href.startsWith('/') || href.startsWith('//')) return
    event.preventDefault()
    // 지금 보고 있는 화면(현재 화면 탭)과 같은 주소면 새 탭을 만들지 않고 그 탭으로 간다
    const [path, query] = href.split('?')
    if (normalizeHref(href) === normalizeHref(`${pathname}${window.location.search}`) || (!query && normalizeHref(path) === normalizeHref(pathname))) {
      activate(MAIN_TAB)
      return
    }
    // 로고(대시보드)는 새 탭을 만들지 않고 홈 탭처럼 움직인다: 지금 화면은 탭으로 남기고 대시보드로 간다.
    if (path === '/' && !query) {
      openTab(`${window.location.pathname}${window.location.search}`, currentPage || pageLabelFor(pathname) || '현재 화면')
      router.push('/')
      activate(MAIN_TAB)
      return
    }
    // 접힌 메뉴는 글자가 없으므로 title 속성(메뉴 이름)을 먼저 쓴다
    const label = (anchor.getAttribute('title') || anchor.textContent || '').replace(/\s+/g, ' ').trim()
    openTab(href, label || (path === '/' ? '대시보드' : href))
  }

  const mainLabel = currentPage || pageLabelFor(pathname) || '현재 화면'

  return (
    <div className="app-shell flex h-screen overflow-hidden bg-background">
      <div className="contents" onClickCapture={handleSidebarClick}>
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          collapsed={collapsed}
          setCollapsed={setCollapsed}
        />
      </div>
      <div className="app-shell-column flex min-h-0 flex-1 flex-col min-w-0 overflow-hidden">
        <Header
          currentPage={currentPage}
          onMenuToggle={() => setSidebarOpen(true)}
        />
        {user.role !== 'guest' && <TabBar mainLabel={mainLabel} mainHome={!currentPage && pathname === '/'} />}
        {/* 탭 화면은 숨길 뿐 언마운트하지 않아서, 탭을 오가도 입력 중인 내용이 남는다 */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <main className={cn('app-shell-main relative flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain pb-10', activeId !== MAIN_TAB && 'hidden')}>
            {children}
          </main>
          {frames.map((frame) => (
            <iframe
              key={frame.id}
              data-tab-frame
              onLoad={(event) => syncFrameTheme(event.currentTarget)}
              src={withTabMode(frame.href)}
              title={frame.title}
              className={cn('absolute inset-0 h-full w-full border-0 bg-background', frame.id !== activeId && 'hidden')}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export function AppShell({ children, currentPage }: AppShellProps) {
  return (
    <AuthProvider>
      <TabsProvider>
        <ShellInner currentPage={currentPage}>
          {children}
        </ShellInner>
      </TabsProvider>
    </AuthProvider>
  )
}
