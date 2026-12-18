/** 도면 이력관리: 도면 한 건에 개정(Rev)이 쌓인다. 개정마다 도면 파일이 하나씩 붙는다. */
export interface DrawingRevision {
  id: string
  rev: string
  /** 도면이 바뀐(접수한) 날 */
  changeDate: string
  /** 변경 내용 */
  note: string
  /** 담당자 (조직도의 사람) */
  owner?: string
  /** 특이사항 (주의할 점·참고 메모) */
  remark?: string
  /** 재질·도금스펙은 개정 때 바뀔 수 있어 개정마다 남긴다 */
  material?: string
  platingSpec?: string
  fileId: string
  fileName: string
  registeredAt: string
  registeredBy: string
}

export interface Drawing {
  id: string
  company: string
  product: string
  drawingNo: string
  /** 오래된 것부터. 마지막이 현재 도면. */
  revisions: DrawingRevision[]
  /** 삭제해도 기록과 파일은 남긴다. 목록에서만 빠진다. */
  deletedAt?: string
  /** 지운 개정, 파일을 바꾸기 전의 개정 (보존용) */
  removedRevisions?: DrawingRevision[]
}

export const DRAWING_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.dwg,.dxf'
export const DRAWING_MAX_BYTES = 30 * 1024 * 1024
