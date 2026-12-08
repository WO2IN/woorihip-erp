export interface Floor3WorkLog {
  id: string
  company: string
  product: string
  floor: 1 | 2 | 3
  unit: string
  workDate: string
  workQuantity: number
  defectQuantity: number
  sampleQuantity: number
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
