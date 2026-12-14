// 대시보드 날짜 이동에 쓰는 순수 날짜 유틸. 클라이언트/서버 어디서든 import 가능하도록 의존성을 두지 않는다.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false
  const d = new Date(`${value}T00:00:00`)
  return !Number.isNaN(d.getTime()) && localIsoDate(d) === value
}

export function localIsoDate(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 한국 시간 기준 날짜 (yyyy-mm-dd). 서버나 브라우저의 시간대와 상관없다. */
export function seoulIsoDate(date = new Date()) {
  return date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
}

export function shiftIsoDate(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  return localIsoDate(d)
}
