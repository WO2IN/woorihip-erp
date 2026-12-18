'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowDown,
  ArrowUp,
  Download,
  Package,
  Plus,
  RefreshCw,
  ArrowDownUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { canOperateFloor, homeFloor } from '@/lib/access'
import { Floor3WorkLogPanel } from '@/components/shipment/floor3-work-log-panel'
import { LotDetailPanel } from '@/components/shipment/lot-detail-panel'
import { Button } from '@/components/ui/button'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { InboundRegisterView } from '@/components/shipment/inbound-register-view'
import { useAuth } from '@/components/auth/auth-context'
import { JSON_HEADERS, apiRequest } from '@/lib/auth-client'
import { formatDotDate } from '@/lib/date-utils'
import { PdfViewerModal } from '@/components/explorer/pdf-viewer-modal'
import { DocumentMetadata } from '@/lib/types'
import {
  StockGroup,
  StockMovement,
  applyFloor3WorkLogs,
  buildLedger,
  buildLotFlow,
  buildStockGroups,
  collectMovements,
  floor1InboundChoices,
  displayDate,
  formatQuantity,
  uniqueUnits,
  type FlowLot,
} from '@/lib/stock'
import { cn } from '@/lib/utils'
import { confirmModal } from '@/components/shared/confirm-modal'
import {
  InventoryForm,
  MoveKind,
  STOCK_TAB_ACCENT,
  TabKey,
  emptyForm,
  inDateRange,
  tabFromParam,
  ledgerKey,
  uniqueSorted,
  unitRank,
} from './ledger/model'
import { StockTable } from './ledger/stock-table'
import { useShipmentData } from './ledger/use-shipment-data'
import { MovementTable } from './ledger/movement-table'
import { InventoryFormDialog } from './ledger/inventory-form-dialog'
import { AssignPreviewDialog } from './ledger/assign-preview-dialog'
import { QuantityEditDialog, OutgoingWarningDialog } from './ledger/quantity-edit-dialogs'
import { localIsoDate } from '@/lib/date-nav'
import { downloadShipmentExcel } from './ledger/download-excel'
import { ShipmentFilterBar } from './ledger/filter-bar'
import { WorkReport } from './work-report'
import { StockDetailDialog } from './ledger/stock-detail-dialog'

export function ShipmentView() {
  const { user } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const editable = Boolean(user && user.role !== 'viewer')
  const editFloor = homeFloor(user)
  const canEditMovement = (floor: string) => canOperateFloor(user, floor)
  const [downloading, setDownloading] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const closeReport = useCallback(() => setReportOpen(false), [])
  const tabParam = searchParams.get('tab')
  const [tab, setTabState] = useState<TabKey>(tabFromParam(tabParam)?.tab ?? 'flow')
  const [moveKind, setMoveKind] = useState<MoveKind>(tabFromParam(tabParam)?.kind ?? 'all')
  useEffect(() => {
    const parsed = tabFromParam(tabParam)
    if (!parsed) return
    setTabState(parsed.tab)
    if (parsed.kind) setMoveKind(parsed.kind)
  }, [tabParam])
  // 입고 등록 창을 여는 신호. 누를 때마다 1씩 올린다.
  const [inboundFormSignal, setInboundFormSignal] = useState(0)
  const setTab = (key: TabKey) => {
    setTabState(key)
    router.replace(`/shipment?tab=${key}`, { scroll: false })
  }
  const [query, setQuery] = useState('')
  const [unitView, setUnitView] = useState('EA')
  const [companyFilter, setCompanyFilter] = useState('all')
  const [productFilter, setProductFilter] = useState('all')
  const [floorFilter, setFloorFilter] = useState(editFloor ? String(editFloor) : 'all')
  const pinnedFloor = useRef(false)
  useEffect(() => {
    if (pinnedFloor.current || editFloor == null) return
    pinnedFloor.current = true
    setFloorFilter(String(editFloor))
  }, [editFloor])
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilterCount =
    Number(companyFilter !== 'all') + Number(productFilter !== 'all') + Number(Boolean(startDate || endDate))
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<InventoryForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<StockGroup | null>(null)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editedQuantities, setEditedQuantities] = useState<Record<string, number>>({})
  const [isSavingEdits, setIsSavingEdits] = useState(false)
  const [isOutgoingWarningOpen, setIsOutgoingWarningOpen] = useState(false)
  const [quantityEdit, setQuantityEdit] = useState<StockMovement | null>(null)
  const [quantityEditValue, setQuantityEditValue] = useState('')
  const [previewDoc, setPreviewDoc] = useState<DocumentMetadata | null>(null)
  const [selectedLot, setSelectedLot] = useState<StockMovement | null>(null)
  const [assigningKey, setAssigningKey] = useState('')
  const [savingAssign, setSavingAssign] = useState(false)
  const [assignPreview, setAssignPreview] = useState<{ row: StockMovement; inboundId: string } | null>(null)

  const { documents, setDocuments, inventory, workLogs, processChecks, processTemplates, loading, refreshing, load } = useShipmentData()

  const movements = useMemo(
    () => collectMovements(documents, inventory),
    [documents, inventory],
  )
  // 반품 처리한 입고: 재고 계산(movements)에서는 빠지고 입고내역에만 보인다.
  const returnedMovements = useMemo(
    () => collectMovements([], inventory, { includeReturned: true }).filter((item) => item.returned),
    [inventory],
  )

  const availableCompanies = useMemo(
    () =>
      uniqueSorted(
        movements
          .filter(
            (item) =>
              (productFilter === 'all' || item.product === productFilter) &&
              (floorFilter === 'all' || item.floor === floorFilter),
          )
          .map((item) => item.company),
      ),
    [floorFilter, movements, productFilter],
  )
  const activeCompany =
    companyFilter === 'all' && availableCompanies.length === 1
      ? availableCompanies[0]
      : companyFilter

  const availableProducts = useMemo(
    () =>
      uniqueSorted(
        movements
          .filter(
            (item) =>
              (activeCompany === 'all' || item.company === activeCompany) &&
              (floorFilter === 'all' || item.floor === floorFilter),
          )
          .map((item) => item.product),
      ),
    [activeCompany, floorFilter, movements],
  )
  const activeProduct =
    productFilter === 'all' && availableProducts.length === 1
      ? availableProducts[0]
      : productFilter

  const availableFloors = useMemo(
    () =>
      uniqueSorted(
        movements
          .filter(
            (item) =>
              (activeCompany === 'all' || item.company === activeCompany) &&
              (productFilter === 'all' || item.product === productFilter),
          )
          .map((item) => item.floor),
        false,
      ),
    [activeCompany, movements, productFilter],
  )
  const activeFloor =
    floorFilter === 'all' && availableFloors.length === 1
      ? availableFloors[0]
      : floorFilter

  const [companyCounts, productCounts] = useMemo(() => {
    const companies = new Map<string, number>()
    const products = new Map<string, number>()
    for (const item of movements) {
      if (activeFloor !== 'all' && item.floor !== activeFloor) continue
      if (activeProduct === 'all' || item.product === activeProduct) companies.set(item.company, (companies.get(item.company) ?? 0) + 1)
      if (activeCompany === 'all' || item.company === activeCompany) products.set(item.product, (products.get(item.product) ?? 0) + 1)
    }
    return [companies, products]
  }, [activeCompany, activeFloor, activeProduct, movements])

  const formCompanies = useMemo(
    () => uniqueSorted(movements.map((item) => item.company)),
    [movements],
  )
  const formProducts = useMemo(() => {
    const all = uniqueSorted(movements.map((item) => item.product))
    if (!form.company) return all
    const mine = uniqueSorted(
      movements.filter((item) => item.company === form.company).map((item) => item.product),
    )
    return mine.length > 0 ? mine : all
  }, [form.company, movements])

  useEffect(() => {
    if (companyFilter !== 'all' && !availableCompanies.includes(companyFilter)) {
      setCompanyFilter('all')
    }
  }, [availableCompanies, companyFilter])
  useEffect(() => {
    if (productFilter !== 'all' && !availableProducts.includes(productFilter)) {
      setProductFilter('all')
    }
  }, [availableProducts, productFilter])
  const matchesScope = useCallback((item: StockMovement) =>
    (activeCompany === 'all' || item.company === activeCompany) &&
    (activeProduct === 'all' || item.product === activeProduct) &&
    (activeFloor === 'all' || item.floor === activeFloor),
  [activeCompany, activeFloor, activeProduct])
  const matchesView = useCallback((item: StockMovement) => {
    if (!matchesScope(item)) return false
    const q = query.trim().toLocaleLowerCase('ko-KR')
    if (!q) return true
    return [item.company, item.product, item.lot, item.floor, item.unit].join(' ').toLocaleLowerCase('ko-KR').includes(q)
  }, [matchesScope, query])
  const filteredMovements = useMemo(() => movements.filter(matchesView), [matchesView, movements])

  const lotFlow = useMemo(
    () => buildLotFlow(movements.filter(matchesScope)),
    [matchesScope, movements],
  )
  const stageCount = (stage: FlowLot['stage']) => lotFlow.lots.filter((lot) => lot.stage === stage).length

  const groups = useMemo(() => {
    const built = buildStockGroups(filteredMovements, startDate, endDate)
    const q = query.trim().toLocaleLowerCase('ko-KR')
    const logs = workLogs.filter((item) => {
      if (activeFloor !== 'all' && String(item.floor ?? 3) !== activeFloor) return false
      if (activeCompany !== 'all' && item.company !== activeCompany) return false
      if (activeProduct !== 'all' && item.product !== activeProduct) return false
      if (!q) return true
      return [item.company, item.product, String(item.floor ?? ''), item.unit]
        .join(' ')
        .toLocaleLowerCase('ko-KR')
        .includes(q)
    })
    return applyFloor3WorkLogs(built, logs, startDate, endDate)
  }, [activeCompany, activeFloor, activeProduct, endDate, filteredMovements, query, startDate, workLogs])

  const inbound = useMemo(
    () =>
      [...filteredMovements, ...returnedMovements.filter(matchesView)]
        .filter((item) => item.kind === '입고')
        .filter((item) => inDateRange(item.issueDate, startDate, endDate))
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
    [endDate, filteredMovements, matchesView, returnedMovements, startDate],
  )

  const workRows = useMemo(() => {
    const start = startDate.replace(/-/g, '')
    const end = endDate.replace(/-/g, '')
    const q = query.trim().toLocaleLowerCase('ko-KR')
    return workLogs.filter((item) => {
      if (activeFloor !== 'all' && String(item.floor ?? 3) !== activeFloor) return false
      if (activeCompany !== 'all' && item.company !== activeCompany) return false
      if (activeProduct !== 'all' && item.product !== activeProduct) return false
      const date = item.workDate.replace(/-/g, '')
      if (start && date < start) return false
      if (end && date > end) return false
      if (!q) return true
      return [item.company, item.product, String(item.floor ?? ''), item.unit].join(' ').toLocaleLowerCase('ko-KR').includes(q)
    })
  }, [activeCompany, activeFloor, activeProduct, endDate, query, startDate, workLogs])
  const workCatalog = useMemo(() => {
    const seen = new Set<string>()
    const catalog: { company: string; product: string }[] = []
    const add = (company: string, product: string) => {
      if (!company || !product) return
      if (activeCompany !== 'all' && company !== activeCompany) return
      if (activeProduct !== 'all' && product !== activeProduct) return
      const key = `${company}\0${product}`
      if (seen.has(key)) return
      seen.add(key)
      catalog.push({ company, product })
    }
    for (const item of movements) {
      if (activeFloor !== 'all' && item.floor !== activeFloor) continue
      add(item.company, item.product)
    }
    for (const item of workLogs) add(item.company, item.product)
    return catalog.sort((a, b) => a.company.localeCompare(b.company, 'ko') || a.product.localeCompare(b.product, 'ko'))
  }, [activeCompany, activeFloor, activeProduct, movements, workLogs])

  const outbound = useMemo(
    () =>
      filteredMovements
        .filter((item) => item.kind === '출고')
        .filter((item) => inDateRange(item.issueDate, startDate, endDate))
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
    [endDate, filteredMovements, startDate],
  )

  // 입/출고 내역: 고른 구분(전체·입고·출고)의 목록. 전체는 날짜 최신순으로 섞는다.
  const movesRows = useMemo(
    () => (moveKind === 'in' ? inbound : moveKind === 'out' ? outbound : [...inbound, ...outbound].sort((a, b) => b.issueDate.localeCompare(a.issueDate))),
    [inbound, moveKind, outbound],
  )

  const units = uniqueUnits(groups)
  const workUnit = units.length === 1 ? units[0] : 'EA'
  const floor3 = activeFloor === '3'
  const unitOrder = [...units].sort((a, b) => unitRank(a) - unitRank(b) || a.localeCompare(b))
  const negativeCount = groups.filter((row) => (floor3 ? row.finalStock : row.stock) < 0).length
  const activeUnit = unitOrder.includes(unitView) ? unitView : (unitOrder[0] || '')

  const selectedMovements = useMemo(() => {
    if (!selectedGroup) return []
    return filteredMovements.filter(
      (item) =>
        item.company === selectedGroup.company &&
        item.product === selectedGroup.product &&
        item.floor === selectedGroup.floor &&
        item.unit === selectedGroup.unit,
    )
  }, [filteredMovements, selectedGroup])
  const inboundChoices = useMemo(
    () => (selectedGroup?.floor === '1' ? floor1InboundChoices(selectedMovements) : []),
    [selectedGroup?.floor, selectedMovements],
  )
  const assignPreviewView = useMemo(() => {
    if (!assignPreview) return null
    const next = selectedMovements.map((item) =>
      item.id === assignPreview.row.id ? { ...item, consumedInboundId: assignPreview.inboundId } : item,
    )
    const afterById = new Map(floor1InboundChoices(next).map((item) => [item.id, item.remaining]))
    const changes = inboundChoices.flatMap((item) => {
      const after = afterById.get(item.id) ?? item.remaining
      if (Math.abs(after - item.remaining) <= 0.0001) return []
      return [{
        id: item.id,
        issueDate: item.issueDate,
        quantity: item.quantity,
        unit: item.unit,
        before: item.remaining,
        after,
        target: item.id === assignPreview.inboundId,
      }]
    })
    return {
      row: assignPreview.row,
      inboundId: assignPreview.inboundId,
      target: inboundChoices.find((item) => item.id === assignPreview.inboundId) ?? null,
      changes,
    }
  }, [assignPreview, inboundChoices, selectedMovements])
  const selectedLedgerView = useMemo(() => {
    if (!selectedGroup) return { rows: [], openLots: [], segments: [] }
    return buildLedger(selectedMovements, startDate, endDate)
  }, [endDate, selectedGroup, selectedMovements, startDate])
  const selectedLedger = selectedLedgerView.rows
  const ledgerRangeLabel = startDate || endDate
    ? `${formatDotDate(startDate, '처음')} ~ ${formatDotDate(endDate, '오늘')}`
    : selectedLedger.length
      ? `${displayDate(selectedLedger[0].issueDate)} ~ ${displayDate(selectedLedger[selectedLedger.length - 1].issueDate)}`
      : '전체 기간'

  const saveInventory = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.company || !form.product || !form.quantity) {
      toast.error('업체명, 품목, 수량은 필수입니다.')
      return
    }
    if (Number(form.returnedQuantity || 0) > Number(form.quantity)) {
      toast.error('반품 수량은 입고 수량보다 많을 수 없습니다.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        id: form.id,
        issueDate: form.issueDate,
        company: form.company,
        product: form.product,
        floor: editFloor ?? Number(form.floor),
        line: Number(form.line),
        quantity: Number(form.quantity),
        quantityUnit: form.quantityUnit,
        lotStart: form.lotStart,
      }
      const response = await fetch('/api/inventory', {
        method: form.id ? 'PATCH' : 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(payload),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '입고 저장에 실패했습니다.')
      // 반품 체크를 바꿨으면 반품 처리·취소도 저장한다 (재고 계산에서 빠지거나 다시 들어간다).
      const returnedQuantity = Number(form.returnedQuantity || 0)
      const returnedWorkLogIds = returnedQuantity > 0 ? form.returnedWorkLogIds ?? [] : []
      const logsChanged = [...returnedWorkLogIds].sort().join() !== [...(form.wasReturnedWorkLogIds ?? [])].sort().join()
      if (form.id && (returnedQuantity !== Number(form.wasReturnedQuantity || 0) || logsChanged)) {
        const returnResponse = await fetch('/api/inventory', {
          method: 'PATCH',
          headers: JSON_HEADERS,
          body: JSON.stringify({ id: form.id, returnedQuantity, returnedWorkLogIds }),
        })
        const returnResult = await returnResponse.json().catch(() => ({}))
        if (!returnResponse.ok) throw new Error(returnResult.error || '반품 처리에 실패했습니다.')
      }
      toast.success(form.id ? (returnedQuantity !== Number(form.wasReturnedQuantity || 0) && returnedQuantity > 0 ? `반품 ${returnedQuantity.toLocaleString('ko-KR')} ${form.quantityUnit}을(를) 재고에서 뺐습니다.` : '입고 내역을 수정했습니다.') : '입고 내역을 등록했습니다.')
      setFormOpen(false)
      setForm(emptyForm())
      await load(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '입고 저장에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const focusMovement = searchParams.get('movement')
  useEffect(() => {
    if (!focusMovement) return
    const row = movements.find((item) => item.id === focusMovement)
    if (row) setSelectedLot(row)
  }, [focusMovement, movements])

  const closeLot = () => {
    setSelectedLot(null)
    if (searchParams.get('movement')) router.replace('/shipment')
  }

  const openEdit = (row: StockMovement) => {
    if (row.source !== 'inventory') {
      setQuantityEdit(row)
      setQuantityEditValue(String(row.quantity))
      return
    }
    const linkedLogIds = workLogs.filter((log) => log.returnedInventoryId === row.id).map((log) => log.id)
    setForm({
      id: row.id,
      issueDate: row.issueDate.length === 8
        ? `${row.issueDate.slice(0, 4)}-${row.issueDate.slice(4, 6)}-${row.issueDate.slice(6, 8)}`
        : localIsoDate(),
      company: row.company,
      product: row.product,
      floor: row.floor || '1',
      line: row.line ? String(row.line) : '',
      quantity: String(row.grossQuantity ?? row.quantity),
      quantityUnit: row.unit || 'EA',
      lotStart: row.lot === '-' ? '' : row.lot,
      defectQuantity: row.defect ? String(row.defect) : '',
      sampleQuantity: row.sample ? String(row.sample) : '',
      returnedQuantity: row.returnedQuantity ? String(row.returnedQuantity) : '',
      wasReturnedQuantity: row.returnedQuantity ? String(row.returnedQuantity) : '',
      returnedWorkLogIds: linkedLogIds,
      wasReturnedWorkLogIds: linkedLogIds,
    })
    setFormOpen(true)
  }

  /** 출고 삭제 = 그 출고를 만든 성적서 문서 삭제. 문서탐색기에서도 사라지므로 한 번 더 묻는다. */
  const deleteOutbound = async (row: StockMovement) => {
    const ok = await confirmModal({
      title: '이 출고를 삭제할까요?',
      description: `${row.company} · ${row.product} · ${formatQuantity(row.quantity, row.unit)}\n\n출고는 성적서로 잡혀 있어서, 삭제하면 연결된 성적서 문서도 함께 삭제됩니다. 문서관리에서도 사라지고 되돌릴 수 없습니다.`,
      confirmLabel: '성적서까지 삭제',
      destructive: true,
    })
    if (!ok) return
    try {
      await apiRequest(`/api/documents/${encodeURIComponent(row.id)}`, { method: 'DELETE', headers: JSON_HEADERS }, '출고 삭제에 실패했습니다.')
      toast.success('출고와 성적서를 삭제했습니다.')
      await load(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '출고 삭제에 실패했습니다.')
    }
  }

  const deleteInventory = async (id: string) => {
    if (!(await confirmModal({ title: '이 입고 내역을 삭제할까요?', confirmLabel: '삭제', destructive: true }))) return
    try {
      await apiRequest('/api/inventory', {
        method: 'DELETE',
        headers: JSON_HEADERS,
        body: JSON.stringify({ id }),
      }, '입고 삭제에 실패했습니다.')
      toast.success('입고 내역을 삭제했습니다.')
      await load(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '입고 삭제에 실패했습니다.')
    }
  }


  const patchMovementQuantity = async (row: StockMovement, quantity: number) => {
    if (!Number.isFinite(quantity) || quantity < 0) {
      throw new Error('수량은 0 이상이어야 합니다.')
    }
    const response = row.source === 'inventory'
      ? await fetch('/api/inventory', {
          method: 'PATCH',
          headers: JSON_HEADERS,
          body: JSON.stringify({ id: row.id, quantity, quantityUnit: row.unit || 'EA' }),
        })
      : await fetch('/api/documents', {
          method: 'PATCH',
          headers: JSON_HEADERS,
          body: JSON.stringify({ id: row.id, quantity }),
        })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) {
      throw new Error(result.error || (row.kind === '출고' ? '출고 수량 수정에 실패했습니다.' : '입고 수량 수정에 실패했습니다.'))
    }
  }

  const assignOutbound = async (row: StockMovement, inboundId: string) => {
    if (row.source !== 'document') return
    setSavingAssign(true)
    try {
      await apiRequest('/api/documents', {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: row.id, consumedInboundId: inboundId }),
      }, '차감 입고를 바꾸지 못했습니다.')
      setDocuments((current) => current.map((doc) => (
        doc.id === row.id ? { ...doc, consumedInboundId: inboundId || undefined } : doc
      )))
      setAssignPreview(null)
      setAssigningKey('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '차감 입고를 바꾸지 못했습니다.')
    } finally {
      setSavingAssign(false)
    }
  }

  const changedLedgerRows = () =>
    selectedLedger.filter((row) => {
      const next = editedQuantities[ledgerKey(row)]
      return next != null && next !== row.quantity
    })

  const saveEditedRows = async (confirmed = false) => {
    const changed = changedLedgerRows()
    if (!changed.length) {
      toast.success('변경된 내용이 없습니다.')
      setIsEditMode(false)
      return
    }
    const outgoingChanged = changed.some((row) => row.kind === '출고')
    if (outgoingChanged && !confirmed) {
      setIsOutgoingWarningOpen(true)
      return
    }
    setIsSavingEdits(true)
    try {
      for (const row of changed) {
        await patchMovementQuantity(row, editedQuantities[ledgerKey(row)])
      }
      toast.success('수정사항을 저장했습니다.')
      setIsEditMode(false)
      setEditedQuantities({})
      setIsOutgoingWarningOpen(false)
      await load(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '수정사항 저장에 실패했습니다.')
    } finally {
      setIsSavingEdits(false)
    }
  }

  const saveQuantityEdit = async (confirmed = false) => {
    if (!quantityEdit) return
    const quantity = Number(quantityEditValue)
    if (!Number.isFinite(quantity) || quantity < 0) {
      toast.error('수량은 0 이상이어야 합니다.')
      return
    }
    if (quantityEdit.kind === '출고' && !confirmed) {
      setIsOutgoingWarningOpen(true)
      return
    }
    setIsSavingEdits(true)
    try {
      await patchMovementQuantity(quantityEdit, quantity)
      toast.success('수량을 수정했습니다.')
      setQuantityEdit(null)
      setIsOutgoingWarningOpen(false)
      await load(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '수량 수정에 실패했습니다.')
    } finally {
      setIsSavingEdits(false)
    }
  }

  const downloadExcel = async () => {
    setDownloading(true)
    try {
      await downloadShipmentExcel({ floor3, startDate, groups, lots: lotFlow.lots, inbound, outbound, workRows })
      toast.success('엑셀 파일을 다운로드했습니다.')
    } catch {
      toast.error('엑셀 파일 생성에 실패했습니다.')
    } finally {
      setDownloading(false)
    }
  }

  const inProgressLots = lotFlow.lots.length - stageCount('done')

  return (
    <main className={PAGE_SHELL}>
      <PageHeader
        tone="teal"
        icon={Package}
        eyebrow="STOCK · 재고 관리"
        title="재고 관리"
        description="고객 소재의 입고 → 작업 → 출고 흐름을 입고 건별로 추적합니다. 출고는 성적서 등록 시 자동 반영됩니다."
        stat={{
          label: '진행 중',
          value: String(inProgressLots),
          unit: '건',
          sub: `재고 ${groups.length.toLocaleString('ko-KR')}종 · 마이너스 ${negativeCount.toLocaleString('ko-KR')}종`,
        }}
      />

      <section className="rounded-2xl border bg-card p-3 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-xl bg-muted/40 p-1" aria-label="재고 관리 메뉴">
            {(
              [
                ['flow', '진행현황', inProgressLots],
                ['stock', '재고현황', groups.length],
                ['moves', '입/출고 내역', inbound.length + outbound.length],
                ['work', '작업일보', workRows.length],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'shrink-0 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
                  tab === key ? STOCK_TAB_ACCENT : 'text-muted-foreground hover:bg-card hover:text-foreground',
                )}
              >
                {label}
                <span className={cn('ml-1.5 tabular-nums text-xs', tab === key ? 'opacity-80' : 'text-muted-foreground')}>{count}</span>
              </button>
            ))}
          </nav>
          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
            <Button variant="outline" className="h-10 bg-background" onClick={() => void load(true)} disabled={refreshing}>
              <RefreshCw className={cn('mr-2 h-4 w-4', refreshing && 'animate-spin')} />
              새로고침
            </Button>
            <Button
              variant="outline"
              className="h-10 bg-background"
              onClick={() => void downloadExcel()}
              disabled={loading || downloading || groups.length === 0}
            >
              <Download className="mr-2 h-4 w-4" />
              <span className="sm:hidden">엑셀</span>
              <span className="hidden sm:inline">엑셀 다운로드</span>
            </Button>
            {editable && (
              <Button
                className={cn('h-10', STOCK_TAB_ACCENT)}
                onClick={() => {
                  // 입고 등록은 진행현황의 등록 창 하나로 한다. 그래야 바코드가 바로 뜨고 진행현황 목록에 올라간다.
                  setInboundFormSignal((value) => value + 1)
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                입고 등록
              </Button>
            )}
          </div>
        </div>
      </section>

      {(user?.role === 'viewer' || editFloor != null) && (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-100">
          {user?.role === 'viewer' && <p>일반 계정은 입출고를 조회만 할 수 있습니다.</p>}
          {editFloor != null && user?.role !== 'viewer' && (
            <p>등록·수정은 {editFloor}층만 가능합니다. 다른 층 데이터는 조회만 됩니다.</p>
          )}
          <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-200/80">
            입고 등록이 아직 전면 도입되지 않아 재고·진행 수치는 참고용입니다.
          </p>
        </div>
      )}

      {tab !== 'flow' && (
        <ShipmentFilterBar
          tab={tab}
          groupCount={groups.length}
          moveCount={movesRows.length}
          floorFilter={floorFilter}
          setFloorFilter={setFloorFilter}
          query={query}
          setQuery={setQuery}
          unitOrder={unitOrder}
          activeUnit={activeUnit}
          setUnitView={setUnitView}
          filtersOpen={filtersOpen}
          setFiltersOpen={setFiltersOpen}
          activeFilterCount={activeFilterCount}
          activeCompany={activeCompany}
          activeProduct={activeProduct}
          companyFilter={companyFilter}
          productFilter={productFilter}
          setCompanyFilter={setCompanyFilter}
          setProductFilter={setProductFilter}
          availableCompanies={availableCompanies}
          availableProducts={availableProducts}
          companyCounts={companyCounts}
          productCounts={productCounts}
          startDate={startDate}
          endDate={endDate}
          setStartDate={setStartDate}
          setEndDate={setEndDate}
        />
      )}

      {/* 입고 등록 창이 어느 탭에서든 열리도록 진행현황은 늘 띄워 두고, 다른 탭에서는 숨긴다. */}
      <div hidden={tab !== 'flow'}>
        <InboundRegisterView embedded openFormSignal={inboundFormSignal} onChanged={() => void load(true)} />
      </div>
      {tab === 'stock' && (
        <StockTable
          loading={loading}
          floor3={floor3}
          showOpening={Boolean(startDate)}
          rows={groups}
          onOpen={(row) => {
            setSelectedGroup(row)
            setIsEditMode(false)
            setEditedQuantities({})
          }}
        />
      )}
      {tab === 'moves' && (
        <div className="space-y-3">
          {/* 전체 · 입고 · 출고 나눠 보기: 입고는 하늘색, 출고는 주황색 (구분 뱃지와 같은 색) */}
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="입/출고 구분">
            {([
              ['all', '전체', inbound.length + outbound.length, ArrowDownUp, 'border-slate-800 bg-slate-800 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900', 'text-slate-500'],
              ['in', '입고', inbound.length, ArrowDown, 'border-sky-600 bg-sky-600 text-white', 'text-sky-600 dark:text-sky-300'],
              ['out', '출고', outbound.length, ArrowUp, 'border-orange-500 bg-orange-500 text-white', 'text-orange-600 dark:text-orange-300'],
            ] as const).map(([key, label, count, Icon, active, tone]) => {
              const selected = moveKind === key
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setMoveKind(key)}
                  className={cn(
                    'inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold shadow-sm transition-colors',
                    selected ? active : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-card dark:text-slate-200 dark:hover:bg-white/5',
                  )}
                >
                  <Icon className={cn('h-4 w-4', !selected && tone)} />
                  {label}
                  <span className={cn('rounded-full px-2 py-0.5 text-xs tabular-nums', selected ? 'bg-white/20' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300')}>
                    {count.toLocaleString('ko-KR')}
                  </span>
                </button>
              )
            })}
          </div>
          <MovementTable
            loading={loading}
            rows={movesRows}
            empty={moveKind === 'out' ? '출고로 잡힌 성적서가 없습니다.' : moveKind === 'in' ? '등록된 입고 내역이 없습니다.' : '입/출고 내역이 없습니다.'}
            note={moveKind === 'in' ? undefined : '출고 수량을 수정하면 연결된 성적서 수량도 함께 바뀝니다.'}
            canManage={editable && user?.duty !== 'worker'}
            editFloor={editFloor}
            onEdit={openEdit}
            onDelete={deleteInventory}
            onDeleteOutbound={deleteOutbound}
            onOpenLot={setSelectedLot}
          />
        </div>
      )}
      {tab === 'work' && (
        <Floor3WorkLogPanel
          logs={workRows}
          checks={processChecks}
          templates={processTemplates}
          catalog={workCatalog}
          editable={activeFloor === 'all' ? editable : canEditMovement(activeFloor)}
          company={activeCompany === 'all' ? '' : activeCompany}
          product={activeProduct === 'all' ? '' : activeProduct}
          unit={workUnit}
          floor={activeFloor === '1' || activeFloor === '2' || activeFloor === '3' ? activeFloor : 'all'}
          lockedFloor={editFloor}
          onSaved={() => load(true)}
          onReport={() => setReportOpen(true)}
        />
      )}
      {reportOpen && (
        <WorkReport
          workLogs={workLogs}
          initial={{
            company: activeCompany === 'all' ? '' : activeCompany,
            product: activeProduct === 'all' ? '' : activeProduct,
            floor: activeFloor === 'all' ? '' : activeFloor,
            start: startDate,
            end: endDate,
          }}
          onClose={closeReport}
        />
      )}

      <InventoryFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        form={form}
        setForm={setForm}
        onSubmit={saveInventory}
        saving={saving}
        editFloor={editFloor}
        companies={formCompanies}
        products={formProducts}
        workLogs={workLogs}
      />

      <StockDetailDialog
        group={selectedGroup}
        onClose={() => {
          setSelectedGroup(null)
          setIsEditMode(false)
          setEditedQuantities({})
          setIsOutgoingWarningOpen(false)
        }}
        ledger={selectedLedgerView}
        rangeLabel={ledgerRangeLabel}
        canEdit={canEditMovement}
        isEditMode={isEditMode}
        setIsEditMode={setIsEditMode}
        editedQuantities={editedQuantities}
        setEditedQuantities={setEditedQuantities}
        saving={isSavingEdits}
        onSave={() => void saveEditedRows()}
        inboundChoices={inboundChoices}
        savingAssign={savingAssign}
        assigningKey={assigningKey}
        setAssigningKey={setAssigningKey}
        onAssign={setAssignPreview}
        onSelectLot={setSelectedLot}
      />

      <AssignPreviewDialog
        preview={assignPreviewView}
        saving={savingAssign}
        onCancel={() => setAssignPreview(null)}
        onConfirm={(row, inboundId) => void assignOutbound(row, inboundId)}
      />

      <QuantityEditDialog
        edit={quantityEdit}
        value={quantityEditValue}
        onValueChange={setQuantityEditValue}
        saving={isSavingEdits}
        onClose={() => setQuantityEdit(null)}
        onSave={() => void saveQuantityEdit()}
      />

      <OutgoingWarningDialog
        open={isOutgoingWarningOpen}
        onOpenChange={setIsOutgoingWarningOpen}
        saving={isSavingEdits}
        onConfirm={() => {
          if (quantityEdit) void saveQuantityEdit(true)
          else void saveEditedRows(true)
        }}
      />

      {selectedLot ? (
        <LotDetailPanel
          anchor={selectedLot}
          movements={movements}
          documents={documents}
          checks={processChecks}
          templates={processTemplates}
          workLogs={workLogs}
          onClose={closeLot}
          onPreview={setPreviewDoc}
        />
      ) : null}

      {previewDoc ? (
        <PdfViewerModal
          open
          onClose={() => setPreviewDoc(null)}
          fileUrl={`/api/file?path=${encodeURIComponent(previewDoc.storagePath)}`}
          filename={previewDoc.originalName || previewDoc.filename || '성적서'}
          downloadName={previewDoc.originalName || previewDoc.filename}
          subtitle={`${previewDoc.company} · ${previewDoc.product || ''}`}
        />
      ) : null}
    </main>
  )
}
