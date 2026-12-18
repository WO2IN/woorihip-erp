'use client'

import { useAuth } from '@/components/auth/auth-context'
import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Award } from 'lucide-react'
import { PAGE_SHELL_RELATIVE, PageHeader } from '@/components/shared/page-header'
import { SectionTabs } from '@/components/shared/section-tabs'
import { InternalAuditorEvalDraft } from '@/components/quality/internal-auditor-eval-draft'
import { InspectorEvalDraft } from '@/components/quality/inspector-eval-draft'
import { MyExams } from '@/components/quality/my-exams'
import { RecognitionCertificateDraft } from '@/components/quality/recognition-certificate-draft'
import { QualificationPrintHub } from '@/components/quality/qualification-print-hub'
import { RenewalCancelView } from '@/components/quality/renewal-cancel-view'
import { SuitabilitySheet } from '@/components/quality/suitability-sheet'
import { QualificationLedgerTab } from '@/components/quality/qualification-ledger/ledger-tab'

const TAB_KEYS = [
  'ledger',
  'suitability',
  'recognition',
  'internal-audit',
  'inspector',
  'renewal',
  'print',
] as const

type TabKey = (typeof TAB_KEYS)[number]

const TAB_LABELS: Record<TabKey, string> = {
  ledger: '자격인증대장',
  suitability: '적격성평가서',
  recognition: '자격인정서',
  'internal-audit': '내부심사원 평가',
  inspector: '검사원 평가',
  renewal: '갱신·취소관리',
  print: '출력',
}

function isTabKey(value: string | null): value is TabKey {
  return value != null && (TAB_KEYS as readonly string[]).includes(value)
}

export function QualificationsView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  // 관리자가 아니면 시험 탭만 보인다
  const { user } = useAuth()
  const allowed: readonly TabKey[] = user?.role === 'admin' ? TAB_KEYS : ['inspector', 'internal-audit']
  const [picked, setTabState] = useState<TabKey>(isTabKey(tabParam) ? tabParam : 'ledger')
  const tab = allowed.includes(picked) ? picked : allowed[0]

  useEffect(() => {
    if (isTabKey(tabParam)) setTabState(tabParam)
  }, [tabParam])

  const setTab = (key: TabKey) => {
    setTabState(key)
    router.replace(`/quality/qualifications?tab=${key}`, { scroll: false })
  }

  const tabButtons = allowed.map((key) => ({ key, label: TAB_LABELS[key] }))

  return (
    <main className={PAGE_SHELL_RELATIVE}>
      <PageHeader
        tone="green"
        icon={Award}
        eyebrow="QUALITY · 품질관리"
        title="자격인증 관리"
        description="자격·인증 대장, 적격성·심사원·검사원 평가, 갱신·취소 및 양식 출력을 한곳에서 관리합니다."
      />

      <SectionTabs items={tabButtons} value={tab} onChange={setTab} label="자격인증 관리 메뉴" />

      {tab === 'ledger' ? (
        <QualificationLedgerTab />
      ) : tab === 'suitability' ? (
        <SuitabilitySheet />
      ) : tab === 'recognition' ? (
        <RecognitionCertificateDraft />
      ) : tab === 'internal-audit' ? (
        <InternalAuditorEvalDraft />
      ) : tab === 'inspector' ? (
        user?.role === 'admin' ? <InspectorEvalDraft /> : <MyExams />
      ) : tab === 'renewal' ? (
        <RenewalCancelView />
      ) : (
        <QualificationPrintHub />
      )}
    </main>
  )
}

