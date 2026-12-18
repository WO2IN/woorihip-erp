// 체크시트·설비 표(lib/local-store)의 행 모양. 표 이름으로 타입을 고르므로 select/insert 결과에 따로 타입을 적지 않는다.
// 예전 데이터에 없을 수 있는 칸은 선택(?)으로 둔다.
import type { CheckStamp } from './check-stamp'

type Stamp = Partial<CheckStamp>

/** 월별 점검표 공통: 서명칸과 휴일(주중에 쉬는 날)·특근(주말에 일하는 날) */
type MonthSheet = {
  id: number
  year: number
  month: number
  holidays?: number[]
  workdays?: number[]
  writer: string | null
  reviewer: string | null
  approver: string | null
  createdAt: string
}

/** 5S·온습도 점검 대상(장소) */
type CheckTarget = {
  id: number
  name: string
  floor: string | null
  department?: string
  manager?: string
  standard?: string
  createdAt: string
}

export type EquipmentRow = {
  id: number
  name: string
  floor: string | null
  department: string | null
  manager: string | null
  inspectorName: string | null
  inspectorDesc: string | null
  inspectorCycle: string | null
  managerName: string | null
  managerDesc: string | null
  managerCycle: string | null
  escalationNote: string | null
  createdAt: string
}

export type EquipmentPhotoRow = { id: number; equipmentId: number; url: string; label: string | null; sortOrder: number; createdAt: string }

export type EquipmentEmergencyGuideRow = {
  id: number
  equipmentId: number
  emergencyType: string | null
  emergencyAction: string | null
  sortOrder: number
}

export type EquipmentEmergencyHistoryRow = {
  id: number
  equipmentId: number
  occurredDate: string | null
  cause: string | null
  action: string | null
  processedDate: string | null
  note: string | null
  sortOrder: number
}

export type DailyCheckItemRow = {
  id: number
  equipmentId: number
  itemNo: number
  content: string
  area?: string
  method: string | null
  cycle: string | null
  /** true 면 점검표 칸에 양호·주의·불량 대신 값을 직접 적는다 */
  valueInput?: boolean
  sortOrder: number
}

export type MarkLogEntry = { role: 'inspector' | 'manager'; day: number; name: string; userId: string; at: string }

export type DailyCheckSheetRow = MonthSheet & {
  equipmentId: number
  department: string | null
  manager: string | null
  /** 점검자·관리자 확인 표시를 한 날 */
  inspectorMarks?: number[]
  managerMarks?: number[]
  markLog?: MarkLogEntry[]
}

export type DailyCheckEntryRow = Stamp & { id: number; sheetId: number; itemId: number; day: number; value: string | null }

/** 예전 일상점검 이상 기록. 지금은 설비를 지울 때 함께 정리만 한다. */
export type DailyCheckIssueRow = { id: number; sheetId: number }

export type FiveSTargetRow = CheckTarget

export type FiveSCheckItemRow = { id: number; targetId: number; category: string; no: number; content: string; cycle: string; code: string }

export type FiveSSheetRow = MonthSheet & { targetId: number; remarks: string | null }

export type FiveSEntryRow = Stamp & { id: number; sheetId: number; itemCode: string; day: number; value: string | null }

export type TempHumidityTargetRow = CheckTarget & {
  tempLower: number | null
  tempUpper: number | null
  humidityLower: number | null
  humidityUpper: number | null
}

export type TempHumiditySheetRow = MonthSheet & { targetId: number; remarks: string | null }

export type TempHumidityEntryRow = Stamp & {
  id: number
  sheetId: number
  day: number
  temperature?: string | null
  humidity?: string | null
  checker?: string | null
}

export type TempHumidityIssueRow = {
  id: number
  sheetId: number
  targetId: number
  day: number
  temperature: string | null
  humidity: string | null
  immediateAction: string | null
  remeasure: string | null
  confirmedAt: string | null
  productImpact: string | null
  lot: string | null
  cause: string | null
  handler: string | null
  approver: string | null
  note: string | null
  createdAt: string
  createdBy: string | null
}

export type TableRows = {
  equipment: EquipmentRow
  equipmentPhotos: EquipmentPhotoRow
  fiveSTargets: FiveSTargetRow
  fiveSCheckItems: FiveSCheckItemRow
  fiveSSheets: FiveSSheetRow
  fiveSEntries: FiveSEntryRow
  dailyCheckItems: DailyCheckItemRow
  dailyCheckSheets: DailyCheckSheetRow
  dailyCheckEntries: DailyCheckEntryRow
  dailyCheckIssues: DailyCheckIssueRow
  equipmentEmergencyGuides: EquipmentEmergencyGuideRow
  equipmentEmergencyHistories: EquipmentEmergencyHistoryRow
  tempHumidityTargets: TempHumidityTargetRow
  tempHumiditySheets: TempHumiditySheetRow
  tempHumidityEntries: TempHumidityEntryRow
  tempHumidityIssues: TempHumidityIssueRow
}
