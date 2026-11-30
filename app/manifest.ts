import type { MetadataRoute } from 'next'

/** 폰 '홈 화면에 추가'로 설치하면 /m(작업 현황)이 앱처럼 전체 화면으로 열린다. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'WOORI-HIP 작업 현황',
    short_name: 'WOORI-HIP',
    description: '입고 · 작업중 · 작업완료 · 출고 현황',
    id: '/m',
    start_url: '/m',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0f172a',
    icons: [
      { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
