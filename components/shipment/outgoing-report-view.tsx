'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { Copy, FileCheck, FileSpreadsheet, Layers, Printer, Save } from 'lucide-react'
import { DocStatusMenu, docStatusOf, docStatusPatch } from '@/components/shipment/doc-status-menu'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { type ApprovalRequest } from '@/lib/approval'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { BAND_BUTTON, BAND_BUTTON_PRIMARY, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { BackButton } from '@/components/shared/back-button'
import { DocFormSelect } from '@/components/shipment/doc-form-select'
import { ShipmentDocFlowNav } from '@/components/shipment/shipment-doc-flow-nav'
import { ShipmentTabNav } from '@/components/shipment/shipment-tab-nav'
import { BulkSaveDialog } from '@/components/shipment/bulk-save-dialog'
import { DocSiblingList } from '@/components/shipment/doc-sibling-list'
import { sheetToExcel } from '@/components/shipment/sheet-to-excel'
import { dashedDate, formatLotRange, lotTail, parseLotRange } from '@/lib/lot-range'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { JSON_HEADERS } from '@/lib/auth-client'
import { saveSheetDocument } from '@/lib/sheet-document'
import { CERTIFICATE_TYPE } from '@/lib/file-types'
import { useEmbedPreview } from '@/hooks/use-embed-preview'
import { cn } from '@/lib/utils'
import { splitLotRange, type PlatingLink, type Report } from '@/components/shipment/outgoing-forms/sheet-parts'
import { form2ItemsOf, form2RowsFromCards, form2RowsOf, OutgoingForm2, platingParts, type PlatedCard } from '@/components/shipment/outgoing-forms/form-2'
import { HanbitSheet } from '@/components/shipment/outgoing-forms/hanbit-sheet'
import { HanbitMeasureDialog } from '@/components/shipment/outgoing-forms/hanbit-measure-dialog'
import { ThicknessDialog } from '@/components/shipment/outgoing-forms/thickness-dialog'
import { ThicknessSheetPage } from '@/components/shipment/outgoing-forms/thickness-sheet'
import { localIsoDate } from '@/lib/date-nav'
import { normalizeReport, formForCustomer, joinLotRange, padLotNumber, uniqueNames, sortDimensions, parseSizeSpec, configNames } from '@/components/shipment/outgoing-forms/report-model'
import { CatalogField, Form2DataDialog, lotSpanOf, ZOOM_LABEL_OFFSET } from '@/components/shipment/outgoing-forms/report-dialogs'

type ReportCard = PlatedCard & { id?: string; quantity?: string; barcode?: string; inventoryId?: string; sourceIncomingId?: string; sortOrder?: number; createdAt?: string }

/** 이 출하성적서와 같은 입고에서 나온 이력카드들 (로트 범위로 거르기 전). 로트마다 바코드가 달라도 같은 입고면 한 묶음이다. */
function inboundCards(current: Report, cards: ReportCard[]) {
  const code = current.barcode.trim().toUpperCase()
  const source = cards.find((card) => card.id === current.sourceLotCardId)
  return cards.filter((card) => (code && card.barcode?.trim().toUpperCase() === code)
    || card.id === current.sourceLotCardId
    || (!!source?.sourceIncomingId && card.sourceIncomingId === source.sourceIncomingId)
    || (!!source?.inventoryId && card.inventoryId === source.inventoryId))
}

/**
 * 이 출하성적서에 들어가는 이력카드(롤)들. 같은 바코드·같은 수입검사에서 나온 카드를 모은다.
 * 로트 범위(01~04)가 있으면 그 번호의 카드만, 한 장짜리 성적서면 그 LOT 번호의 카드만.
 */
function reportCards(current: Report, cards: ReportCard[]) {
  let group = inboundCards(current, cards)
  const range = parseLotRange(current.lotRange)
  if (range.length > 0) {
    group = group.filter((card) => {
      const seq = lotTail(card.lotNo)
      return seq !== null && range.includes(seq)
    })
  } else if (current.lotNo.trim() && group.some((card) => card.lotNo?.trim() === current.lotNo.trim())) {
    group = group.filter((card) => card.lotNo?.trim() === current.lotNo.trim())
  }
  return group
}

/** 로트(이력카드)들의 수량 합계: 로트마다 도금 후 수량, 없으면 해당 롤 무게. 합칠 값이 없으면 빈 글자. 예) '211 Kg' */
function lotSizeOf(cards: ReportCard[]) {
  const toNumber = (value: unknown) => Number(String(value ?? '').replace(/[^0-9.]/g, '')) || 0
  const sum = cards.reduce((total, card) => total + (toNumber(card.platedQuantity) || toNumber((card as { rollWeight?: string }).rollWeight)), 0)
  if (sum <= 0) return ''
  const unit = cards.map((card) => (card.platedQuantity || (card as { rollWeight?: string }).rollWeight || '').match(/[A-Za-z]+/)?.[0]).find(Boolean) ?? 'Kg'
  return `${Math.round(sum * 100) / 100} ${unit}`
}

/** 이 출하성적서와 같은 입고의 이력카드를 모두 불러온다 (로트마다 바코드가 달라도 같은 입고면 함께). */
async function loadInboundCards(code: string): Promise<ReportCard[]> {
  const response = await fetch(code ? `/api/lot-cards?barcode=${encodeURIComponent(code)}` : '/api/lot-cards', { cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(body?.data)) throw new Error('lot-cards')
  let loaded = body.data as ReportCard[]
  const inventoryId = loaded.find((card) => card.inventoryId)?.inventoryId
  if (inventoryId) {
    const more = await fetch(`/api/lot-cards?inventoryId=${encodeURIComponent(inventoryId)}`, { cache: 'no-store' }).then((res) => res.json()).catch(() => null)
    if (Array.isArray(more?.data)) loaded = [...loaded, ...(more.data as ReportCard[]).filter((card) => !loaded.some((item) => item.id === card.id))]
  }
  return loaded
}

export function OutgoingReportView() {
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const canWrite = user?.role === 'editor' || user?.role === 'admin'
  const [reports, setReports] = useState<Report[]>([])
  const [activeId, setActiveId] = useState('')
  const [ready, setReady] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Report | null>(null)
  const [approval, setApproval] = useState<ApprovalRequest | null>(null)
  const [companies, setCompanies] = useState<string[]>([])
  const [links, setLinks] = useState<PlatingLink[]>([])
  const [excelBusy, setExcelBusy] = useState(false)
  // 실제 배율 110%를 기본으로 하되 화면 표시는 100%로 보이게 한다.
  const [previewZoom, setPreviewZoom] = useState(110)
  const [dimensionOpen, setDimensionOpen] = useState(false)
  const [thicknessOpen, setThicknessOpen] = useState(false)
  /** 성적서 뒤에 붙는 도금두께 성적서 화면들 (저장하면 같은 PDF 뒤 쪽이 된다) */
  const thicknessRefs = useRef<(HTMLElement | null)[]>([])
  const previewDrag = useRef<{ x: number; y: number; left: number; top: number; pointerId: number } | null>(null)
  const savedSnapshot = useRef<Map<string, string>>(new Map())
  const articleRef = useRef<HTMLElement>(null)
  const [finishing, setFinishing] = useState(false)
  const reportsRef = useRef(reports)
  const saveQueue = useRef(Promise.resolve())
  reportsRef.current = reports
  const report = reports.find((item) => item.id === activeId) ?? null
  // 같은 입고 바코드(없으면 같은 이력카드)로 만든 출하성적서들. 나눠 출하하면 여러 장일 수 있다.
  const siblings = report
    ? reports
      .filter((item) => item.id === report.id
        || (report.barcode && item.barcode.toUpperCase() === report.barcode.toUpperCase())
        || (!report.barcode && report.sourceLotCardId && item.sourceLotCardId === report.sourceLotCardId))
      .sort((a, b) => (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity) || a.createdAt.localeCompare(b.createdAt))
    : []
  const embed = useEmbedPreview(searchParams, !!report)

  useEffect(() => {
    let stop = false
    async function load() {
      const response = await fetch('/api/outgoing-reports', { cache: 'no-store' })
      const body = await response.json().catch(() => null)
      if (stop) return
      const loaded = response.ok && Array.isArray(body?.data)
        ? (body.data as Partial<Report>[]).map((item) => normalizeReport(item)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : []
      savedSnapshot.current = new Map(loaded.map((item) => [item.id, JSON.stringify(item)]))
      setReports(loaded)
      setActiveId('')
      setReady(true)
      if (!response.ok) toast.error('출하성적서를 불러오지 못했습니다.')
    }
    void load()
    return () => { stop = true }
  }, [])

  const openedQuery = useRef(false)
  useEffect(() => {
    if (!ready || openedQuery.current) return
    const id = searchParams.get('open')
    if (!id) {
      openedQuery.current = true
      return
    }
    const found = reports.find((item) => item.id === id)
    if (!found) return
    openedQuery.current = true
    setActiveId(found.id)
  }, [ready, reports, searchParams])

  useEffect(() => {
    let stop = false
    async function loadLists() {
      const [companyRes, platingInfoRes] = await Promise.all([
        fetch('/api/config?name=companies', { cache: 'no-store' }).then((response) => response.json()).catch(() => null),
        fetch('/api/plating-info', { cache: 'no-store' }).then((response) => response.json()).catch(() => null),
      ])
      if (stop) return
      setCompanies(configNames(companyRes))
      const rows = Array.isArray(platingInfoRes?.rows) ? platingInfoRes.rows as Partial<PlatingLink & { gold?: string; nickel?: string }>[] : []
      setLinks(rows.flatMap((row) => {
        const company = row.company?.trim() || ''
        const product = row.product?.trim() || ''
        if (!company || !product) return []
        const specification = row.specification?.trim() || [row.gold, row.nickel].filter(Boolean).join(' / ')
        return [{
          company,
          product,
          material: row.material?.trim() || '',
          specification,
          fullWidth: row.fullWidth?.trim() || '',
          gap: row.gap?.trim() || '',
          plateWidth: row.plateWidth?.trim() || '',
        }]
      }))
    }
    void loadLists()
    return () => { stop = true }
  }, [])

  useEffect(() => {
    // 미리보기(embed)는 보기만 한다. 열면서 자동으로 채워지는 값도 저장하지 않는다.
    if (!ready || authLoading || !canWrite || embed) return
    const timer = window.setTimeout(() => {
      saveQueue.current = saveQueue.current.then(async () => {
        const current = reportsRef.current
        const nextIds = new Set(current.map((item) => item.id))
        const removed = [...savedSnapshot.current.keys()].filter((id) => !nextIds.has(id))
        const changed = current.filter((item) => savedSnapshot.current.get(item.id) !== JSON.stringify(item))
        if (removed.length === 0 && changed.length === 0) return
        const results = await Promise.all([
          ...removed.map((id) => fetch('/api/outgoing-reports', {
            method: 'DELETE',
            headers: JSON_HEADERS,
            body: JSON.stringify({ id }),
          })),
          ...changed.map((item) => fetch('/api/outgoing-reports', {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify(item),
          })),
        ])
        const failed = results.find((response) => !response.ok)
        if (failed) {
          const reason = await failed.json().catch(() => null)
          toast.error(reason?.error || '출하성적서를 저장하지 못했습니다.')
          return
        }
        for (const id of removed) savedSnapshot.current.delete(id)
        for (const item of changed) savedSnapshot.current.set(item.id, JSON.stringify(item))
      }).catch(() => {
        toast.error('출하성적서를 저장하지 못했습니다.')
      })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [reports, ready, authLoading, canWrite, embed])

  useEffect(() => {
    const onBefore = () => document.body.classList.add('outgoing-report-print')
    const onAfter = () => document.body.classList.remove('outgoing-report-print')
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    const today = localIsoDate()
    setReports((current) => {
      let changed = false
      const next = current.map((item) => {
        if (item.issuedOn) return item
        changed = true
        return { ...item, issuedOn: today, updatedAt: new Date().toISOString() }
      })
      return changed ? next : current
    })
  }, [ready])

  useEffect(() => {
    if (!ready || !report?.id) {
      setApproval(null)
      return
    }
    const sheetId = report.id
    let stop = false
    async function loadApproval() {
      const response = await fetch('/api/approvals', { cache: 'no-store' })
      const data = await response.json().catch(() => null)
      if (stop || !response.ok || !Array.isArray(data?.data)) return
      const rows = (data.data as ApprovalRequest[])
        .filter((item) => item.target?.kind === 'outgoing-report' && item.target.sheetId === sheetId && item.status !== 'cancelled')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      setApproval(rows[0] ?? null)
    }
    void loadApproval()
    return () => { stop = true }
  }, [ready, report?.id])

  // 로트 범위가 비어 있으면 같은 입고의 이력카드 LOT 번호들로 채운다.
  // 예) 이력카드 20261127-01 ~ 04 → 로트번호 20261127, 범위 01~04 → 머리칸 '20261127-01 ~ 04'
  useEffect(() => {
    if (!ready || !canWrite || !activeId) return
    const current = reportsRef.current.find((item) => item.id === activeId)
    if (!current || current.done || current.lotRange.trim()) return
    let stop = false
    void fetch('/api/lot-cards', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => {
        if (stop || !Array.isArray(body?.data)) return
        const cards = body.data as { id?: string; barcode?: string; sourceIncomingId?: string; lotNo?: string }[]
        const code = current.barcode.trim().toUpperCase()
        const source = cards.find((card) => card.id === current.sourceLotCardId)
        const group = cards.filter((card) => (code && card.barcode?.trim().toUpperCase() === code)
          || card.id === current.sourceLotCardId
          || (!!source?.sourceIncomingId && card.sourceIncomingId === source.sourceIncomingId))
        const next = lotSpanOf(group.map((card) => card.lotNo ?? ''))
        if (!next) return
        const latest = reportsRef.current.find((item) => item.id === activeId)
        if (!latest || latest.lotRange.trim() || (latest.lotNo === next.lotNo && !next.lotRange)) return
        patch(next)
      })
      .catch(() => undefined)
    return () => { stop = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, canWrite, activeId])

  // 치수검사 표를 이력카드(롤)마다 적은 도금 후 측정값으로 채운다 (form2RowsFromCards).
  // 성적서를 열어 두는 동안 5초마다, 그리고 이 창으로 돌아올 때마다 다시 봐서 이력카드에서 고친 값이 바로 들어온다.
  useEffect(() => {
    if (!ready || !canWrite || !activeId || embed) return
    let stop = false
    let busy = false
    const sync = async () => {
      const current = reportsRef.current.find((item) => item.id === activeId)
      if (busy || document.hidden || !current || current.done || current.formId === 'hanbit') return
      busy = true
      try {
        const loaded = await loadInboundCards(current.barcode.trim())
        if (stop) return
        const latest = reportsRef.current.find((item) => item.id === activeId)
        if (!latest || latest.done || latest.formId === 'hanbit') return
        const inRange = reportCards(latest, loaded)
        const outOfRange = inboundCards(latest, loaded).filter((card) => !inRange.some((item) => item.id === card.id))
        const cards = inRange
          .sort((a, b) => (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity) || (a.lotNo ?? '').localeCompare(b.lotNo ?? '') || (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
        const next = form2RowsFromCards(latest, form2ItemsOf(latest, links), cards, outOfRange)
        // LOT SIZE(수량): 이 성적서에 들어가는 로트들의 수량 합계. 비어 있거나, 전에 자동으로 넣은 값 그대로이거나, 이력카드의 전체 무게 그대로일 때만 따라 바꾼다.
        const autoSize = lotSizeOf(cards)
        const sizeNow = latest.lotSize.trim()
        const linked = { ...(next?.form2Linked ?? latest.form2Linked ?? {}) }
        const wholeTotals = new Set(inboundCards(latest, loaded).map((card) => (card.quantity ?? '').trim()).filter(Boolean))
        const sizeChange = autoSize && sizeNow !== autoSize && (!sizeNow || sizeNow === linked['#lotSize'] || wholeTotals.has(sizeNow))
          ? { lotSize: autoSize, form2Linked: { ...linked, '#lotSize': autoSize } }
          : null
        if (next || sizeChange) patch({ ...next, ...sizeChange })
      } catch {
        // 이력카드를 읽지 못하면 다음 차례에 다시 본다.
      } finally {
        busy = false
      }
    }
    void sync()
    const timer = window.setInterval(() => { void sync() }, 5000)
    const onFocus = () => { void sync() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      stop = true
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, canWrite, activeId, embed, links, report?.lotNo, report?.lotRange])

  useEffect(() => {
    if (!ready || !activeId) return
    const current = reportsRef.current.find((item) => item.id === activeId)
    if (!current) return
    // 치수검사 1번 줄(전폭) 규격은 품목 규격(0.3*68 → 68)에서 가져온다.
    const fullWidth = parseSizeSpec(current.product || current.spec).fullWidth
    const nextDimensions = current.dimensions.map((row, index) => (index === 0 ? { ...row, spec: fullWidth } : row))
    const unchanged = nextDimensions[0]?.spec === current.dimensions[0]?.spec
    if (unchanged) return
    patch({ dimensions: nextDimensions })
  }, [ready, activeId, links, report?.customer, report?.product, report?.spec, report?.material, report?.platingSpec])

  /** 완료는 상태(작성중 ↔ 완료)만 바꾼다. 문서탐색기 저장은 '저장' 버튼으로 따로 한다. */
  function setStatus(status: Parameters<typeof docStatusPatch>[0]) {
    if (picked.length) { bulkStatus(picked, status); return }
    if (!report) return
    patch(docStatusPatch(status))
  }

  /** 지금 서식을 PDF로 만들어 문서탐색기(출하성적서)에 저장한다. 다시 저장하면 이전 문서를 새 것으로 바꾼다. */
  /**
   * 문서탐색기 수량 칸 값: 성적서에 적힌 수량(LOT 크기)을 그대로 쓴다.
   * 성적서의 LOT 크기가 비어 있을 때만, 이 성적서에 들어가는 이력카드들의 도금 후 수량을 더해서 쓴다 (도금 후가 비어 있는 카드는 해당 롤 무게).
   * 성적서 화면의 값은 바꾸지 않는다.
   */
  async function explorerQuantity(current: Report): Promise<{ quantity?: number; quantityUnit?: 'EA' }> {
    const toNumber = (value: unknown) => Number(String(value ?? '').replace(/[^0-9.]/g, ''))
    const written = toNumber(current.lotSize)
    if (written > 0) return { quantity: written, quantityUnit: 'EA' }
    try {
      const response = await fetch('/api/lot-cards', { cache: 'no-store' })
      const body = await response.json().catch(() => null)
      if (response.ok && Array.isArray(body?.data)) {
        const group = reportCards(current, body.data as ReportCard[])
        const sum = group.reduce((total, card) => total + (toNumber(card.platedQuantity) || toNumber(card.rollWeight)), 0)
        if (sum > 0) return { quantity: sum, quantityUnit: 'EA' }
      }
    } catch {
      // 이력카드를 읽지 못하면 수량 없이 저장한다.
    }
    return {}
  }

  async function saveToExplorer(quiet = false) {
    if (!report || finishing) return false
    if (!articleRef.current) {
      if (!quiet) toast.error('출하성적서 화면을 찾지 못해 문서관리에 저장하지 못했습니다.')
      return false
    }
    setFinishing(true)
    try {
      // 도금두께 성적서는 출하성적서 PDF 의 2쪽부터 이어 붙인다 (한 장당 한 쪽).
      const thicknessNodes = thicknessRefs.current.slice(0, report.thickness?.length ?? 0).filter((node): node is HTMLElement => !!node)
      if (thicknessNodes.length < (report.thickness?.length ?? 0)) toast.warning('도금두께 성적서 화면을 찾지 못해 일부가 빠진 채 저장합니다. 화면을 새로고침한 뒤 다시 저장해 주세요.')
      const saved = await saveSheetDocument({
        node: articleRef.current,
        extraNodes: thicknessNodes,
        documentType: CERTIFICATE_TYPE,
        sourceSheetId: report.id,
        company: report.customer,
        product: report.product || report.spec,
        lotStart: report.lotNo,
        material: report.material,
        specification: report.platingSpec,
        issueDate: report.issuedOn,
        floor: report.floor,
        ...(await explorerQuantity(report)),
      })
      if (!quiet) {
        if (saved.ok) toast.success('문서관리에 출하성적서로 저장했습니다.')
        else toast.error(saved.error)
      }
      return saved.ok
    } finally {
      setFinishing(false)
    }
  }

  /** 체크한 출하성적서의 상태를 한꺼번에 바꾼다. 저장은 목록이 바뀌면 자동으로 된다. */
  function bulkStatus(ids: string[], status: Parameters<typeof docStatusPatch>[0]) {
    const now = new Date().toISOString()
    setReports((current) => current.map((item) => ids.includes(item.id) ? { ...item, ...docStatusPatch(status), updatedAt: now } : item))
    toast.success(`출하성적서 ${ids.length}장을 ${status === 'done' ? '완료' : status === 'defect' ? '불량' : '작성중'}으로 바꿨습니다.${status === 'defect' ? ' (부적합 등록 없음)' : ''}`)
  }

  /** 체크한 출하성적서를 하나씩 화면에 띄워 문서탐색기에 저장한다. (서식 화면을 PDF로 만들기 때문에 성적서마다 화면을 바꿔야 한다.) */
  const [bulkQueue, setBulkQueue] = useState<string[]>([])
  const [bulkTotal, setBulkTotal] = useState(0)
  const [checkedIds, setCheckedIds] = useState<string[]>([])
  const picked = checkedIds.filter((id) => siblings.some((item) => item.id === id))
  const bulkRun = useRef<{ busy: boolean; ok: number; fail: number; back: string }>({ busy: false, ok: 0, fail: 0, back: '' })
  function bulkSave(ids: string[]) {
    if (!ids.length || bulkQueue.length) return
    // 목록에 보이는 순서대로 한 장씩 저장한다.
    const ordered = siblings.map((item) => item.id).filter((id) => ids.includes(id))
    bulkRun.current = { busy: false, ok: 0, fail: 0, back: activeId }
    setBulkTotal(ordered.length)
    setBulkQueue(ordered)
    setActiveId(ordered[0])
  }
  useEffect(() => {
    const run = bulkRun.current
    if (!bulkQueue.length || run.busy || !report || report.id !== bulkQueue[0]) return
    run.busy = true
    void (async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 500))
      if (await saveToExplorer(true)) run.ok += 1
      else run.fail += 1
      run.busy = false
      const rest = bulkQueue.slice(1)
      setBulkQueue(rest)
      if (rest.length) { setActiveId(rest[0]); return }
      if (run.back) setActiveId(run.back)
      setBulkTotal(0)
      if (run.fail) toast.error(`문서관리에 ${run.ok}장 저장, ${run.fail}장은 저장하지 못했습니다.`)
      else toast.success(`출하성적서 ${run.ok}장을 문서관리에 저장했습니다.`)
    })()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkQueue, report?.id])

  function patch(partial: Partial<Report>) {
    setReports((current) => current.map((item) => item.id === activeId ? { ...item, ...partial, updatedAt: new Date().toISOString() } : item))
  }

  function kept(options: string[], current: string) {
    if (current && options.includes(current)) return current
    return options.length === 1 ? options[0] : ''
  }

  function chooseCustomer(customer: string) {
    const rows = customer ? links.filter((row) => row.company === customer) : []
    const products = sortDimensions(uniqueNames(rows.map((row) => row.product)))
    const product = kept(products, report?.product || report?.spec || '')
    const materials = uniqueNames(rows.map((row) => row.material))
    const plating = uniqueNames(rows.map((row) => row.specification))
    patch({
      customer,
      product,
      spec: product,
      material: kept(materials, report?.material ?? ''),
      platingSpec: kept(plating, report?.platingSpec ?? ''),
      formId: formForCustomer(customer, report?.formId),
    })
  }

  function chooseProduct(product: string) {
    if (!report) return
    const rows = links.filter((row) => (!report.customer || row.company === report.customer) && (!product || row.product === product))
    const materials = uniqueNames(rows.map((row) => row.material))
    const plating = uniqueNames(rows.map((row) => row.specification))
    patch({
      product,
      spec: product,
      material: kept(materials, report.material),
      platingSpec: kept(plating, report.platingSpec),
    })
  }

  /** 품명 칸에서 새 품목 추가: 도금 정보 설정에 '고객 · 품목' 한 줄을 넣어 다음 성적서에서도 고를 수 있게 한다. */
  async function createProduct(name: string) {
    const customer = report?.customer ?? ''
    if (!customer) throw new Error('고객명을 먼저 고르세요.')
    const response = await fetch('/api/plating-info', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ company: customer, product: name }) })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(result.error || '품명을 추가하지 못했습니다.')
    const product = String(result.row?.product ?? name)
    setLinks((current) => current.some((row) => row.company === customer && row.product === product)
      ? current
      : [...current, { company: customer, product, material: '', specification: '', fullWidth: '', gap: '', plateWidth: '' }])
    return product
  }

  function chooseMaterial(material: string) {
    if (!report) return
    const product = report.product || report.spec
    const rows = links.filter((row) => (!report.customer || row.company === report.customer) && (!product || row.product === product) && (!material || row.material === material))
    const plating = uniqueNames(rows.map((row) => row.specification))
    patch({ material, platingSpec: kept(plating, report.platingSpec) })
  }

  const scoped = report?.customer ? links.filter((row) => row.company === report.customer) : links
  const pickedProduct = report?.product || report?.spec || ''
  const itemRows = scoped.filter((row) => !pickedProduct || row.product === pickedProduct)
  const productOptions = sortDimensions(uniqueNames(scoped.map((row) => row.product)))
  const materialOptions = uniqueNames(itemRows.map((row) => row.material))
  const platingOptions = uniqueNames(itemRows.filter((row) => !report?.material || row.material === report.material).map((row) => row.specification))

  function startPreviewDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, select, button, a, [role="button"]')) return
    event.preventDefault()
    const scroller = event.currentTarget
    previewDrag.current = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, top: scroller.scrollTop, pointerId: event.pointerId }
    scroller.setPointerCapture(event.pointerId)
  }

  function movePreviewDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = previewDrag.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const scroller = event.currentTarget
    scroller.scrollLeft = drag.left - (event.clientX - drag.x)
    scroller.scrollTop = drag.top - (event.clientY - drag.y)
  }

  function endPreviewDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (previewDrag.current?.pointerId !== event.pointerId) return
    previewDrag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const locked = !canWrite

  /** 같은 입고로 출하성적서를 한 장 더 만든다. 수량(LOT Size)과 로트 범위는 비워 둔다. */
  /**
   * Excel 다운로드. 한빛티앤아이 양식은 고객 엑셀 양식(품명 mm 규격 시트)에 채우고,
   * 다른 양식은 화면의 성적서 모양을 그대로 엑셀 시트로 옮긴다.
   */
  async function downloadExcel() {
    if (!report || excelBusy) return
    setExcelBusy(true)
    try {
      if (report.formId !== 'hanbit') {
        if (!articleRef.current) throw new Error('성적서 화면을 찾지 못했습니다.')
        const name = [report.customer, report.lotNo].map((part) => part.trim()).filter(Boolean).join('_')
        await sheetToExcel(articleRef.current, `출하성적서${name ? `_${name}` : ''}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'), '출하성적서')
        return
      }
      const response = await fetch('/api/outgoing-reports/hanbit-excel', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ report }) })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw new Error(result.error || '엑셀을 만들지 못했습니다.')
      }
      const disposition = response.headers.get('Content-Disposition') ?? ''
      const filename = decodeURIComponent(disposition.match(/filename\*=UTF-8''([^;]+)/)?.[1] ?? '한빛티앤아이_검사성적서.xlsx')
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '엑셀을 만들지 못했습니다.')
    } finally {
      setExcelBusy(false)
    }
  }

  /**
   * 출하성적서 복사. 같은 입고의 이력카드(롤) 중 다른 성적서(원본 포함)가 아직 안 쓴 로트만 로트 범위로 넣어서
   * 번호가 겹치지 않게 한다. 예) 첫 성적서가 01~03 이면 복사본은 04~05, 02~03 이면 01, 04~05.
   */
  async function copyReport() {
    if (!report) return
    let cards: ReportCard[] = []
    try {
      cards = inboundCards(report, await loadInboundCards(report.barcode.trim()))
    } catch {
      // 이력카드를 못 읽으면 범위 없이 복사한다.
    }
    const tails = cards.flatMap((card) => { const tail = lotTail(card.lotNo); return tail === null ? [] : [tail] })
    const used = new Set(siblings.flatMap((item) => parseLotRange(item.lotRange)))
    const left = tails.filter((tail) => !used.has(tail))
    if (tails.length > 0 && left.length === 0) {
      toast.error('이 입고의 로트가 모두 다른 출하성적서에 들어 있어 복사할 로트가 없습니다.')
      return
    }
    const width = Math.max(2, ...cards.map((card) => (card.lotNo?.match(/-(\d+)$/)?.[1] ?? '').length))
    const inRange = cards.filter((card) => { const tail = lotTail(card.lotNo); return tail !== null && left.includes(tail) })
    const size = lotSizeOf(inRange)
    const now = new Date().toISOString()
    const next: Report = {
      ...report,
      id: crypto.randomUUID(),
      done: false,
      defect: false,
      sortOrder: undefined,
      createdAt: now,
      updatedAt: now,
      lotRange: tails.length > 0 ? formatLotRange(left, width) : '',
      lotSize: size,
      visual: [...report.visual],
      dimensions: report.dimensions.map((row) => ({ ...row })),
      // 치수검사 표는 새 로트 범위의 이력카드로 다시 채운다 (원본의 측정값은 가져오지 않는다).
      form2Rows: form2RowsOf({ ...report, form2Rows: undefined, dimensions: [] }),
      form2Linked: size ? { '#lotSize': size } : {},
      // 도금두께는 LOT마다 따로 재므로 복사하지 않는다.
      thickness: undefined,
    }
    setReports((current) => [next, ...current])
    setActiveId(next.id)
  }

  function removeReport() {
    if (!pendingDelete) return
    const next = reports.filter((item) => item.id !== pendingDelete.id)
    setReports(next)
    if (activeId === pendingDelete.id) {
      const sibling = siblings.find((item) => item.id !== pendingDelete.id) ?? next.find((item) => item.floor === pendingDelete.floor && !item.done) ?? next.find((item) => !item.done) ?? next[0]
      setActiveId(sibling?.id ?? '')
    }
    setPendingDelete(null)
  }


  return (
    <div className={cn(PAGE_SHELL, 'outgoing-report-screen')}>
      <div className="no-print contents">
        <PageHeader
          tone="teal"
          icon={FileCheck}
          eyebrow="재고 관리"
          title="출하성적서"
          leading={<BackButton href="/shipment" label="재고 관리 목록으로" />}
          description="고객명, 품명, 로트번호를 적으면 오른쪽 미리보기에 들어갑니다. 완료·인쇄는 위 흐름 바에서 합니다."
          actions={(
            <>
              <DocFormSelect kind="outgoing" value={report?.formId} onChange={(formId) => patch({ formId })} disabled={!canWrite || !report} />
              {canWrite && (
                <Button variant="outline" className={BAND_BUTTON} disabled={!report || finishing || bulkQueue.length > 0} onClick={() => (picked.length ? bulkSave(picked) : void saveToExplorer())}>
                  <Save className="h-4 w-4" /> {finishing || bulkQueue.length > 0 ? '저장 중…' : picked.length ? `저장 (${picked.length}장)` : '저장'}
                </Button>
              )}
              {canWrite && (
                <Button variant="outline" className={BAND_BUTTON} disabled={!report} onClick={copyReport}>
                  <Copy className="h-4 w-4" /> 복사
                </Button>
              )}
              <Button variant="outline" className={BAND_BUTTON} disabled={!report || excelBusy} onClick={() => void downloadExcel()}>
                <FileSpreadsheet className="h-4 w-4" /> {excelBusy ? '만드는 중…' : 'Excel 다운로드'}
              </Button>
              <Button className={BAND_BUTTON_PRIMARY} disabled={!report} onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> 인쇄
              </Button>
            </>
          )}
        />
        {!embed && <ShipmentTabNav />}
        <ShipmentDocFlowNav
          step="outgoing"
          currentId={report?.id}
          from={report ? { sourceLotCardId: report.sourceLotCardId } : undefined}
          actions={canWrite && (
            <DocStatusMenu
              className={BAND_BUTTON}
              disabled={!report}
              status={docStatusOf(report)}
              count={picked.length}
              onChange={setStatus}
              source={{ kind: 'process', company: report?.customer ?? '', product: report?.product ?? '', floor: report?.floor ?? '1' }}
            />
          )}
        />
      </div>

        <div className="outgoing-report-work flex min-h-[calc(100vh-13rem)] items-stretch gap-4">

          {!report && (
            <div className="no-print flex min-h-0 flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-400">
              이력카드에서 '출하성적서로 이어쓰기'를 눌러 성적서를 엽니다
            </div>
          )}

          {report && (
            <div className="outgoing-report-preview flex min-h-0 min-w-0 flex-1 items-start gap-4">
              {/* 목록과 입력 칸은 따로 둔다. 둘 다 스크롤을 내리면 위 흐름 바 아래에 붙어 화면을 따라 움직인다.
                  목록 카드·입력 칸·서식 종이의 윗선을 맞춘다: 서식 위 배율 줄(36px) = 목록 제목 줄(24px) + pt-3, 입력 칸은 pt-9. */}
              <aside className="no-print sticky top-20 w-64 shrink-0 self-start pt-3">
                <DocSiblingList
                  noun="출하성적서"
                  barcode={report.barcode}
                  items={siblings.map((item) => ({
                    id: item.id,
                    done: item.done,
                    defect: item.defect,
                    // 제목은 날짜(2026-12-09), 로트 범위는 그 아래 한 줄(01 ~ 05)로 따로 보여 잘리지 않게 한다.
                    title: dashedDate(item.lotNo),
                    subtitle: item.lotRange.trim().replace(/\s*[~～]\s*/g, ' ~ '),
                    chips: [['LOT Size', item.lotSize], ['발행일', item.issuedOn]],
                  }))}
                  activeId={report.id}
                  canWrite={canWrite}
                  onSelect={setActiveId}
                  onDelete={(id) => setPendingDelete(siblings.find((item) => item.id === id) ?? null)}
                  onReorder={(order) => setReports((current) => current.map((item) => {
                    const index = order.indexOf(item.id)
                    return index < 0 || item.sortOrder === index ? item : { ...item, sortOrder: index }
                  }))}
                  checked={picked}
                  onCheckedChange={setCheckedIds}
                />
              </aside>
              <div className="no-print sticky top-20 w-72 shrink-0 self-start pt-9">
                <section className="rounded-xl border bg-card p-4 shadow-sm">
                  <h2 className="text-sm font-bold text-slate-900">성적서 정보</h2>
                  <div className="mt-4 flex flex-col gap-3">
                    <CatalogField label="고객명" configName="companies" options={companies} value={report.customer} onChange={chooseCustomer} disabled={locked} />
                    <CatalogField
                      label="품명"
                      configName="products"
                      options={productOptions}
                      value={report.product || report.spec}
                      onChange={chooseProduct}
                      disabled={locked}
                      onCreate={canWrite ? createProduct : undefined}
                      createDescription={report.customer ? `도금 정보 설정의 ${report.customer} 품목에 추가되어, 다음 성적서에서도 고를 수 있습니다. 재질·도금 사양은 도금 정보 설정에서 채워 주세요.` : '고객명을 먼저 골라야 추가할 수 있습니다.'}
                    />
                    <label className="flex flex-col gap-1.5 text-sm font-medium">
                      로트번호
                      <div className="flex items-center gap-1">
                        <Input value={report.lotNo} disabled={locked} onChange={(event) => patch({ lotNo: event.target.value })} placeholder="20261119" className="h-10 min-w-0 flex-1" />
                        <span className="text-slate-400">-</span>
                        {report.lotRange.includes(',') ? (
                          // 여러 조각('01, 04~05')은 한 칸에 그대로 보이고 고친다.
                          <Input value={report.lotRange} disabled={locked} onChange={(event) => patch({ lotRange: event.target.value })} className="h-10 w-36 px-2 text-center" />
                        ) : (<>
                        <Input value={splitLotRange(report.lotRange).start} disabled={locked} inputMode="numeric" onChange={(event) => patch({ lotRange: joinLotRange(event.target.value, splitLotRange(report.lotRange).end) })} onBlur={() => patch({ lotRange: joinLotRange(padLotNumber(splitLotRange(report.lotRange).start), splitLotRange(report.lotRange).end) })} placeholder="1" className="h-10 w-12 px-1 text-center" />
                        <span className="text-slate-400">~</span>
                        <Input value={splitLotRange(report.lotRange).end} disabled={locked} inputMode="numeric" onChange={(event) => patch({ lotRange: joinLotRange(splitLotRange(report.lotRange).start, event.target.value) })} onBlur={() => patch({ lotRange: joinLotRange(splitLotRange(report.lotRange).start, padLotNumber(splitLotRange(report.lotRange).end)) })} placeholder="9" className="h-10 w-12 px-1 text-center" />
                        </>)}
                      </div>
                    </label>
                    <label className="flex flex-col gap-1.5 text-sm font-medium">
                      발행일자
                      <Input type="date" value={report.issuedOn} disabled={locked} onChange={(event) => patch({ issuedOn: event.target.value })} className="h-10" />
                    </label>
                    <CatalogField label="재질" configName="materials" options={materialOptions} value={report.material} onChange={chooseMaterial} disabled={locked} />
                    <CatalogField label="도금스펙" configName="specifications" options={platingOptions} value={report.platingSpec} onChange={(platingSpec) => patch({ platingSpec })} disabled={locked} />
                    <label className="flex flex-col gap-1.5 text-sm font-medium">
                      수량
                      <Input value={report.lotSize} disabled={locked} onChange={(event) => patch({ lotSize: event.target.value })} className="h-10" />
                    </label>
                    {/* 양식 2 의 치수검사는 서식 미리보기의 치수 표에 마우스를 올리면 뜨는 버튼으로 연다. */}
                    {report.formId === 'hanbit' && (
                      <Button type="button" variant="outline" className="h-10" disabled={locked} onClick={() => setDimensionOpen(true)}>
                        측정값 입력
                      </Button>
                    )}
                    <Button type="button" variant="outline" className="h-10" disabled={locked} onClick={() => setThicknessOpen(true)}>
                      <Layers className="h-4 w-4" /> 도금두께 입력{report.thickness?.length ? ` (${report.thickness.length}장)` : ''}
                    </Button>
                  </div>
                </section>
              </div>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch">
                <div className="no-print mb-2 flex h-7 shrink-0 items-center justify-end">
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label="미리보기 축소" className="h-7 w-7 rounded border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100" onClick={() => setPreviewZoom((value) => Math.max(60, value - 10))}>−</button>
                    <span className="w-11 text-center text-xs tabular-nums text-slate-600">{previewZoom - ZOOM_LABEL_OFFSET}%</span>
                    <button type="button" aria-label="미리보기 확대" className="h-7 w-7 rounded border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100" onClick={() => setPreviewZoom((value) => Math.min(160, value + 10))}>+</button>
                  </div>
                </div>
                <div
                  className="outgoing-sheet-scroll min-h-0 flex-1 cursor-grab overflow-auto active:cursor-grabbing"
                  onPointerDown={startPreviewDrag}
                  onPointerMove={movePreviewDrag}
                  onPointerUp={endPreviewDrag}
                  onPointerCancel={endPreviewDrag}
                >
              <article ref={articleRef} inert={embed} style={{ zoom: previewZoom / 100 }} className="outgoing-sheet mx-auto flex w-[210mm] shrink-0 flex-col bg-white px-[4mm] py-[3mm] text-[8px] text-slate-900 shadow-md ring-1 ring-black/10 print:h-[297mm] print:shadow-none print:ring-0">
                {report.formId === 'hanbit' ? (
                  <HanbitSheet report={report} writerName={user?.displayName || user?.username || ''} canUpload={canWrite && !embed} />
                ) : (
                  <OutgoingForm2 report={report} approval={approval} writerName={user?.displayName || user?.username || ''} links={links} onEditDimensions={locked || embed ? undefined : () => setDimensionOpen(true)} />
                )}
              </article>
              {report.thickness?.map((sheet, index) => (
                <ThicknessSheetPage
                  key={sheet.id}
                  ref={(node) => { thicknessRefs.current[index] = node }}
                  sheet={sheet}
                  customer={report.customer}
                  product={report.product || report.spec}
                  style={{ zoom: previewZoom / 100 }}
                  className="mt-6"
                />
              ))}
                </div>
              </div>
            </div>
          )}
        </div>

      {thicknessOpen && report && (
        <ThicknessDialog
          report={report}
          onClose={() => setThicknessOpen(false)}
          onSave={(sheets) => {
            patch({ thickness: sheets.length ? sheets : undefined })
            setThicknessOpen(false)
          }}
        />
      )}
      {dimensionOpen && report && report.formId === 'form-2' && (
        <Form2DataDialog
          items={form2ItemsOf(report, links)}
          rows={form2RowsOf(report)}
          showLot={report.form2ShowLot === true}
          platingSpec={(kind, index) => platingParts(links, report, kind)[index] ?? ''}
          onClose={() => setDimensionOpen(false)}
          onSave={(form2Items, form2Rows, form2ShowLot) => {
            patch({ form2Items, form2Rows, form2ShowLot })
            setDimensionOpen(false)
          }}
        />
      )}
      {dimensionOpen && report && report.formId === 'hanbit' && (
        <HanbitMeasureDialog
          report={report}
          onClose={() => setDimensionOpen(false)}
          onSave={(hanbit) => {
            patch({ hanbit })
            setDimensionOpen(false)
          }}
        />
      )}

      <ConfirmDeleteDialog
        open={pendingDelete != null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null) }}
        title="출하성적서 삭제"
        onConfirm={removeReport}
      >
        {pendingDelete?.lotNo.trim() ? `${pendingDelete.lotNo.trim()} 출하성적서를 삭제합니다. 되돌릴 수 없습니다.` : '이 출하성적서를 삭제합니다. 되돌릴 수 없습니다.'}
      </ConfirmDeleteDialog>
      <BulkSaveDialog open={bulkQueue.length > 0} noun="출하성적서" total={bulkTotal} done={bulkTotal - bulkQueue.length} current={report?.lotNo} />
    </div>
  )
}
