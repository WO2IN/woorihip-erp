// WOORI-HIP 서비스 워커: 폰에서 알림을 '시스템 알림'(알림음·진동)으로 띄우기 위해 쓴다.
// 화면 캐시는 하지 않는다 (늘 서버 최신 화면).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// 알림을 누르면 열려 있는 앱 창으로 간다 (없으면 /m 을 연다).
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((client) => 'focus' in client)
      return open ? open.focus() : self.clients.openWindow('/m')
    }),
  )
})
