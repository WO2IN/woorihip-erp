'use client'

import { BarChart3, ClipboardCheck, Database, LayoutDashboard, Settings, ShieldCheck } from 'lucide-react'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { SectionTabs } from '@/components/shared/section-tabs'
import { FORM_CSS } from '@/lib/iatf/forms'
import { AuditDetail } from './audit-detail'
import { AuditList, IatfDashboard } from './dashboard'
import { DbView, ReportView, SettingsView } from './other-views'
import { IatfProvider, useIatf, type MainView } from './store'

const TABS = [
  { key: 'dash', label: '대시보드', icon: LayoutDashboard },
  { key: 'audits', label: '내부심사 관리', icon: ClipboardCheck },
  { key: 'report', label: '대표이사 보고서', icon: BarChart3 },
  { key: 'db', label: '개정 절차서', icon: Database },
  { key: 'set', label: '환경설정', icon: Settings },
] as const

/** 품질관리 › IATF 16949 내부심사 시스템 */
export function IatfApp() {
  return (
    <main className={PAGE_SHELL}>
      {/* 서식(A4) 글꼴과 모양 — 예전 HTML 과 같게 */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&display=swap" />
      <style>{FORM_CSS}</style>
      <PageHeader tone="green" icon={ShieldCheck} eyebrow="QUALITY · 품질관리" title="IATF 16949 내부심사" />
      <IatfProvider>
        <IatfBody />
      </IatfProvider>
    </main>
  )
}

function IatfBody() {
  const { V, go, saveStatus } = useIatf()
  const active = V.view === 'audit' ? 'audits' : V.view
  const status = saveStatus.state === 'saving' ? '저장 중…' : saveStatus.state === 'saved' ? `자동저장 ✓ ${saveStatus.at}` : saveStatus.state === 'error' ? '저장 실패' : ''
  return (
    <>
      <SectionTabs
        items={TABS}
        value={active as (typeof TABS)[number]['key']}
        onChange={(key) => go({ view: key as MainView, carIdx: null })}
        label="내부심사 메뉴"
        actions={status ? <span className={saveStatus.state === 'error' ? 'text-xs font-semibold text-red-600' : 'text-xs text-muted-foreground'}>{status}</span> : undefined}
      />
      {V.view === 'dash' && <IatfDashboard />}
      {V.view === 'audits' && <AuditList />}
      {V.view === 'audit' && <AuditDetail />}
      {V.view === 'report' && <ReportView />}
      {V.view === 'db' && <DbView />}
      {V.view === 'set' && <SettingsView />}
    </>
  )
}
