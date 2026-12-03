// 로그인·가입 시도 횟수 제한. 서버 메모리에만 두므로 서버를 다시 켜면 초기화된다.
type Entry = { count: number; windowStart: number; lockedUntil: number; strikes: number; lastLockAt: number }
type Rule = { max: number; windowMs: number; lockSteps: number[] }

const MINUTE = 60_000
/** 막힌 뒤 이만큼 아무 일이 없으면 단계를 처음(5분)으로 되돌린다 */
const STRIKE_RESET_MS = 24 * 60 * MINUTE
/** 한 아이디로 15분 안에 5번 틀리면 막는다. 또 막힐 때마다 5분 → 10분 → 30분 → 1시간으로 늘어난다. */
export const LOGIN_BY_USER: Rule = { max: 5, windowMs: 15 * MINUTE, lockSteps: [5 * MINUTE, 10 * MINUTE, 30 * MINUTE, 60 * MINUTE] }
/** 한 접속 주소로 15분 안에 20번 틀리면 막는다 (아이디를 바꿔 가며 찍어 보는 것 방지). 막는 시간은 위와 같이 늘어난다. */
export const LOGIN_BY_IP: Rule = { max: 20, windowMs: 15 * MINUTE, lockSteps: [5 * MINUTE, 10 * MINUTE, 30 * MINUTE, 60 * MINUTE] }
/** 한 접속 주소로 1시간에 가입 요청 5번까지 */
export const REGISTER_BY_IP: Rule = { max: 5, windowMs: 60 * MINUTE, lockSteps: [60 * MINUTE] }

const globalForThrottle = globalThis as unknown as { loginThrottle?: Map<string, Entry> }
const store = (globalForThrottle.loginThrottle ??= new Map())

export function clientIp(headers: Headers) {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip') || 'unknown'
}

/** 막혀 있으면 남은 초, 아니면 0 */
export function lockedSeconds(key: string, now = Date.now()) {
  const entry = store.get(key)
  return entry && entry.lockedUntil > now ? Math.ceil((entry.lockedUntil - now) / 1000) : 0
}

/** 한 번 시도(실패)했다고 센다. 한도를 넘으면 막고, 막을 때마다 막는 시간이 다음 단계로 늘어난다. */
export function recordAttempt(key: string, rule: Rule, now = Date.now()) {
  const entry = store.get(key)
  const strikes = entry && now - entry.lastLockAt <= STRIKE_RESET_MS ? (entry.strikes ?? 0) : 0
  const fresh = !entry || now - entry.windowStart > rule.windowMs
  const next: Entry = {
    count: fresh ? 1 : entry.count + 1,
    windowStart: fresh ? now : entry.windowStart,
    lockedUntil: entry?.lockedUntil ?? 0,
    strikes,
    lastLockAt: entry?.lastLockAt ?? 0,
  }
  if (next.count >= rule.max) {
    next.lockedUntil = now + rule.lockSteps[Math.min(strikes, rule.lockSteps.length - 1)]
    next.strikes = strikes + 1
    next.lastLockAt = now
    next.count = 0
  }
  store.set(key, next)
  if (store.size > 5000) for (const [k, v] of store) if (v.lockedUntil < now && now - v.lastLockAt > STRIKE_RESET_MS) store.delete(k)
}

export function clearAttempts(key: string) {
  store.delete(key)
}

export function lockMessage(seconds: number) {
  const minutes = Math.ceil(seconds / 60)
  return minutes >= 60 ? '시도 횟수 초과 · 1시간 뒤에 다시 시도하세요' : `시도 횟수 초과 · ${minutes}분 뒤에 다시 시도하세요`
}
