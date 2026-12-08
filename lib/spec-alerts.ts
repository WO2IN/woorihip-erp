import { pushNotification, workRecipients } from '@/lib/notifications'

/** 알림 제목 앞머리. 알림 종(notification-bell)이 이 글자로 '규격 이탈' 모양을 고른다. */
export const SPEC_ALERT_TITLE = '규격 이탈'

const fmt = (value: number) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100))

/** '전압 3.9 V (기준 2.5~3.5)' 처럼 이탈 한 줄 */
export function specLine(label: string, value: number, min: number | null | undefined, max: number | null | undefined, unit = '') {
  const range = min != null && max != null ? `${fmt(min)}~${fmt(max)}` : min != null ? `${fmt(min)} 이상` : max != null ? `${fmt(max)} 이하` : ''
  const side = min != null && value < min ? '↓' : max != null && value > max ? '↑' : ''
  return `${label} ${fmt(value)}${unit ? ` ${unit}` : ''}${side}${range ? ` (기준 ${range})` : ''}`
}

/**
 * 점검값이 규격을 벗어났을 때 현장 작업 알림을 받는 사람(그 층 담당 포함)에게 알린다.
 * lines 가 비면 보내지 않는다. 알림이 실패해도 저장은 그대로 끝나도록 오류는 삼킨다.
 */
export async function notifySpecOut(input: { kind: '공정점검' | '온습도' | '액분석'; floor: number; where: string; lines: string[]; by: string }) {
  if (!input.lines.length) return
  const shown = input.lines.slice(0, 6)
  await pushNotification({
    title: `${SPEC_ALERT_TITLE} · ${input.kind} · ${input.by}`,
    body: [`${input.floor}층 · ${input.where}`, ...shown, ...(input.lines.length > shown.length ? [`외 ${input.lines.length - shown.length}건`] : [])].join('\n'),
    recipients: workRecipients(input.floor),
  }).catch(() => undefined)
}
