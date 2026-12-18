/** 공백·하이픈·괄호·대소문자·전각 차이만 있으면 같은 이름으로 본다. (소수점, '/', '*' 는 뜻이 있어 남긴다) */
export function foldName(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[\s\-_()[\]{},·]/g, '')
}

/** 목록에 사실상 같은 이름이 있으면 그 이름을, 없으면 null 을 돌려준다. */
export function findSameName(list: string[], value: string) {
  const key = foldName(value)
  return list.find((item) => foldName(item) === key) ?? null
}
