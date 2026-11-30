'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  Download,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  X,
  ArrowDownUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { canOperateFloor, homeFloor } from '@/lib/access'
import { buildShipmentWorkbook } from '@/lib/shipment-excel'
import { Floor3WorkLogPanel } from '@/components/shipment/floor3-work-log-panel'
import { LotDetailPanel } from '@/components/shipment/lot-detail-panel'
import { StockDashboard } from '@/components/shipment/stock-status-board'
import { ProcessCheckRecord, ProcessTemplate } from '@/lib/process-checklist'
import { Button } from '@/components/ui/button'
import { PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { InboundRegisterView } from '@/components/shipment/inbound-register-view'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { lineName, linesOf } from '@/lib/production-lines'
import { FilterChip, FilterSelect } from '@/components/shared/list-filters'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/components/auth/auth-context'
import { getAuthHeaders, getJsonAuthHeaders } from '@/lib/auth-client'
import { formatDotDate } from '@/lib/date-utils'
import { formatDefectRate } from '@/lib/format'
import { useDataChanged } from '@/lib/data-events'
import { PdfViewerModal } from '@/components/explorer/pdf-viewer-modal'
import { Floor3WorkLog } from '@/lib/floor3-work-log'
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
  compactDate,
  displayDate,
  formatQuantity,
  uniqueUnits,
  type FlowLot,
} from '@/lib/stock'
import { cn } from '@/lib/utils'
import { confirmModal } from '@/components/shared/confirm-modal'

type TabKey = 'flow' | 'stock' | 'moves' | 'work'
/** 입/출고 내역 탭 안의 구분 */
type MoveKind = 'all' | 'in' | 'out'

/** 진행현황 단계 이름 (엑셀) */
const FLOW_STAGE_LABEL: Record<FlowLot['stage'], string> = { waiting: '입고 대기', working: '작업 중', ready: '출고 대기', done: '출고 완료' }

const STOCK_TAB_ACCENT =
  'bg-slate-800 text-white shadow-sm hover:bg-slate-700 hover:text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white dark:hover:text-slate-900'
const isTabKey = (v: string | null): v is TabKey => v === 'flow' || v === 'stock' || v === 'moves' || v === 'work'
/** 주소의 tab 값 읽기. 예전 주소 ?tab=in / ?tab=out 은 입/출고 내역의 입고·출고 보기로 연다. */
const tabFromParam = (v: string | null): { tab: TabKey; kind?: MoveKind } | null =>
  v === 'in' || v === 'out' ? { tab: 'moves', kind: v } : isTabKey(v) ? { tab: v } : null
const UNITS = ['EA', 'Kg', 'R']

type InventoryForm = {
  id?: string
  issueDate: string
  company: string
  product: string
  floor: string
  line: string
  quantity: string
  quantityUnit: string
  lotStart: string
  defectQuantity: string
  sampleQuantity: string
  /** 반품 수량 (수정 창에서만). 저장할 때 바뀌었으면 반품 수량도 함께 보낸다. 빈칸·0 = 반품 없음 */
  returnedQuantity?: string
  wasReturnedQuantity?: string
  /** 이 자재로 작업해서 같이 반품한 작업일보 id */
  returnedWorkLogIds?: string[]
  wasReturnedWorkLogIds?: string[]
}

const emptyForm = (): InventoryForm => ({
  issueDate: new Date().toISOString().slice(0, 10),
  company: '',
  product: '',
  floor: '1',
  line: '',
  quantity: '',
  quantityUnit: 'EA',
  lotStart: '',
  defectQuantity: '',
  sampleQuantity: '',
})

function uniqueSorted(values: string[], locale = true) {
  const items = [...new Set(values.filter((item) => item && item !== '-'))]
  return locale ? items.sort((a, b) => a.localeCompare(b, 'ko')) : items.sort()
}

export function ShipmentView() {
  const { user } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const editable = Boolean(user && user.role !== 'viewer')
  const editFloor = homeFloor(user)
  const canEditMovement = (floor: string) => canOperateFloor(user, floor)
  const [documents, setDocuments] = useState<DocumentMetadata[]>([])
  const [inventory, setInventory] = useState<DocumentMetadata[]>([])
  const [workLogs, setWorkLogs] = useState<Floor3WorkLog[]>([])
  const [processChecks, setProcessChecks] = useState<ProcessCheckRecord[]>([])
  const [processTemplates, setProcessTemplates] = useState<ProcessTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [downloading, setDownloading] = useState(false)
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
  const ledgerScrollRef = useRef<HTMLDivElement>(null)
  const [markedLedgerKey, setMarkedLedgerKey] = useState('')
  const [previewDoc, setPreviewDoc] = useState<DocumentMetadata | null>(null)
  const [selectedLot, setSelectedLot] = useState<StockMovement | null>(null)
  const [assigningKey, setAssigningKey] = useState('')
  const [savingAssign, setSavingAssign] = useState(false)
  const [assignPreview, setAssignPreview] = useState<{ row: StockMovement; inboundId: string } | null>(null)

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)
    else setLoading(true)
    try {
      const headers = getAuthHeaders()
      const [docRes, invRes, checkRes, templateRes, workRes] = await Promise.all([
        fetch('/api/documents', { cache: 'no-store', headers }),
        fetch('/api/inventory', { cache: 'no-store', headers }),
        fetch('/api/process-checks', { cache: 'no-store', headers }),
        fetch('/api/process-templates', { cache: 'no-store', headers }),
        fetch('/api/floor3-work-logs', { cache: 'no-store', headers }),
      ])
      if (!docRes.ok) throw new Error('문서 목록을 불러오지 못했습니다.')
      if (!invRes.ok) throw new Error('입고 목록을 불러오지 못했습니다.')
      const docResult = await docRes.json()
      const invResult = await invRes.json()
      const checkResult = checkRes.ok ? await checkRes.json() : { data: [] }
      const templateResult = templateRes.ok ? await templateRes.json() : { data: [] }
      const workResult = workRes.ok ? await workRes.json() : { data: [] }
      setDocuments(docResult.data || [])
      setInventory(invResult.data || [])
      setWorkLogs(workResult.data || [])
      setProcessChecks(checkResult.data || [])
      setProcessTemplates(templateResult.data || [])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])
  useDataChanged(() => void load(true), [load])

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
  const matchesView = useCallback((item: StockMovement) => {
    const q = query.trim().toLocaleLowerCase('ko-KR')
    const matchesFilter =
      (activeCompany === 'all' || item.company === activeCompany) &&
      (activeProduct === 'all' || item.product === activeProduct) &&
      (activeFloor === 'all' || item.floor === activeFloor)
    if (!matchesFilter) return false
    if (!q) return true
    return [item.company, item.product, item.lot, item.floor, item.unit].join(' ').toLocaleLowerCase('ko-KR').includes(q)
  }, [activeCompany, activeFloor, activeProduct, query])
  const filteredMovements = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ko-KR')
    return movements.filter((item) => {
      const matchesFilter =
        (activeCompany === 'all' || item.company === activeCompany) &&
        (activeProduct === 'all' || item.product === activeProduct) &&
        (activeFloor === 'all' || item.floor === activeFloor)
      if (!matchesFilter) return false
      if (!q) return true
      return [item.company, item.product, item.lot, item.floor, item.unit]
        .join(' ')
        .toLocaleLowerCase('ko-KR')
        .includes(q)
    })
  }, [activeCompany, activeFloor, activeProduct, movements, query])

  const lotFlow = useMemo(
    () =>
      buildLotFlow(
        movements.filter(
          (item) =>
            (activeCompany === 'all' || item.company === activeCompany) &&
            (activeProduct === 'all' || item.product === activeProduct) &&
            (activeFloor === 'all' || item.floor === activeFloor),
        ),
      ),
    [activeCompany, activeFloor, activeProduct, movements],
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
        headers: getJsonAuthHeaders(),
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
          headers: getJsonAuthHeaders(),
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
        : new Date().toISOString().slice(0, 10),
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
      description: `${row.company} · ${row.product} · ${formatQuantity(row.quantity, row.unit)}\n\n출고는 성적서로 잡혀 있어서, 삭제하면 연결된 성적서 문서도 함께 삭제됩니다. 문서탐색기에서도 사라지고 되돌릴 수 없습니다.`,
      confirmLabel: '성적서까지 삭제',
      destructive: true,
    })
    if (!ok) return
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(row.id)}`, { method: 'DELETE', headers: getJsonAuthHeaders() })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '출고 삭제에 실패했습니다.')
      toast.success('출고와 성적서를 삭제했습니다.')
      await load(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '출고 삭제에 실패했습니다.')
    }
  }

  const deleteInventory = async (id: string) => {
    if (!(await confirmModal({ title: '이 입고 내역을 삭제할까요?', confirmLabel: '삭제', destructive: true }))) return
    try {
      const response = await fetch('/api/inventory', {
        method: 'DELETE',
        headers: getJsonAuthHeaders(),
        body: JSON.stringify({ id }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '입고 삭제에 실패했습니다.')
      toast.success('입고 내역을 삭제했습니다.')
      await load(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '입고 삭제에 실패했습니다.')
    }
  }

  const ledgerKey = (row: Pick<StockMovement, 'source' | 'id'>) => `${row.source}-${row.id}`

  const patchMovementQuantity = async (row: StockMovement, quantity: number) => {
    if (!Number.isFinite(quantity) || quantity < 0) {
      throw new Error('수량은 0 이상이어야 합니다.')
    }
    const response = row.source === 'inventory'
      ? await fetch('/api/inventory', {
          method: 'PATCH',
          headers: getJsonAuthHeaders(),
          body: JSON.stringify({ id: row.id, quantity, quantityUnit: row.unit || 'EA' }),
        })
      : await fetch('/api/documents', {
          method: 'PATCH',
          headers: getJsonAuthHeaders(),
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
      const response = await fetch('/api/documents', {
        method: 'PATCH',
        headers: getJsonAuthHeaders(),
        body: JSON.stringify({ id: row.id, consumedInboundId: inboundId }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '차감 입고를 바꾸지 못했습니다.')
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

  const ledgerRow = (row: StockMovement) => ({
    issueDate: displayDate(row.issueDate),
    kind: row.returned ? '입고(반품)' : row.returnedQuantity ? `입고(반품 ${row.returnedQuantity})` : row.kind,
    company: row.company,
    product: row.product,
    floor: row.floor ? `${row.floor}층` : '-',
    lot: row.lot || '-',
    quantity: row.quantity,
    unit: row.unit,
  })

  const downloadExcel = async () => {
    setDownloading(true)
    try {
      const buffer = await buildShipmentWorkbook({
        floor3,
        includeOpening: Boolean(startDate),
        stock: groups.map((row) => ({
          company: row.company,
          product: row.product,
          floor: row.floor ? `${row.floor}층` : '-',
          unit: row.unit,
          opening: row.opening,
          incoming: row.incoming,
          outgoing: row.outgoing,
          stock: row.stock,
          defect: row.defect,
          sample: row.sample,
          workQuantity: row.workQuantity,
          finalStock: row.finalStock,
          defectRate: formatDefectRate(row.defect, row.incoming) || '-',
          lastDate: displayDate(row.lastDate),
        })),
        // 화면의 각 탭과 같은 목록 (지금 걸어 둔 업체·품목·층·기간 필터가 그대로 적용된다)
        flow: lotFlow.lots
          .filter((lot) => lot.stage !== 'done')
          .map((lot) => ({
            issueDate: displayDate(lot.inbound.issueDate),
            company: lot.inbound.company,
            product: lot.inbound.product,
            floor: lot.inbound.floor ? `${lot.inbound.floor}층` : '-',
            lot: lot.inbound.lot || '-',
            quantity: lot.inbound.quantity,
            shipped: lot.shipped,
            remaining: lot.remaining,
            unit: lot.inbound.unit,
            stage: FLOW_STAGE_LABEL[lot.stage],
            lastShipDate: lot.lastShipDate ? displayDate(lot.lastShipDate) : '-',
          })),
        inbound: inbound.map(ledgerRow),
        outbound: outbound.map(ledgerRow),
        work: workRows.map((log) => ({
          workDate: displayDate(log.workDate),
          company: log.company,
          product: log.product,
          floor: `${log.floor ?? 3}층`,
          workQuantity: log.workQuantity,
          defectQuantity: log.defectQuantity,
          sampleQuantity: log.sampleQuantity,
          totalQuantity: log.totalQuantity,
          unit: log.unit,
          createdBy: log.createdBy ?? '',
        })),
        ledger: [...inbound, ...outbound]
          .sort((a, b) => a.issueDate.localeCompare(b.issueDate))
          .map(ledgerRow),
      })
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `입출고관리_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`
      link.click()
      URL.revokeObjectURL(url)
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
          {user?.role === 'viewer' && <p>뷰어 계정은 입출고를 조회만 할 수 있습니다.</p>}
          {editFloor != null && user?.role !== 'viewer' && (
            <p>등록·수정은 {editFloor}층만 가능합니다. 다른 층 데이터는 조회만 됩니다.</p>
          )}
          <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-200/80">
            입고 등록이 아직 전면 도입되지 않아 재고·진행 수치는 참고용입니다.
          </p>
        </div>
      )}

      {tab !== 'flow' && (
      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-10 items-center gap-0.5 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="층 선택">
            {(['all', '1', '2', '3'] as const).map((floor) => (
              <button
                key={floor}
                type="button"
                role="tab"
                aria-selected={floorFilter === floor}
                onClick={() => setFloorFilter(floor)}
                className={cn(
                  'h-full rounded-md px-3.5 text-sm font-semibold transition-colors',
                  floorFilter === floor ? STOCK_TAB_ACCENT : 'text-muted-foreground hover:bg-card hover:text-foreground',
                )}
              >
                {floor === 'all' ? '전체' : `${floor}층`}
              </button>
            ))}
          </div>
          <label className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="업체명, 품목, 로트번호 검색..."
              className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"
                aria-label="검색어 지우기"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          {unitOrder.length > 1 && (
            <div className="flex h-10 items-center gap-1 rounded-lg border bg-muted/30 p-1">
              {unitOrder.map((unit) => (
                <button
                  key={unit}
                  type="button"
                  aria-pressed={activeUnit === unit}
                  onClick={() => setUnitView(unit)}
                  className={cn(
                    'h-8 rounded-md px-2.5 text-xs font-semibold transition-colors',
                    activeUnit === unit ? STOCK_TAB_ACCENT : 'text-muted-foreground hover:bg-card hover:text-foreground',
                  )}
                >
                  {unit}
                </button>
              ))}
            </div>
          )}
          <Button
            variant="outline"
            className={cn('h-10', filtersOpen || activeFilterCount ? 'border-foreground/30 bg-muted' : 'bg-background')}
            onClick={() => setFiltersOpen((value) => !value)}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="mr-2 h-4 w-4" />
            필터
            {activeFilterCount > 0 && (
              <span className="ml-1.5 rounded-full bg-foreground px-1.5 text-[11px] font-bold text-background tabular-nums">{activeFilterCount}</span>
            )}
            <ChevronDown className={cn('ml-1.5 h-4 w-4 transition-transform', filtersOpen && 'rotate-180')} />
          </Button>
          {tab === 'stock' && (
            <span className="hidden text-sm text-muted-foreground tabular-nums lg:inline">
              {groups.length.toLocaleString('ko-KR')}종
            </span>
          )}
          {tab === 'moves' && (
            <span className="hidden text-sm text-muted-foreground tabular-nums lg:inline">{movesRows.length.toLocaleString('ko-KR')}건</span>
          )}
        </div>

        {filtersOpen && (
          <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <FilterSelect label="업체명" value={activeCompany} onChange={setCompanyFilter} allLabel="전체 업체" options={availableCompanies} counts={companyCounts} />
            <FilterSelect label="품목" value={activeProduct} onChange={setProductFilter} allLabel="전체 품목" options={availableProducts} counts={productCounts} />
            <label className="space-y-1.5 text-sm font-medium lg:col-span-2">
              <span>날짜 범위</span>
              <div className="flex items-center gap-2">
                <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm" />
                <span className="text-muted-foreground">~</span>
                <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm" />
              </div>
            </label>
          </div>
        )}

        {activeFilterCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
            {companyFilter !== 'all' && <FilterChip label={companyFilter} onClear={() => setCompanyFilter('all')} />}
            {productFilter !== 'all' && <FilterChip label={productFilter} onClear={() => setProductFilter('all')} />}
            {(startDate || endDate) && (
              <FilterChip
                label={`${formatDotDate(startDate, '처음')} ~ ${formatDotDate(endDate, '오늘')}`}
                onClear={() => {
                  setStartDate('')
                  setEndDate('')
                }}
              />
            )}
            <button
              type="button"
              onClick={() => {
                setCompanyFilter('all')
                setProductFilter('all')
                setStartDate('')
                setEndDate('')
              }}
              className="px-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              모두 지우기
            </button>
          </div>
        )}
      </section>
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
        />
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>{form.id ? '입고 수정' : '입고 등록'}</DialogTitle>
            <DialogDescription>{form.id ? '입고 내용을 고칩니다. 바코드는 바뀌지 않습니다.' : '거래명세표 기준으로 입고 한 건을 저장합니다.'}</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveInventory} className="space-y-3 py-2">
            <Field label="입고일자">
              <Input type="date" value={form.issueDate} onChange={(event) => setForm({ ...form, issueDate: event.target.value })} required />
            </Field>
            <Field label="업체명" required>
              <SearchableCombobox
                configName="companies"
                options={formCompanies}
                recentOptions={formCompanies.slice(0, 8)}
                value={form.company}
                onChange={(value) => setForm({ ...form, company: value })}
                placeholder="업체 검색 또는 입력..."
                className="h-10"
              />
            </Field>
            <Field label="품명 (규격)" required>
              <SearchableCombobox
                configName="products"
                options={formProducts}
                recentOptions={formProducts.slice(0, 8)}
                value={form.product}
                onChange={(value) => setForm({ ...form, product: value })}
                placeholder="품명 검색 또는 입력..."
                className="h-10"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="층">
                <Select
                  value={form.floor}
                  onValueChange={(value) => setForm({ ...form, floor: String(value ?? form.floor), line: value === form.floor ? form.line : '' })}
                  disabled={editFloor != null}
                >
                  <SelectTrigger aria-label="층" className="h-10 w-full bg-background px-3 disabled:opacity-70">
                    <span>{form.floor}층</span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {['1', '2', '3'].map((item) => (
                        <SelectItem key={item} value={item} className="py-2">
                          <span className="font-medium">{item}층</span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="라인 (선택)">
                <Select value={form.line || 'none'} onValueChange={(value) => setForm({ ...form, line: !value || value === 'none' ? '' : String(value) })}>
                  <SelectTrigger aria-label="라인" className="h-10 w-full bg-background px-3">
                    <span className={cn(!form.line && 'text-muted-foreground')}>
                      {form.line ? lineName(Number(form.floor), Number(form.line)) : '라인 선택'}
                    </span>
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectGroup>
                      <SelectItem value="none" className="py-2 text-muted-foreground">선택 안 함</SelectItem>
                      {linesOf(Number(form.floor)).map((item) => (
                        <SelectItem key={item.no} value={String(item.no)} className="py-2">
                          <span className="font-medium">{lineName(Number(form.floor), item.no)}</span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field label="로트번호 (선택)">
              <Input value={form.lotStart} onChange={(event) => setForm({ ...form, lotStart: event.target.value })} placeholder="(선택)" className="h-10 px-3 text-sm" />
            </Field>
            <Field label="수량" required>
              <div className="flex gap-2">
                <Input type="number" min="0" step="any" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} required />
                <Select value={form.quantityUnit} onValueChange={(value) => setForm({ ...form, quantityUnit: String(value ?? form.quantityUnit) })}>
                  <SelectTrigger aria-label="단위" className="h-10 w-24 shrink-0 bg-background px-3">
                    <span>{form.quantityUnit}</span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {UNITS.map((unit) => (
                        <SelectItem key={unit} value={unit} className="py-2">
                          <span className="font-medium">{unit}</span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </Field>
            {form.id && (() => {
              const returnedQty = Number(form.returnedQuantity || 0)
              const total = Number(form.quantity || 0)
              const over = returnedQty > total
              return (
                <div className={cn('space-y-2 rounded-lg border px-3 py-2.5', returnedQty > 0 ? 'border-rose-300 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-950/30' : '')}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('text-sm font-semibold', returnedQty > 0 && 'text-rose-700 dark:text-rose-300')}>반품 수량</span>
                    <div className="flex gap-1">
                      <Button type="button" size="sm" className="h-7 rounded-full border-0 bg-rose-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-600" onClick={() => setForm({ ...form, returnedQuantity: form.quantity })}>전량 반품</Button>
                      {returnedQty > 0 && <Button type="button" size="sm" variant="outline" className="h-7 rounded-full border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:border-rose-500/40 dark:bg-transparent dark:text-rose-300 dark:hover:bg-rose-500/10" onClick={() => setForm({ ...form, returnedQuantity: '' })}>반품 취소</Button>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input type="number" min="0" step="any" value={form.returnedQuantity ?? ''} onChange={(event) => setForm({ ...form, returnedQuantity: event.target.value })} placeholder="0" className="h-10" />
                    <span className="shrink-0 text-sm font-medium text-muted-foreground">{form.quantityUnit}</span>
                  </div>
                  <p className={cn('text-xs', over ? 'font-semibold text-rose-600' : 'text-muted-foreground')}>
                    {over
                      ? '반품 수량이 입고 수량보다 많습니다.'
                      : returnedQty > 0
                        ? `입고 ${total.toLocaleString('ko-KR')} 중 ${returnedQty.toLocaleString('ko-KR')} 반품 → 재고에는 ${(total - returnedQty).toLocaleString('ko-KR')} ${form.quantityUnit}만 잡힙니다.`
                        : '반품한 수량을 적으면 그만큼 재고에서 빠집니다. 입고내역에는 남습니다.'}
                  </p>
                  {returnedQty > 0 && <ReturnedWorkLogPicker form={form} workLogs={workLogs} onChange={(ids) => setForm({ ...form, returnedWorkLogIds: ids })} />}
                </div>
              )
            })()}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>취소</Button>
              <Button type="submit" disabled={saving}>{saving ? '저장 중…' : '저장'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(selectedGroup)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedGroup(null)
            setIsEditMode(false)
            setEditedQuantities({})
            setIsOutgoingWarningOpen(false)
            setMarkedLedgerKey('')
          }
        }}
      >
        <DialogContent overlayClassName="!z-[70]" className="stock-status-shell !z-[80] !flex !h-[92vh] !max-h-[92vh] !min-h-0 !w-[min(98vw,1480px)] !max-w-[1480px] !flex-col !gap-4 !overflow-hidden !rounded-2xl !p-5 !ring-0 shadow-[0_8px_40px_oklch(0_0_0/0.18)]">
          <DialogHeader className="shrink-0 gap-3 pr-8 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
            <div className="min-w-0">
              <DialogTitle className="text-xl font-bold tracking-tight">재고 현황</DialogTitle>
              <p className="mt-1 text-sm font-semibold">
                {selectedGroup?.company} · {selectedGroup?.product}
                {selectedGroup?.floor ? ` · ${selectedGroup.floor}층` : ''}
              </p>
              <DialogDescription className="mt-1">
                입고·출고 내역과 재고 추이를 한눈에 확인할 수 있습니다.
              </DialogDescription>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm shadow-sm">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span className="tabular-nums">{ledgerRangeLabel}</span>
              </div>
            {selectedGroup && canEditMovement(selectedGroup.floor) && (
              <div className="flex items-center gap-2">
                {isEditMode ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSavingEdits}
                      onClick={() => {
                        setIsEditMode(false)
                        setEditedQuantities({})
                      }}
                    >
                      취소
                    </Button>
                    <Button type="button" disabled={isSavingEdits} onClick={() => void saveEditedRows()}>
                      {isSavingEdits ? '저장 중...' : '저장'}
                    </Button>
                  </>
                ) : (
                  <Button type="button" variant="outline" onClick={() => setIsEditMode(true)}>
                    편집
                  </Button>
                )}
              </div>
            )}
            </div>
          </DialogHeader>
          {selectedGroup && (
            <StockDashboard
              rows={selectedLedgerView.rows}
              rangeLabel={ledgerRangeLabel}
              floor3={selectedGroup.floor === '3'}
              defect={selectedGroup.defect}
              sample={selectedGroup.sample}
              finalStock={selectedGroup.finalStock}
              onSelect={(key) => {
                setMarkedLedgerKey(key)
                requestAnimationFrame(() => scrollLedgerRow(ledgerScrollRef.current, key))
              }}
              list={
                <div ref={ledgerScrollRef} className={`${ledgerSheetClass} h-full min-h-0 overflow-y-auto`}>
                  <div data-ledger-sticky className="sticky top-0 z-10 flex items-center justify-between bg-card px-4 py-3">
                    <p className="text-sm font-semibold">최근 거래 내역</p>
                    <span className="text-xs text-muted-foreground">{selectedLedger.length}건</span>
                  </div>
                  <div className="divide-y divide-border">
                    {[...selectedLedgerView.rows].reverse().map((row) => {
                      const index = selectedLedgerView.rows.indexOf(row)
                      const earlier = selectedLedgerView.rows.slice(0, index)
                      const firstInboundAfterEarlyOut = row.kind === '입고' && earlier.some((item) => item.beforeInbound) && earlier.every((item) => item.beforeInbound)
                      const key = ledgerKey(row)
                      const marked = key === markedLedgerKey
                      const inbound = row.kind === '입고'
                      const assigning = assigningKey === key
                      return (
                        <div
                          key={ledgerKey(row)}
                          id={`ledger-row-${ledgerKey(row)}`}
                          role="button"
                          tabIndex={0}
                          className={`flex w-full cursor-pointer gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30 ${marked ? 'bg-[oklch(0.52_0.19_258/0.14)] shadow-[inset_4px_0_0_0_oklch(0.52_0.19_258)]' : ''} ${firstInboundAfterEarlyOut ? 'shadow-[inset_0_2px_0_0_oklch(0.62_0.14_55)]' : ''}`}
                          onClick={() => setSelectedLot(row)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') setSelectedLot(row)
                          }}
                        >
                          <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${inbound ? 'bg-blue-50 text-blue-600' : 'bg-orange-50 text-orange-500'}`}>
                            {inbound ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                              <span>{displayDate(row.issueDate)}</span>
                              <span>{row.kind}</span>
                            </span>
                            {isEditMode ? (
                              <Input
                                type="number"
                                min="0"
                                step="any"
                                className="mt-1 h-8 w-28 text-right"
                                value={editedQuantities[ledgerKey(row)] ?? row.quantity}
                                onClick={(event) => event.stopPropagation()}
                                onChange={(event) =>
                                  setEditedQuantities((current) => ({
                                    ...current,
                                    [ledgerKey(row)]: Number(event.target.value),
                                  }))
                                }
                              />
                            ) : (
                              <span className={`mt-0.5 block text-base font-bold tabular-nums ${inbound ? 'text-blue-600' : 'text-orange-500'}`}>
                                {inbound ? '+' : '-'} {formatQuantity(row.quantity, row.unit)}
                              </span>
                            )}
                            <span className={`mt-0.5 block text-xs ${row.running < 0 ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>
                              거래 후 재고 {formatQuantity(row.running, row.unit)}
                              {lotLabel(row.kind, row.lot) ? ` · ${lotLabel(row.kind, row.lot)}` : ''}
                            </span>
                            {row.closedLots.map((lot) => (
                              <span key={lot.id} className="mt-1 block text-[11px] font-medium text-[oklch(0.45_0.17_162)] dark:text-[oklch(0.68_0.17_162)]">
                                {depletionMark(lot)}
                              </span>
                            ))}
                            {selectedGroup.floor === '1' && row.kind === '출고' && row.consumedFrom && (
                              <span className="mt-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                {displayDate(row.consumedFrom.issueDate)} 입고 {formatQuantity(row.consumedFrom.quantity, row.consumedFrom.unit)}에서 차감
                              </span>
                            )}
                            {selectedGroup.floor === '1' && row.kind === '출고' && row.source === 'document' && canEditMovement(row.floor) && (
                              <span className="mt-1.5 block" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                                <Popover
                                  open={assigning}
                                  onOpenChange={(open) => {
                                    if (savingAssign) return
                                    setAssigningKey(open ? key : '')
                                  }}
                                >
                                  <PopoverTrigger className="inline-flex h-7 items-center rounded-md border border-border bg-background px-2.5 text-[11px] font-semibold text-foreground hover:bg-muted">
                                    다른 입고로 옮기기
                                  </PopoverTrigger>
                                  <PopoverContent align="start" className="w-[22rem] gap-0 overflow-hidden p-0">
                                    <div className="grid grid-cols-[5.5rem_1fr_6.5rem] border-b border-border px-3 py-2 text-[11px] font-semibold text-muted-foreground">
                                      <span>입고일</span>
                                      <span>입고</span>
                                      <span className="text-right">잔량</span>
                                    </div>
                                    <div className="max-h-64 overflow-y-auto py-1">
                                      {inboundChoices.map((choice) => {
                                        const selected = row.consumedFrom?.id === `inventory-${choice.id}` || row.consumedFrom?.id === `document-${choice.id}`
                                        return (
                                          <button
                                            key={choice.id}
                                            type="button"
                                            disabled={savingAssign}
                                            onClick={() => {
                                              if (selected) {
                                                setAssigningKey('')
                                                return
                                              }
                                              setAssignPreview({ row, inboundId: choice.id })
                                              setAssigningKey('')
                                            }}
                                            className={cn(
                                              'grid w-full grid-cols-[5.5rem_1fr_6.5rem] items-center px-3 py-2 text-left text-xs hover:bg-muted disabled:opacity-60',
                                              selected && 'bg-sky-50 dark:bg-sky-500/15',
                                            )}
                                          >
                                            <span className="font-medium">{displayDate(choice.issueDate)}</span>
                                            <span className="tabular-nums text-muted-foreground">{formatQuantity(choice.quantity, choice.unit)}</span>
                                            <span className={cn(
                                              'flex items-center justify-end gap-1 tabular-nums',
                                              choice.remaining < 0 ? 'font-semibold text-destructive' : 'text-foreground',
                                            )}>
                                              {selected && <Check className="h-3.5 w-3.5 text-sky-700 dark:text-sky-300" />}
                                              {formatQuantity(choice.remaining, choice.unit)}
                                            </span>
                                          </button>
                                        )
                                      })}
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              </span>
                            )}
                          </span>
                        </div>
                      )
                    })}
                    {selectedLedger.length === 0 && (
                      <p className="px-4 py-10 text-center text-sm text-muted-foreground">기간 내 이동이 없습니다.</p>
                    )}
                  </div>
                </div>
              }
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(assignPreviewView)}
        onOpenChange={(open) => {
          if (!open && !savingAssign) setAssignPreview(null)
        }}
      >
        <DialogContent overlayClassName="!z-[100]" className="!z-[110] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>잔량 확인</DialogTitle>
            <DialogDescription>
              {assignPreviewView && (
                <>
                  {displayDate(assignPreviewView.row.issueDate)} 출고 {formatQuantity(assignPreviewView.row.quantity, assignPreviewView.row.unit)}를{' '}
                  {assignPreviewView.target ? `${displayDate(assignPreviewView.target.issueDate)} 입고` : '선택한 입고'}로 옮깁니다.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {assignPreviewView?.changes.map((item) => (
              <div key={item.id} className="rounded-lg border border-border px-3 py-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{displayDate(item.issueDate)} 입고 {formatQuantity(item.quantity, item.unit)}</span>
                  <span className={cn('font-semibold', item.target ? 'text-sky-700 dark:text-sky-300' : 'text-foreground')}>
                    {item.target ? '옮길 입고' : item.after > item.before ? '빠지는 입고' : '새로 붙는 입고'}
                  </span>
                </div>
                <p className="mt-1.5 flex items-baseline gap-2 text-sm tabular-nums">
                  <span className="text-muted-foreground">{formatQuantity(item.before, item.unit)}</span>
                  <span className="text-muted-foreground">→</span>
                  <span className={cn('text-base font-bold', item.after < 0 ? 'text-destructive' : 'text-foreground')}>
                    {formatQuantity(item.after, item.unit)}
                  </span>
                </p>
              </div>
            ))}
            {assignPreviewView && assignPreviewView.changes.length === 0 && (
              <p className="text-sm text-muted-foreground">잔량은 그대로입니다.</p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={savingAssign} onClick={() => setAssignPreview(null)}>취소</Button>
            <Button
              type="button"
              disabled={savingAssign || !assignPreview}
              onClick={() => assignPreview && void assignOutbound(assignPreview.row, assignPreview.inboundId)}
            >
              {savingAssign ? '옮기는 중...' : '옮기기'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(quantityEdit)} onOpenChange={(open) => !open && setQuantityEdit(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{quantityEdit?.kind || '출고'} 수량 수정</DialogTitle>
            <DialogDescription>
              {quantityEdit?.company} · {quantityEdit?.product} · {displayDate(quantityEdit?.issueDate)}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 py-2">
            <Input
              type="number"
              min="0"
              step="any"
              value={quantityEditValue}
              onChange={(event) => setQuantityEditValue(event.target.value)}
            />
            <span className="text-sm text-muted-foreground">{quantityEdit?.unit}</span>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setQuantityEdit(null)}>취소</Button>
            <Button type="button" disabled={isSavingEdits} onClick={() => void saveQuantityEdit()}>
              {isSavingEdits ? '저장 중...' : '저장'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isOutgoingWarningOpen} onOpenChange={setIsOutgoingWarningOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TriangleAlert className="h-5 w-5 text-amber-500" aria-hidden="true" />
              출고 수량을 수정하시겠습니까?
            </DialogTitle>
            <DialogDescription className="pt-2 leading-6">
              출고값은 성적서와 연동된 값입니다. 수정하면 연결된 성적서 개수도 함께 변경됩니다.
              그래도 저장하시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOutgoingWarningOpen(false)}
              disabled={isSavingEdits}
            >
              취소
            </Button>
            <Button
              type="button"
              disabled={isSavingEdits}
              onClick={() => {
                if (quantityEdit) void saveQuantityEdit(true)
                else void saveEditedRows(true)
              }}
            >
              확인하고 저장
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

function inDateRange(issueDate: string, startDate: string, endDate: string) {
  const start = startDate ? compactDate(startDate) : ''
  const end = endDate ? compactDate(endDate) : ''
  if (start && issueDate < start) return false
  if (end && issueDate > end) return false
  return true
}

function unitRank(unit: string) {
  const order = ['EA', 'Kg', 'KG', 'R']
  const index = order.indexOf(unit)
  return index === -1 ? order.length : index
}


function scrollLedgerRow(scroller: HTMLDivElement | null, key: string) {
  const target = document.getElementById(`ledger-row-${key}`)
  if (!scroller || !target) return
  const stickyHeader = scroller.querySelector('[data-ledger-sticky], thead')?.getBoundingClientRect().height ?? 0
  const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - stickyHeader
  scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
}


function depletionMark(lot: { issueDate: string; quantity: number }) {
  const quantity = lot.quantity.toLocaleString('ko-KR', { maximumFractionDigits: 2 })
  return `${displayDate(lot.issueDate)} ${quantity}EA 입고분 소진`
}

const ledgerSheetClass = 'rounded-2xl border border-border bg-card shadow-[0_1px_3px_oklch(0_0_0/0.06),0_4px_12px_oklch(0_0_0/0.04)]'


function lotLabel(kind: '입고' | '출고', lot: string) {
  const text = lot === '-' ? '' : lot.trim()
  if (text) return text
  return kind === '입고' ? '' : '로트 없음'
}

function quantityTone(kind: '입고' | '출고') {
  return kind === '입고'
    ? 'font-semibold text-[oklch(0.42_0.19_258)] dark:text-[oklch(0.78_0.12_258)]'
    : 'font-semibold text-[oklch(0.46_0.14_55)] dark:text-[oklch(0.82_0.12_55)]'
}

/**
 * 반품한 자재로 이미 작업한 작업일보를 골라 같이 반품 처리한다.
 * 자재별 작업 기록이 아직 없어서 자동으로 고르지 않고, 같은 업체·품목·층 작업일보 목록에서 직접 고른다.
 * (다른 입고에 이미 이어진 작업일보는 목록에서 뺀다.)
 */
function ReturnedWorkLogPicker({ form, workLogs, onChange }: { form: InventoryForm; workLogs: Floor3WorkLog[]; onChange: (ids: string[]) => void }) {
  const chosenIds = form.returnedWorkLogIds ?? []
  const options = workLogs
    .filter((log) =>
      log.company === form.company && log.product === form.product && String(log.floor ?? 3) === form.floor &&
      (!log.returnedInventoryId || log.returnedInventoryId === form.id),
    )
    .sort((a, b) => b.workDate.localeCompare(a.workDate))
  const chosen = options.filter((log) => chosenIds.includes(log.id))
  const rest = options.filter((log) => !chosenIds.includes(log.id))
  const summary = (log: Floor3WorkLog) =>
    `작업 ${log.workQuantity.toLocaleString('ko-KR')} · 불량 ${log.defectQuantity.toLocaleString('ko-KR')} · 시료 ${log.sampleQuantity.toLocaleString('ko-KR')}`
  return (
    <div className="space-y-1.5 border-t border-rose-200 pt-2 dark:border-rose-500/30">
      <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">이 자재로 작업한 작업일보도 같이 반품</p>
      {chosen.map((log) => (
        <div key={log.id} className="flex items-center gap-2 rounded-md border border-rose-300 bg-white px-2.5 py-1.5 text-xs dark:bg-transparent">
          <span className="font-semibold tabular-nums">{displayDate(log.workDate)}</span>
          <span className="tabular-nums text-muted-foreground">{summary(log)}</span>
          <button type="button" aria-label="빼기" className="ml-auto rounded-full p-0.5 text-rose-500 hover:bg-rose-100 hover:text-rose-700" onClick={() => onChange(chosenIds.filter((id) => id !== log.id))}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      {rest.length > 0 ? (
        <Select value="" onValueChange={(value) => value && onChange([...chosenIds, String(value)])}>
          <SelectTrigger aria-label="작업일보 고르기" className="h-9 w-full bg-white px-3 text-xs dark:bg-transparent">
            <span className="text-muted-foreground">작업일보 고르기 ({rest.length}건)</span>
          </SelectTrigger>
          <SelectContent className="max-h-72">
            <SelectGroup>
              {rest.map((log) => (
                <SelectItem key={log.id} value={log.id} className="py-2 text-xs">
                  <span className="font-semibold tabular-nums">{displayDate(log.workDate)}</span>
                  <span className="ml-2 tabular-nums text-muted-foreground">{summary(log)}</span>
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      ) : chosen.length === 0 ? (
        <p className="text-xs text-muted-foreground">고를 수 있는 작업일보가 없습니다.</p>
      ) : null}
      <p className="text-[11px] text-muted-foreground">고른 작업일보의 불량·시료는 재고에서 다시 빼지 않습니다. 작업일보에는 반품으로 표시됩니다.</p>
    </div>
  )
}

function KindBadge({ kind }: { kind: '입고' | '출고' }) {
  const inbound = kind === '입고'
  return (
    <span
      className={`inline-flex shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${
        inbound
          ? 'bg-[oklch(0.52_0.19_258/0.12)] text-[oklch(0.42_0.19_258)] dark:text-[oklch(0.78_0.12_258)]'
          : 'bg-[oklch(0.68_0.17_55/0.16)] text-[oklch(0.46_0.14_55)] dark:text-[oklch(0.82_0.12_55)]'
      }`}
    >
      {kind}
    </span>
  )
}

const STOCK_SORT = {
  company: {},
  product: {},
  floor: {},
  unit: {},
  opening: { numeric: true },
  incoming: { numeric: true },
  outgoing: { numeric: true },
  stock: { numeric: true },
  workQuantity: { numeric: true },
  defect: { numeric: true },
  sample: { numeric: true },
  finalStock: { numeric: true },
  lastDate: {},
} as const

type StockSortKey = keyof typeof STOCK_SORT

const STOCK_SORT_LABELS: Record<string, StockSortKey> = {
  업체명: 'company',
  품목: 'product',
  층: 'floor',
  단위: 'unit',
  기초: 'opening',
  입고: 'incoming',
  출고: 'outgoing',
  현재고: 'stock',
  작업수량: 'workQuantity',
  불량: 'defect',
  검사시료: 'sample',
  '현 재고수량': 'stock',
  '최종 재고수량': 'finalStock',
  최근일자: 'lastDate',
}

function compareStock(a: StockGroup, b: StockGroup, key: StockSortKey) {
  if (key === 'company' || key === 'product' || key === 'unit') return a[key].localeCompare(b[key], 'ko')
  if (key === 'floor') return a.floor.localeCompare(b.floor, 'ko', { numeric: true })
  if (key === 'lastDate') return a.lastDate.localeCompare(b.lastDate)
  return a[key] - b[key]
}

function StockTable({
  loading,
  floor3,
  showOpening,
  rows,
  onOpen,
}: {
  loading: boolean
  floor3: boolean
  showOpening: boolean
  rows: StockGroup[]
  onOpen: (row: StockGroup) => void
}) {
  const [sortKey, setSortKey] = useState<StockSortKey>('lastDate')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  useEffect(() => {
    if (!showOpening && sortKey === 'opening') {
      setSortKey('lastDate')
      setSortOrder('desc')
    }
  }, [showOpening, sortKey])
  // 층과 관계없이 같은 칸을 보여 준다. 작업일보가 없는 층은 작업수량·불량·검사시료가 0으로 나온다.
  const headers = ['업체명', '품목', '층', '단위', ...(showOpening ? ['기초'] : []), '작업수량', '입고', '출고', '불량', '검사시료', '현 재고수량', '최종 재고수량', '최근일자']
  function toggleSort(key: StockSortKey) {
    if (sortKey === key) {
      setSortOrder((order) => order === 'asc' ? 'desc' : 'asc')
      return
    }
    setSortKey(key)
    setSortOrder('numeric' in STOCK_SORT[key] || key === 'lastDate' ? 'desc' : 'asc')
  }
  const sorted = [...rows].sort((a, b) => {
    const direction = sortOrder === 'asc' ? 1 : -1
    const primary = compareStock(a, b, sortKey)
    if (primary !== 0) return primary * direction
    const company = a.company.localeCompare(b.company, 'ko')
    if (company !== 0) return company
    return a.product.localeCompare(b.product, 'ko') || b.lastDate.localeCompare(a.lastDate)
  })
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-[0_1px_3px_oklch(0_0_0/0.06)]">
      <div className="flex items-center gap-2 border-b px-5 py-4">
        <PackageCheck className="h-4 w-4 text-muted-foreground" />
        <div>
          <h2 className="text-sm font-semibold">{floor3 ? '재고관리 3층' : '재고 현황'}</h2>
          <p className="text-xs text-muted-foreground">
            {floor3
              ? '불량과 검사시료는 작업일보에 적습니다. 그 수량은 현 재고에서 빠지고, 작업수량은 재고에 더하지 않습니다.'
              : '날짜 범위를 지정하면 기간 전 수량은 기초재고로 잡힙니다.'}
          </p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              {headers.map((head) => {
                const key = STOCK_SORT_LABELS[head]
                const active = key === sortKey
                const numeric = key ? 'numeric' in STOCK_SORT[key] : false
                return (
                  <th
                    key={head}
                    aria-sort={active ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={`whitespace-nowrap px-4 py-3 font-medium ${numeric ? 'text-right' : 'text-left'}`}
                  >
                    <button type="button" className={`inline-flex items-center gap-1 hover:text-foreground ${numeric ? 'ml-auto' : ''}`} onClick={() => key && toggleSort(key)}>
                      {head}
                      <span aria-hidden="true" className={active ? 'text-foreground' : 'opacity-40'}>
                        {active ? (sortOrder === 'desc' ? '↓' : '↑') : '↕'}
                      </span>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              Array.from({ length: 4 }).map((_, index) => (
                <tr key={index}>
                  {headers.map((head) => (
                    <td key={head} className="px-4 py-3"><Skeleton className="h-4 w-20" /></td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="px-4 py-16 text-center text-muted-foreground">표시할 재고가 없습니다.</td>
              </tr>
            ) : (
              sorted.map((row) => {
                const rate = formatDefectRate(row.defect, row.workQuantity > 0 ? row.workQuantity : row.incoming)
                return (
                  <tr
                    key={row.key}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => onOpen(row)}
                  >
                    <td className="px-4 py-3 font-medium">{row.company}</td>
                    <td className="px-4 py-3">{row.product}</td>
                    <td className="px-4 py-3">{row.floor ? `${row.floor}층` : '-'}</td>
                    <td className="px-4 py-3">{row.unit}</td>
                    {showOpening && <td className="px-4 py-3 text-right tabular-nums">{formatQuantity(row.opening)}</td>}
                    <td className="px-4 py-3 text-right tabular-nums">{formatQuantity(row.workQuantity)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-blue-700 dark:text-blue-300">{formatQuantity(row.incoming)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-orange-700 dark:text-orange-300">{formatQuantity(row.outgoing)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold tabular-nums">{formatQuantity(row.defect)}</div>
                      {rate && <div className="text-[11px] leading-4 text-muted-foreground">불량률 {rate}</div>}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(row.sample)}</td>
                    <td className="px-4 py-3 text-right">
                      {row.stock < 0 ? (
                        <span className="inline-flex min-w-12 justify-center rounded-full bg-rose-50 px-2 py-0.5 font-bold text-rose-600 tabular-nums dark:bg-rose-950/50 dark:text-rose-300">
                          {formatQuantity(row.stock)}
                        </span>
                      ) : (
                        <span className="font-bold tabular-nums">{formatQuantity(row.stock)}</span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right font-bold tabular-nums ${row.finalStock < 0 ? 'text-destructive' : 'text-[oklch(0.45_0.17_162)] dark:text-[oklch(0.68_0.17_162)]'}`}>
                      {formatQuantity(row.finalStock)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{displayDate(row.lastDate)}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MovementTable({
  loading,
  rows,
  empty,
  note,
  showQuality,
  canManage,
  editFloor,
  onEdit,
  onDelete,
  onDeleteOutbound,
  onOpenLot,
}: {
  loading: boolean
  rows: StockMovement[]
  empty: string
  note?: string
  showQuality?: boolean
  canManage?: boolean
  editFloor?: 1 | 2 | 3 | null
  onEdit?: (row: StockMovement) => void
  onDelete?: (id: string) => void
  /** 출고(성적서) 줄 삭제 */
  onDeleteOutbound?: (row: StockMovement) => void
  onOpenLot?: (row: StockMovement) => void
}) {
  const canEditRow = (row: StockMovement) => Boolean(canManage) && (editFloor == null || String(editFloor) === row.floor)
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      {note && <p className="border-b px-5 py-3 text-xs text-muted-foreground">{note}</p>}
      <div className="overflow-x-auto">
        {/* 칸 폭을 고정해 전체·입고·출고 어느 목록이든 칸 위치가 같게 한다. 업체명·품목이 남는 폭을 나눈다. */}
        <table className="w-full min-w-[960px] table-fixed text-sm">
          <colgroup>
            <col className="w-28" />
            <col className="w-36" />
            <col />
            <col />
            <col className="w-16" />
            <col className="w-40" />
            <col className="w-44" />
            {showQuality && (
              <>
                <col className="w-24" />
                <col className="w-24" />
              </>
            )}
            {canManage && <col className="w-48" />}
          </colgroup>
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {['일자', '구분', '업체명', '품목', '층', '로트', '수량', ...(showQuality ? ['불량', '검사시료'] : []), ...(canManage ? ['관리'] : [])].map((head) => (
                <th key={head} className={`px-4 py-3 ${['수량', '불량', '검사시료'].includes(head) ? 'text-right' : 'text-left'}`}>{head}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              Array.from({ length: 5 }).map((_, index) => (
                <tr key={index}>
                  {Array.from({ length: (canManage ? 8 : 7) + (showQuality ? 2 : 0) }).map((__, cell) => (
                    <td key={cell} className="px-4 py-3"><Skeleton className="h-4 w-20" /></td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={(canManage ? 8 : 7) + (showQuality ? 2 : 0)} className="px-4 py-16 text-center text-muted-foreground">{empty}</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={`${row.source}-${row.id}`}
                  className={cn(onOpenLot && 'cursor-pointer transition-colors hover:bg-muted/70', row.returned && 'bg-rose-50/60 text-muted-foreground dark:bg-rose-950/20')}
                  onClick={onOpenLot ? () => onOpenLot(row) : undefined}
                >
                  <td className="px-4 py-3">{displayDate(row.issueDate)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <KindBadge kind={row.kind} />
                      {row.returnedQuantity ? <span className="shrink-0 whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">{row.returned ? '반품' : '일부 반품'}</span> : null}
                    </div>
                  </td>
                  <td className="truncate px-4 py-3 font-medium" title={row.company}>{row.company}</td>
                  <td className="truncate px-4 py-3" title={row.product}>{row.product}</td>
                  <td className="px-4 py-3">{row.floor ? `${row.floor}층` : '-'}</td>
                  <td className="truncate px-4 py-3" title={lotLabel(row.kind, row.lot)}>{lotLabel(row.kind, row.lot)}</td>
                  <td className={cn('px-4 py-3 text-right tabular-nums', row.returned ? 'text-muted-foreground line-through' : quantityTone(row.kind))}>
                    {formatQuantity(row.returned ? row.grossQuantity ?? row.quantity : row.quantity, row.unit)}
                    {/* 일부 반품: 원래 입고 수량과 반품 수량을 아래에 작게 */}
                    {row.returnedQuantity && !row.returned ? (
                      <span className="block whitespace-nowrap text-[11px] font-medium text-rose-600 no-underline dark:text-rose-300">입고 {formatQuantity(row.grossQuantity ?? 0)} · 반품 {formatQuantity(row.returnedQuantity)}</span>
                    ) : null}
                  </td>
                  {showQuality && (
                    <>
                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold tabular-nums">{formatQuantity(row.defect)}</div>
                        {formatDefectRate(row.defect, row.quantity) && (
                          <div className="text-[11px] leading-4 text-muted-foreground">불량률 {formatDefectRate(row.defect, row.quantity)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(row.sample)}</td>
                    </>
                  )}
                  {canManage && (
                    <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                      {canEditRow(row) && (
                        <div className="flex gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => onEdit?.(row)}>
                          <Pencil className="mr-1 h-3.5 w-3.5" /> 수정
                        </Button>
                        {row.source === 'document' && row.kind === '출고' && onDeleteOutbound ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-destructive/40 text-destructive hover:bg-destructive/10"
                            onClick={() => onDeleteOutbound(row)}
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" /> 삭제
                          </Button>
                        ) : null}
                        {row.source === 'inventory' && onDelete ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-destructive/40 text-destructive hover:bg-destructive/10"
                            onClick={() => onDelete(row.id)}
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" /> 삭제
                          </Button>
                        ) : null}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
          {!loading && rows.length > 0 && (() => {
            // 합계: 전량 반품된 줄은 빼고, 일부 반품은 남은 수량으로 센다. 단위가 섞이면 단위별로.
            const counted = rows.filter((row) => !row.returned)
            const kinds = (['입고', '출고'] as const)
              .map((kind) => {
                const byUnit = new Map<string, number>()
                for (const row of counted) if (row.kind === kind) byUnit.set(row.unit || 'EA', (byUnit.get(row.unit || 'EA') ?? 0) + row.quantity)
                return { kind, text: [...byUnit].map(([unit, qty]) => formatQuantity(qty, unit)).join(' · ') }
              })
              .filter((item) => item.text)
            const sum = (pick: (row: StockMovement) => number) => counted.reduce((total, row) => total + (pick(row) || 0), 0)
            return (
              <tfoot className="border-t bg-muted/50 text-sm">
                <tr>
                  <td colSpan={6} className="px-4 py-3 font-semibold">
                    합계 <span className="font-normal tabular-nums text-muted-foreground">{counted.length}건</span>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">
                    {kinds.map((item) => (
                      <div key={item.kind} className={cn('whitespace-nowrap', kinds.length > 1 && quantityTone(item.kind))}>
                        {kinds.length > 1 && <span className="mr-1 text-[11px] font-semibold">{item.kind}</span>}
                        {item.text}
                      </div>
                    ))}
                  </td>
                  {showQuality && (
                    <>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(sum((row) => row.defect))}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatQuantity(sum((row) => row.sample))}</td>
                    </>
                  )}
                  {canManage && <td />}
                </tr>
              </tfoot>
            )
          })()}
        </table>
      </div>
    </section>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-semibold text-muted-foreground">{label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </span>
      {children}
    </div>
  )
}
