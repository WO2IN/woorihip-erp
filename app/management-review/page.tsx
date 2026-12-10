import { ComingSoon } from '@/components/shared/coming-soon'

export default function Page() {
  return (
    <ComingSoon
      group="경영검토보고서"
      title="경영검토보고서"
      description="경영검토 입력·출력 사항을 한 곳에 모아 보고서로 작성"
      plans={[
        '경영검토 입력 정리 (IATF 16949 9.3.2): KPI 실적, 고객만족·고객부적합, 내부심사 결과, 협력업체 성과',
        '품질비용·공정 효과성·제품 적합성·납기 실적 요약 (기존 KPI 메뉴 데이터 연동)',
        '이전 경영검토 조치사항 이행 현황 추적',
        '경영검토 출력 작성 (9.3.3): 개선 기회, 자원 요구, 목표 미달 항목 실행계획',
        '보고서 결재 후 PDF 출력·연도별 보관',
      ]}
    />
  )
}
