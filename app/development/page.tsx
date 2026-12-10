import { ComingSoon } from '@/components/shared/coming-soon'

export default function Page() {
  return (
    <ComingSoon
      group="개발관리"
      title="개발관리"
      description="신규 품목 개발 진행 현황과 개발 단계별 서류를 관리"
      plans={[
        '신규 개발 품목 등록과 단계별 일정 관리 (APQP)',
        '시작품·초도품 도금 조건과 시험 결과 기록',
        'PPAP 제출 서류 체크리스트와 고객 승인 이력',
        '개발 완료 품목 양산 이관 (관리계획서·작업표준 연결)',
      ]}
    />
  )
}
