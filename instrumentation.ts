/** 서버가 켜져 있는 동안 1분마다 액분석 자동채우기(시연용) 설정을 확인한다. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { runAutoFill } = await import('@/lib/liquid-sample')
    setInterval(() => {
      runAutoFill().catch((error) => console.error('액분석 자동채우기 실패', error))
    }, 60_000)
  }
}
