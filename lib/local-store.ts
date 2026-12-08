import {
  bulkWrite,
  deleteRecordsWhere,
  findRecords,
  listRecords,
  patchRecord,
  patchRecordsWhere,
} from "./records"
import type { TableRows } from "./checksheet-rows"

// 체크시트·설비 데이터. DB 전환 전 data/db.json 의 테이블 하나가 records 컬렉션 하나에 대응하고,
// 숫자 id 는 sequences 테이블에서 발급한다. 행 모양은 lib/checksheet-rows 에 표 이름별로 있다.

export type TableName = keyof TableRows
type Row<K extends TableName> = TableRows[K]
type NewRow<K extends TableName> = Omit<Row<K>, "id">

export function selectAll<K extends TableName>(table: K): Promise<Row<K>[]> {
  return listRecords<Row<K>>(table)
}

export function selectWhere<K extends TableName>(table: K, predicate: (row: Row<K>) => boolean): Promise<Row<K>[]> {
  return findRecords<Row<K>>(table, predicate)
}

export async function findOne<K extends TableName>(table: K, predicate: (row: Row<K>) => boolean): Promise<Row<K> | null> {
  return (await findRecords<Row<K>>(table, predicate, 1))[0] ?? null
}

export async function insertRow<K extends TableName>(table: K, data: NewRow<K>): Promise<Row<K>> {
  const [row] = await bulkWrite(table, { insert: [data], sequence: table })
  return row as Row<K>
}

/** 여러 행 추가·수정을 한 번에 저장한다. 반복문에서는 insertRow/updateById 대신 이것을 쓴다. */
export async function writeRows<K extends TableName>(
  table: K,
  changes: { insert?: NewRow<K>[]; patch?: { id: number; patch: Partial<Row<K>> }[] },
): Promise<Row<K>[]> {
  return (await bulkWrite(table, { ...changes, sequence: table })) as Row<K>[]
}

export function updateById<K extends TableName>(table: K, id: number, patch: Partial<Row<K>>) {
  return patchRecord<Row<K>>(table, id, patch)
}

export async function updateWhere<K extends TableName>(table: K, predicate: (row: Row<K>) => boolean, patch: Partial<Row<K>>) {
  const updated = await patchRecordsWhere<Row<K>>(table, predicate, patch)
  return updated.at(-1) ?? null
}

export async function removeWhere<K extends TableName>(table: K, predicate: (row: Row<K>) => boolean) {
  return (await deleteRecordsWhere<Row<K>>(table, predicate)).length
}
