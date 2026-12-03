/*
 * 한빛티앤아이 모델 목록. 검사 성적서 양식은 하나(templates/hanbit-outgoing.xlsx 의 기본 시트)이고,
 * 모델마다 다른 것은 도면 그림 · 모델 · 모델 NO, 그리고 일부 모델의 측정 규격뿐이다.
 *
 * 품명에서 읽은 폭(예: 'Heat Spreader 18.6mm Body' → 18.6)으로 모델을 찾는다.
 * 목록에 없는 품명도 양식은 그대로 나오고 도면 자리만 비는데, 성적서 화면에서 그 자리를 눌러 도면 그림을 넣을 수 있다
 * (폭마다 저장되어 같은 폭의 다음 성적서에도 나온다). 모델 · 모델 NO 는 측정값 입력 창에서 적는다.
 */

export type HanbitModel = {
  /** 품명에서 읽는 제품 폭 (mm) */
  width: number
  model: string
  modelNo: string
  /** templates/hanbit-drawings 안의 도면 그림 파일. 없으면 화면에서 넣은 그림만 쓴다. */
  drawing: string
  /** 양식 기본값(도금두께 3.0 ~ 6.0 ㎛ · 반사농도 0.65 ~ 0.95)과 다른 모델만 */
  specs?: { plating?: string; density?: string }
}

export const HANBIT_MODELS: HanbitModel[] = [
  { width: 16.8, model: '16.8mm Body', modelNo: '352268HS', drawing: '16.8.png' },
  { width: 18.6, model: '18.6mm Body', modelNo: '0850283HS', drawing: '18.6.png' },
  { width: 20.6, model: '20.6mm BD 0.5T', modelNo: '0812952HS', drawing: '20.6.png' },
  { width: 23, model: '23mm BD 0.5T', modelNo: '0850509HS', drawing: '23.png' },
  { width: 27, model: '27mm Body', modelNo: '0850618HS', drawing: '27.png' },
  { width: 28.6, model: '28.6mm Body', modelNo: '', drawing: '28.6.png', specs: { plating: '2.5 ~ 6.0 ㎛', density: '0.2 ~ 0.6' } },
]

/** 품명에서 폭(mm)을 읽는다. 'Heat Spreader 18.6mm Body', '23mm BD 0.5T', '0.5*18.6' */
export function hanbitWidth(name: string): number | null {
  const text = name.trim()
  const width = text.match(/(\d+(?:\.\d+)?)\s*(?:mm|BD)/i)?.[1] ?? text.match(/\d+(?:\.\d+)?\s*[*x×X]\s*(\d+(?:\.\d+)?)/)?.[1]
  return width ? Number(width) : null
}

export function findHanbitModel(productName: string): HanbitModel | null {
  const width = hanbitWidth(productName)
  return width === null ? null : HANBIT_MODELS.find((model) => model.width === width) ?? null
}

/** 화면에서 넣은 도면을 저장하는 열쇠: 폭을 읽을 수 있으면 폭(같은 폭이면 같은 도면), 아니면 품명 */
export function hanbitDrawingKey(productName: string) {
  const width = hanbitWidth(productName)
  return width === null ? productName.trim() : String(width)
}
