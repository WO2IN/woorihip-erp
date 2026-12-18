/** guest = 게스트(외부인). lib/nav.ts 의 GUEST_NAV 화면만 본다. */
export type UserRole = 'guest' | 'viewer' | 'editor' | 'admin'

/** 화면에서 고르는 권한. 'system' 은 관리자와 같은 권한이며 role='admin' + isSystem 으로 저장한다. */
export type RoleChoice = UserRole | 'system'
export type UserDuty = 'worker'

export interface User {
  id: string
  username: string
  displayName: string
  passwordHash: string      // scrypt$salt$key (구버전 SHA-256 hex는 로그인 시 자동 변환)
  role: UserRole
  /** 조직 직급 (예: 대리, 과장) */
  jobTitle?: string
  /** System 권한. role 은 'admin' 이라 관리자와 할 수 있는 일이 같다. */
  isSystem?: boolean
  /** 소속 부서. 조직도의 부서 이름 중 하나. */
  department?: string
  /** 부서에서 정해진다. 'worker' = 작업자 (진행현황에서 제품을 누르면 작업 창이 뜬다). */
  duty?: UserDuty
  floor?: 1 | 2 | 3
  /** 회원가입 직후 'pending'. 값이 없으면 승인된 계정. */
  status?: 'pending'
  /** 사이드바 메뉴 id 순서. 없으면 기본 순서. */
  navOrder?: string[]
  /** 결재에 쓸 서명이 저장되어 있는지. 그림 자체는 계정에만 둔다. */
  hasSignature?: boolean
  /** 마지막 API·하트비트 활동 시각 (접속 중 판별용) */
  lastSeenAt?: string
  createdAt: string
}

export interface SessionUser {
  id: string
  username: string
  displayName: string
  role: UserRole
  floor?: 1 | 2 | 3
  navOrder?: string[] | null
  hasSignature?: boolean
  jobTitle?: string
  duty?: UserDuty
  isSystem?: boolean
  department?: string
}

export interface DocumentMetadata {
  id: string
  filename: string          // stored filename (auto-generated)
  originalName: string      // original upload name
  company: string
  documentType: string
  shipmentCategory?: string
  movementType?: '입고' | '출고'
  /** 이미 있는 입출고 건에 붙인 성적서. 있으면 재고 수량으로 다시 세지 않습니다. */
  linkedMovementId?: string
  /** 1층 출고가 차감된 입고 재고 행. 없으면 오래된 입고부터 채운다. */
  consumedInboundId?: string
  /**
   * 재고 관리의 수입검사성적서·이력카드·출하성적서 화면에서 '완료'할 때 자동으로 저장된 문서의 원본 id.
   * 같은 원본을 다시 완료하면 이 문서를 교체한다. 입출고 수량으로 세지 않는다.
   */
  sourceSheetId?: string
  shipmentFloor?: 1 | 2 | 3
  floor?: 1 | 2 | 3
  lotStart: string
  lotEnd?: string
  /** 문서탐색기에서 같은 입고의 서식들을 한 폴더로 모으는 이름 (예: '20261202-01 ~ 08') */
  lotGroup?: string
  product: string
  material: string
  specification?: string
  quantity?: number
  quantityUnit?: 'Kg' | 'EA' | 'R'
  issueDate: string         // YYYY-MM-DD
  note?: string
  fileSize: number          // bytes
  year: string              // extracted from issueDate
  storagePath: string       // MinIO object key (quality/certificate/… 또는 uploads/…)
  storedFileId?: string     // stored_files.id
  createdAt: string         // ISO timestamp
  createdBy?: string        // displayName of uploader
  createdById?: string      // user id of uploader
  updatedAt?: string        // ISO timestamp of last update
  updatedBy?: string        // displayName of last editor
  updatedById?: string      // user id of last editor
}

