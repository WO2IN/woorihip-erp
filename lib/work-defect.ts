/** 현장 작업 화면에서 불량을 체크할 때 고르는 불량 종류. */
export const WORK_DEFECT_TYPES = ['도금두께 불량', '원자재 불량', '밀착', '변색', '얼룩', '스크래치', '찍힘', '이물', '기타'] as const

/** 서버에 들어온 불량 종류 글자를 정리한다. 목록에 없으면 빈 값. */
export function cleanWorkDefectType(value: unknown) {
  return typeof value === 'string' && (WORK_DEFECT_TYPES as readonly string[]).includes(value.trim()) ? value.trim() : ''
}
