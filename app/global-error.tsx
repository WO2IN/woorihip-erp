'use client'

/** 맨 바깥(레이아웃)에서 오류가 났을 때의 마지막 안전망. 이때는 앱의 스타일이 없으므로 직접 꾸민다. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ko">
      <body style={{ margin: 0, fontFamily: 'sans-serif', background: '#f8fafc', color: '#0f172a' }}>
        <main style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center', padding: 24 }}>
          <h1 style={{ fontSize: 18, margin: 0 }}>시스템에 문제가 생겼습니다</h1>
          <p style={{ margin: 0, fontSize: 14, color: '#64748b' }}>잠시 뒤 다시 시도해 주세요. 계속되면 관리자에게 알려 주세요.</p>
          <button type="button" onClick={reset} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
            다시 시도
          </button>
        </main>
      </body>
    </html>
  )
}
