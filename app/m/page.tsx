import type { Metadata } from 'next'
import { MobileApp } from '@/components/mobile/mobile-app'

export const metadata: Metadata = { title: 'WOORI-HIP 작업 현황' }

/** 폰 앱(홈 화면에 설치)으로 여는 간단한 재고·작업 현황 */
export default function MobilePage() {
  return <MobileApp />
}
