/** 입력값 정리: 문자열이면 앞뒤 공백을 지우고 max 글자까지, 아니면 ''. */
export function cleanText(value: unknown, max = Infinity) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}
