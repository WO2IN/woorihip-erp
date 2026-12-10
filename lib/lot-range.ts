/**
 * 출하성적서의 로트 범위. 'LOT 끝자리' 번호들을 '01~03', '01, 04~05' 처럼 적는다.
 * 같은 입고의 이력카드(롤)를 여러 성적서에 나눠 담을 때 번호가 겹치지 않게 하려고 쓴다.
 */

/** '01~03', '01, 04~05', '4' → [1, 2, 3] / [1, 4, 5] / [4]. 읽을 수 없는 조각은 건너뛴다. */
export function parseLotRange(range: string): number[] {
  const numbers = new Set<number>()
  for (const part of range.split(',')) {
    const text = part.trim()
    const pair = text.match(/^(\d+)\s*[~～]\s*(\d+)$/)
    const single = text.match(/^(\d+)$/)
    if (pair) {
      const from = Number(pair[1])
      const to = Number(pair[2])
      if (to >= from && to - from < 1000) for (let value = from; value <= to; value += 1) numbers.add(value)
    } else if (single) {
      numbers.add(Number(single[1]))
    }
  }
  return [...numbers].sort((a, b) => a - b)
}

/** [1, 2, 3, 5] → '01~03, 05'. 이어지는 번호는 묶는다. width 는 자릿수(기본 2). */
export function formatLotRange(numbers: number[], width = 2): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b)
  const pad = (value: number) => String(value).padStart(width, '0')
  const parts: string[] = []
  for (let index = 0; index < sorted.length; index += 1) {
    let end = index
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end += 1
    parts.push(end > index ? `${pad(sorted[index])}~${pad(sorted[end])}` : pad(sorted[index]))
    index = end
  }
  return parts.join(', ')
}

/** 이력카드 LOT 번호('20261209-04')의 끝자리 번호. 없으면 null. */
export function lotTail(lotNo: string | undefined): number | null {
  const match = (lotNo ?? '').trim().match(/-(\d+)$/)
  return match ? Number(match[1]) : null
}

/** 로트번호 앞부분이 날짜(20261209)면 2026-12-09 처럼 - 를 넣어 읽기 좋게 한다. 아니면 그대로. */
export function dashedDate(lotNo: string): string {
  const text = lotNo.trim()
  const match = text.match(/^(\d{4})(\d{2})(\d{2})$/)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : text
}
