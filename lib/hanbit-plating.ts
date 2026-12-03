import { HANBIT_PLATING_DEMO } from '@/lib/hanbit-plating-demo'
import type { ProcessCheckRecord, ProcessFieldSpec } from '@/lib/process-checklist'

/** 한빛 검사 성적서 양식의 도금두께 규격 3.0 ~ 6.0 ㎛ */
export const HANBIT_PLATING_FIELD: ProcessFieldSpec = { id: 'plating', no: 0, label: '도금두께', type: 'number', unit: '㎛', min: 3, max: 6 }

/** 임시 시연용: 엑셀 이력 중 점검 기록이 있는 날짜(dates)의 도금두께 측정값 */
export function hanbitDemoRecords(dates: Set<string>): ProcessCheckRecord[] {
  return HANBIT_PLATING_DEMO.flatMap(([date, ...values], row) => (
    !dates.has(date) ? [] : values.map((value, index): ProcessCheckRecord => ({
      id: `demo-${row}-${index}`,
      company: '한빛 티앤아이',
      product: '',
      writtenDate: date,
      writtenTime: `#${String(row).padStart(3, '0')} x${index + 1}`,
      author: '',
      answers: { plating: value },
      createdAt: date,
      specRevealed: true,
    }))
  ))
}
