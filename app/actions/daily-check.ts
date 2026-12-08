"use server"

import { revalidatePath } from "next/cache"
import { findOne, insertRow, removeWhere, selectWhere, updateById, writeRows } from "@/lib/local-store"
import { isDayOffDate, isWeekend, scheduledDaysForCycle } from "@/lib/date-utils"
import { assertDailySheetFloor, requireActor, requireManager, type CheckActor } from "@/lib/check-access"
import { checkStamp } from "@/lib/check-stamp"
import type { DailyCheckEntryRow, DailyCheckSheetRow, MarkLogEntry } from "@/lib/checksheet-rows"

async function staffMarkName(sheet: { equipmentId?: number }, role: "inspector" | "manager", actor: CheckActor) {
  const equip = sheet.equipmentId
    ? await findOne("equipment", (e) => e.id === sheet.equipmentId)
    : null
  const configured = role === "inspector" ? equip?.inspectorName : equip?.managerName
  const trimmed = typeof configured === "string" ? configured.trim() : ""
  return trimmed || actor.displayName
}

function nextMarkLog(
  current: MarkLogEntry[] | undefined,
  role: "inspector" | "manager",
  day: number,
  name: string,
  userId: string,
  marked: boolean,
) {
  const rest = (current ?? []).filter((row) => !(row.role === role && row.day === day))
  if (!marked) return rest
  return [...rest, { role, day, name, userId, at: new Date().toISOString() }]
}

function appendMarkLogs(
  current: MarkLogEntry[] | undefined,
  role: "inspector" | "manager",
  days: number[],
  existing: number[],
  name: string,
  userId: string,
) {
  const next = [...(current ?? [])]
  const at = new Date().toISOString()
  for (const day of days) {
    if (existing.includes(day)) continue
    next.push({ role, day, name, userId, at })
  }
  return next
}

/** 예정일 중 아직 값이 없는 칸만 symbol 로 채운다. */
async function fillEmptyEntries(
  sheetId: number,
  items: { id: number; cycle?: string | null }[],
  symbol: string,
  actor: CheckActor,
  scheduledDays: (item: { id: number; cycle?: string | null }) => number[],
) {
  const byKey = new Map<string, { id?: number; value: string | null }>()
  for (const entry of await selectWhere("dailyCheckEntries", (e) => e.sheetId === sheetId)) {
    const key = `${entry.itemId}:${entry.day}`
    if (!byKey.has(key)) byKey.set(key, entry)
  }
  const insert: Omit<DailyCheckEntryRow, "id">[] = []
  const patch: { id: number; patch: Partial<DailyCheckEntryRow> }[] = []
  for (const item of items) {
    for (const day of new Set(scheduledDays(item))) {
      const key = `${item.id}:${day}`
      const existing = byKey.get(key)
      if (existing?.value) continue
      const stamp = checkStamp(actor, symbol)
      if (existing?.id !== undefined) patch.push({ id: existing.id, patch: { value: symbol, ...stamp } })
      else insert.push({ sheetId, itemId: item.id, day, value: symbol, ...stamp })
      byKey.set(key, { ...existing, value: symbol })
    }
  }
  await writeRows("dailyCheckEntries", { insert, patch })
}

function revalidateDaily() {
  revalidatePath("/checksheets/daily")
  revalidatePath("/checksheets/daily/[equipmentId]", "layout")
}

export async function getOrCreateDailyCheckSheet(equipmentId: number, year: number, month: number) {
  const existing = await findOne(
    "dailyCheckSheets",
    (s) => s.equipmentId === equipmentId && s.year === year && s.month === month,
  )
  if (existing) return existing

  const equip = await findOne("equipment", (e) => e.id === equipmentId)
  return await insertRow("dailyCheckSheets", {
    equipmentId,
    year,
    month,
    department: equip?.department ?? null,
    manager: equip?.manager ?? null,
    writer: null,
    reviewer: null,
    approver: null,
    createdAt: new Date().toISOString(),
  })
}

export async function getDailyCheckEntries(sheetId: number) {
  return await selectWhere("dailyCheckEntries", (e) => e.sheetId === sheetId)
}

export async function upsertDailyCheckEntry(sheetId: number, itemId: number, day: number, value: string) {
  const actor = await requireActor()
  await assertDailySheetFloor(actor, sheetId)
  const stamp = checkStamp(actor, value || null)
  const existing = await findOne(
    "dailyCheckEntries",
    (e) => e.sheetId === sheetId && e.itemId === itemId && e.day === day,
  )

  if (existing) {
    await updateById("dailyCheckEntries", existing.id, { value, ...stamp })
  } else {
    await insertRow("dailyCheckEntries", { sheetId, itemId, day, value, ...stamp })
  }
  revalidateDaily()
}

export async function toggleDailyCheckMark(sheetId: number, role: "inspector" | "manager", day: number) {
  const actor = await requireActor()
  await assertDailySheetFloor(actor, sheetId)
  const sheet = await findOne("dailyCheckSheets", (s) => s.id === sheetId)
  if (!sheet) return
  const field = role === "inspector" ? "inspectorMarks" : "managerMarks"
  const current: number[] = sheet[field] ?? []
  const marked = !current.includes(day)
  const next = marked ? [...current, day].sort((a, b) => a - b) : current.filter((d) => d !== day)
  await updateById("dailyCheckSheets", sheetId, {
    [field]: next,
    markLog: nextMarkLog(
      sheet.markLog,
      role,
      day,
      await staffMarkName(sheet, role, actor),
      actor.id,
      marked,
    ),
  })
  revalidateDaily()
  return next
}

export async function fillDailyCheckSheet(
  sheetId: number,
  year: number,
  month: number,
  fromDay: number,
  toDay: number,
  symbol: string,
  items: { id: number; cycle?: string | null }[],
  inspectorCycle = "1회/일",
  managerCycle = "1회/주",
) {
  const actor = await requireActor()
  await assertDailySheetFloor(actor, sheetId)
  const sheet = await findOne("dailyCheckSheets", (s) => s.id === sheetId)
  if (!sheet) return
  const holidays: number[] = sheet.holidays ?? []
  const workdays: number[] = sheet.workdays ?? []
  const isDayOff = (day: number) => isDayOffDate(year, month, day, holidays, workdays)
  const startDay = Math.max(1, fromDay)

  await fillEmptyEntries(sheetId, items, symbol, actor, (item) =>
    scheduledDaysForCycle(year, month, startDay, toDay, item.cycle || "일", isDayOff),
  )

  const inspectorDays = scheduledDaysForCycle(year, month, startDay, toDay, inspectorCycle || "1회/일", isDayOff)
  const managerDays = scheduledDaysForCycle(year, month, startDay, toDay, managerCycle || "1회/주", isDayOff)
  const latest = await findOne("dailyCheckSheets", (s) => s.id === sheetId) ?? sheet
  const previousInspector: number[] = latest.inspectorMarks ?? []
  const previousManager: number[] = latest.managerMarks ?? []
  const inspectorMarks = Array.from(new Set([...previousInspector, ...inspectorDays])).sort((a, b) => a - b)
  const managerMarks = Array.from(new Set([...previousManager, ...managerDays])).sort((a, b) => a - b)
  const markLog = appendMarkLogs(
    appendMarkLogs(latest.markLog, "inspector", inspectorDays, previousInspector, await staffMarkName(latest, "inspector", actor), actor.id),
    "manager",
    managerDays,
    previousManager,
    await staffMarkName(latest, "manager", actor),
    actor.id,
  )
  await updateById("dailyCheckSheets", sheetId, { inspectorMarks, managerMarks, markLog })
  revalidateDaily()
}

export async function clearDailyCheckSheetEntries(sheetId: number) {
  const actor = await requireManager()
  await assertDailySheetFloor(actor, sheetId)
  await removeWhere("dailyCheckEntries", (e) => e.sheetId === sheetId)
  await updateById("dailyCheckSheets", sheetId, { inspectorMarks: [], managerMarks: [], markLog: [] })
  revalidateDaily()
}

export async function updateDailyCheckSheetFields(
  sheetId: number,
  fields: { department?: string; manager?: string; writer?: string; reviewer?: string; approver?: string },
) {
  const actor = await requireManager()
  await assertDailySheetFloor(actor, sheetId)
  await updateById("dailyCheckSheets", sheetId, fields)
  revalidateDaily()
}

export async function toggleDailyCheckHoliday(sheetId: number, day: number) {
  const actor = await requireManager()
  await assertDailySheetFloor(actor, sheetId)
  const sheet = await findOne("dailyCheckSheets", (s) => s.id === sheetId)
  if (!sheet) return []
  if (isWeekend(sheet.year, sheet.month, day)) {
    const current: number[] = sheet.workdays ?? []
    const opening = !current.includes(day)
    const next = opening ? [...current, day].sort((a, b) => a - b) : current.filter((d) => d !== day)
    const patch: Partial<DailyCheckSheetRow> = { workdays: next }
    if (!opening) {
      await removeWhere("dailyCheckEntries", (e) => e.sheetId === sheetId && e.day === day)
      patch.inspectorMarks = (sheet.inspectorMarks ?? []).filter((d: number) => d !== day)
      patch.managerMarks = (sheet.managerMarks ?? []).filter((d: number) => d !== day)
      patch.markLog = (sheet.markLog ?? []).filter((row: MarkLogEntry) => row.day !== day)
    }
    await updateById("dailyCheckSheets", sheetId, patch)
    revalidateDaily()
    return next
  }
  const current: number[] = sheet.holidays ?? []
  const adding = !current.includes(day)
  const next = adding ? [...current, day].sort((a, b) => a - b) : current.filter((d) => d !== day)
  const patch: Partial<DailyCheckSheetRow> = { holidays: next }
  if (adding) {
    await removeWhere("dailyCheckEntries", (e) => e.sheetId === sheetId && e.day === day)
    patch.inspectorMarks = (sheet.inspectorMarks ?? []).filter((d: number) => d !== day)
    patch.managerMarks = (sheet.managerMarks ?? []).filter((d: number) => d !== day)
    patch.markLog = (sheet.markLog ?? []).filter((row: MarkLogEntry) => row.day !== day)
  }
  await updateById("dailyCheckSheets", sheetId, patch)
  revalidateDaily()
  return next
}
