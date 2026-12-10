/** 수입검사 성적서·이력카드·출하성적서의 양식 목록. 양식 2 이후는 아직 미정이라 자리만 잡아 둔다. */
export type DocFormKind = 'incoming' | 'lot-card' | 'outgoing'

export const DEFAULT_FORM_ID = 'basic'
/** 출하성적서 기본 양식. 예전 양식 1('basic')로 저장된 성적서도 이 양식으로 연다. */
export const OUTGOING_DEFAULT_FORM_ID = 'form-2'

export const DOC_FORMS: Record<DocFormKind, { id: string; label: string }[]> = {
  incoming: [
    { id: DEFAULT_FORM_ID, label: '기본 양식' },
    { id: 'form-2', label: '양식 2 (미정)' },
  ],
  'lot-card': [
    { id: DEFAULT_FORM_ID, label: '기본 양식' },
    { id: 'form-2', label: '양식 2 (미정)' },
  ],
  // 출하성적서는 양식 1을 없애고 양식 2가 기본이다. 목록 맨 앞이 기본 양식.
  outgoing: [
    { id: OUTGOING_DEFAULT_FORM_ID, label: '기본 양식' },
    { id: 'hanbit', label: '한빛티앤아이' },
  ],
}
