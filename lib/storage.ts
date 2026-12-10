import path from 'path'
import { DocumentMetadata } from './types'
import { ProcessCheckRecord, ProcessTemplate } from './process-checklist'
import { NC_VARIANTS, type CustomerNonconformity, type NcVariant, type ProcessNonconformity } from './non-conformity'
import type { Floor3WorkLog } from './floor3-work-log'
import type { WorkStage } from './stock'
import {
  deleteRecord,
  deleteRecordsWhere,
  getSetting,
  insertRecord,
  listRecords,
  patchRecord,
  putRecord,
  replaceRecords,
  setSetting,
} from './records'

export type { Floor3WorkLog }

const ROOT = process.cwd()

// 성적서 PDF는 MinIO 버킷 woorihip 또는 public/storage, 나머지 데이터는 PostgreSQL
export const STORAGE_DIR = path.join(ROOT, 'public', 'storage')

export type InventoryRecord = Pick<DocumentMetadata, 'id' | 'company' | 'product' | 'floor' | 'quantity' | 'quantityUnit' | 'issueDate' | 'lotStart' | 'createdAt' | 'createdBy' | 'createdById'> & {
  movementType: '입고'
  storagePath: 'INVENTORY'
  /** 3층 재고에서 현 재고수량에서 빼는 불량 수량 */
  defectQuantity?: number
  /** 3층 재고에서 현 재고수량에서 빼는 검사시료 수량 */
  sampleQuantity?: number
  /** 고객 소재의 작업 단계. 출고 완료는 성적서 출고로 자동 판정하므로 저장하지 않는다. */
  workStage?: WorkStage
  /** 입고등록 때 발급한 제품 바코드 */
  barcode?: string
  /** 입고등록 때 적은 롤 수. 이만큼 이력카드를 미리 만들고 수입검사 성적서의 R 칸에 넣는다. */
  rollCount?: number
  /** 롤마다 적은 수량 (롤 수와 같은 길이, 안 적은 롤은 0) */
  rollQuantities?: number[]
  /** 입고 때 정해 둔 로트번호 (로트마다 바코드를 따로 만든다) */
  rollLots?: string[]
  /** 입고 등록 화면(입고→수입검사→이력카드→출하 흐름)에서 등록한 건 */
  flow?: boolean
  /** 반품 처리한 입고. 입고내역에는 남기고 재고 계산에서는 뺀다. (예전 기록: true 면 전량 반품) */
  returned?: boolean
  /** 반품 수량. 입고 수량에서 이만큼 빼고 재고를 센다. 입고 수량과 같으면 전량 반품. */
  returnedQuantity?: number
  returnedAt?: string
  returnedBy?: string
}

export interface AuditLogEntry {
  id: string
  action: string
  target: string
  detail?: string
  userId: string
  userName: string
  createdAt: string
}

// ─── Inventory ───────────────────────────────────────────────────────────────

export function readInventory() {
  return listRecords<InventoryRecord>('inventory')
}

export async function appendInventory(record: InventoryRecord) {
  await insertRecord('inventory', record)
}

export function updateInventory(id: string, updates: Partial<InventoryRecord>) {
  return patchRecord<InventoryRecord>('inventory', id, updates)
}

export function deleteInventory(id: string) {
  return deleteRecord<InventoryRecord>('inventory', id)
}

// ─── Floor 3 work logs ───────────────────────────────────────────────────────

export function readFloor3WorkLogs() {
  return listRecords<Floor3WorkLog>('floor3WorkLogs')
}

export async function saveFloor3WorkLog(record: Floor3WorkLog) {
  await putRecord('floor3WorkLogs', record)
  return record
}

/** 총 작업수량(누적)을 다시 계산한다. 자재와 같이 반품된 작업일보는 누적에 넣지 않는다. */
export async function recomputeFloor3WorkLogTotals(company: string, product: string, unit: string, floor: 1 | 2 | 3) {
  const group = (await readFloor3WorkLogs())
    .filter((item) => item.company === company && item.product === product && item.unit === unit && (item.floor ?? 3) === floor)
    .sort((a, b) => a.workDate.localeCompare(b.workDate) || a.id.localeCompare(b.id))
  let sum = 0
  for (const item of group) {
    if (!item.returnedInventoryId) sum += item.workQuantity || 0
    if (item.totalQuantity !== sum) await saveFloor3WorkLog({ ...item, totalQuantity: sum })
  }
}

export function deleteFloor3WorkLog(id: string) {
  return deleteRecord<Floor3WorkLog>('floor3WorkLogs', id)
}

// ─── Process checks ──────────────────────────────────────────────────────────

export function readProcessChecks() {
  return listRecords<ProcessCheckRecord>('processChecks')
}

export async function appendProcessCheck(record: ProcessCheckRecord) {
  await insertRecord('processChecks', record, 'first')
}

export function updateProcessCheck(id: string, updates: Partial<ProcessCheckRecord>) {
  return patchRecord<ProcessCheckRecord>('processChecks', id, { ...updates, id })
}

export async function deleteProcessChecksForLine(lineId: string) {
  await deleteRecordsWhere<ProcessCheckRecord>('processChecks', (record) => (record.lineId ?? 'busbar-mtm') === lineId)
}

export function deleteProcessCheck(id: string) {
  return deleteRecord<ProcessCheckRecord>('processChecks', id)
}

export function readProcessTemplates() {
  return listRecords<ProcessTemplate>('processTemplates')
}

export function writeProcessTemplates(templates: ProcessTemplate[]) {
  return replaceRecords('processTemplates', templates)
}

export async function readHiddenProcessLines(): Promise<string[]> {
  const parsed = await getSetting<unknown>('processHiddenLines', [])
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
}

export async function hideProcessLine(id: string) {
  const hidden = await readHiddenProcessLines()
  if (!hidden.includes(id)) hidden.push(id)
  await setSetting('processHiddenLines', hidden)
}

// ─── Nonconformities ─────────────────────────────────────────────────────────

// variant: 고객(기본) · 입고 · 출고 부적합. 같은 양식이라 같은 함수로 각자의 목록을 읽고 쓴다.
// hidden: true 인 기록은 숨김 처리된 것이라 목록·KPI·대시보드 어디에도 나오지 않는다 (지우지 않고 값만 남겨 둔다).
export async function readCustomerNonconformities(variant: NcVariant = 'customer', includeHidden = false) {
  return (await listRecords<CustomerNonconformity>(NC_VARIANTS[variant].collection)).filter((row) => includeHidden || !row.hidden)
}

export async function appendCustomerNonconformity(record: CustomerNonconformity, variant: NcVariant = 'customer') {
  await insertRecord(NC_VARIANTS[variant].collection, record, 'first')
}

export function updateCustomerNonconformity(id: string, updates: Partial<CustomerNonconformity>, variant: NcVariant = 'customer') {
  return patchRecord<CustomerNonconformity>(NC_VARIANTS[variant].collection, id, { ...updates, id })
}

export function deleteCustomerNonconformity(id: string, variant: NcVariant = 'customer') {
  return deleteRecord<CustomerNonconformity>(NC_VARIANTS[variant].collection, id)
}

export async function readProcessNonconformities(includeHidden = false) {
  return (await listRecords<ProcessNonconformity>('processNonconformities')).filter((row) => includeHidden || !row.hidden)
}

export async function appendProcessNonconformity(record: ProcessNonconformity) {
  await insertRecord('processNonconformities', record, 'first')
}

export function updateProcessNonconformity(id: string, updates: Partial<ProcessNonconformity>) {
  return patchRecord<ProcessNonconformity>('processNonconformities', id, { ...updates, id })
}

export function deleteProcessNonconformity(id: string) {
  return deleteRecord<ProcessNonconformity>('processNonconformities', id)
}

// ─── Metadata ────────────────────────────────────────────────────────────────

export function readMetadata() {
  return listRecords<DocumentMetadata>('metadata')
}

export async function appendMetadata(doc: DocumentMetadata) {
  await insertRecord('metadata', doc)
}

export async function updateMetadata(id: string, updates: Partial<DocumentMetadata>) {
  return (await patchRecord<DocumentMetadata>('metadata', id, updates)) !== null
}

export function deleteMetadata(id: string) {
  return deleteRecord<DocumentMetadata>('metadata', id)
}

// ─── Config ──────────────────────────────────────────────────────────────────

export function readConfig(name: string) {
  return getSetting<string[]>(`config:${name}`, [])
}

export function writeConfig(name: string, data: string[]) {
  return setSetting(`config:${name}`, data)
}

// ─── File storage path ───────────────────────────────────────────────────────

export function getDocumentFilePath(relativePath: string) {
  return path.join(STORAGE_DIR, relativePath)
}

// ─── Audit log ───────────────────────────────────────────────────────────────

export function readAuditLogs() {
  return listRecords<AuditLogEntry>('auditLogs')
}

export async function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>) {
  await insertRecord(
    'auditLogs',
    {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
    },
    'first',
  )
}

export async function deleteAuditLog(id: string) {
  return (await deleteRecord('auditLogs', id)) !== null
}
