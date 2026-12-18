export interface Floor3WorkLog {
  id: string
  company: string
  product: string
  floor: 1 | 2 | 3
  unit: string
  workDate: string
  workQuantity: number
  defectQuantity: number
  /** 불량 유형. 불량수가 있을 때만 남긴다. */
  defectType?: string
  /** 불량 유형별 비율(%). 적은 유형만 남긴다. */
  defectPercents?: Record<string, number>
  sampleQuantity: number
  /** 예전에 따로 적던 출하용 검사시료. 이제 검사시료에 합쳐 적는다. 읽을 때는 sampleTotal 을 쓴다. */
  shipSampleQuantity?: number
  /** TEST시료. 고객사 요청 공정 TEST 제품으로 양품이다. */
  testQuantity?: number
  totalQuantity: number
  /** 비고 */
  note?: string
  createdAt: string
  createdBy?: string
  createdById?: string
  updatedAt?: string
  /** 이 작업에 쓴 자재(입고 id)가 반품돼 작업분까지 같이 반품됨. 재고 계산에서 뺀다. */
  returnedInventoryId?: string
}

/** 불량수 중 그 비율만큼의 수량. 중량(Kg)은 소수 둘째 자리, 낱개·롤은 반올림한 정수. */
export function defectShare(defect: number, percent: number, unit = 'EA') {
  const scale = unit === 'Kg' ? 100 : 1
  return Math.round((defect * percent * scale) / 100) / scale
}

/** '변색 90% (327개), 스크래치' 처럼 불량 유형·비율·수량을 한 줄로 */
export function defectTypeText(log: { defectType?: string; defectPercents?: Record<string, number>; defectQuantity?: number; unit?: string }) {
  return (log.defectType || '')
    .split(', ')
    .filter(Boolean)
    .map((type) => {
      const percent = log.defectPercents?.[type]
      if (!percent) return type
      const unit = log.unit || 'EA'
      const count = defectShare(Number(log.defectQuantity) || 0, percent, unit)
      return `${type} ${Math.round(percent * 100) / 100}% (${count.toLocaleString('ko-KR')}${unit === 'EA' ? '개' : unit})`
    })
    .join(', ')
}

/** 검사시료 수량 (예전 출하용 검사시료 포함) */
export function sampleTotal(log: { sampleQuantity?: number; shipSampleQuantity?: number }) {
  return (Number(log.sampleQuantity) || 0) + (Number(log.shipSampleQuantity) || 0)
}

/** 불량 수량. 검사시료·TEST시료는 불량이 아니다. */
export function defectTotal(log: { defectQuantity?: number }) {
  return Number(log.defectQuantity) || 0
}
