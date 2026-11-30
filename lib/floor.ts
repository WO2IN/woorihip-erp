export const FLOOR_OPTIONS = [
  { value: '1', label: '1층' },
  { value: '2', label: '2층' },
  { value: '3', label: '3층' },
] as const

function extractFloorNumber(value?: string | null): string | null {
  if (!value) return null
  const text = value.normalize('NFKC').trim()
  if (!text) return null

  const withSuffix = text.match(/(\d+)\s*층/)
  if (withSuffix) return withSuffix[1]

  const onlyNumber = text.match(/^(\d+)$/)
  if (onlyNumber) return onlyNumber[1]

  return null
}

export function detectFloor(floor?: string | null, name?: string | null): string {
  return extractFloorNumber(floor) ?? extractFloorNumber(name) ?? '미지정'
}

export function formatFloorLabel(floor?: string | null, name?: string | null): string {
  const key = detectFloor(floor, name)
  return key === '미지정' ? '층 미지정' : `${key}층`
}

export function canonicalFloor(floor?: string | null, name?: string | null): string | null {
  const key = detectFloor(floor, name)
  return key === '미지정' ? null : key
}

export function toFloorSelectValue(floor?: string | null, name?: string | null): string {
  return canonicalFloor(floor, name) ?? ''
}
