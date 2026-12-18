'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, ClipboardCheck, Printer, Save } from 'lucide-react'
import { DocStatusMenu, docStatusOf, docStatusPatch } from '@/components/shipment/doc-status-menu'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { BAND_BUTTON, BAND_BUTTON_PRIMARY, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { BackButton } from '@/components/shared/back-button'
import { DocSiblingList } from '@/components/shipment/doc-sibling-list'
import { ShipmentDocFlowNav } from '@/components/shipment/shipment-doc-flow-nav'
import { ShipmentTabNav } from '@/components/shipment/shipment-tab-nav'
import { Button } from '@/components/ui/button'
import { JSON_HEADERS } from '@/lib/auth-client'
import { cardQuantityText, cleanBarcode, fetchInbounds, findInbound, sheetQuantityFields, type InboundItem } from '@/lib/inbound'
import { withShipmentBundle } from '@/lib/shipment-bundle'
import { saveSheetDocument } from '@/lib/sheet-document'
import { INCOMING_INSPECTION_TYPE } from '@/lib/file-types'
import { useEmbedPreview } from '@/hooks/use-embed-preview'
import { cn } from '@/lib/utils'
import { FilterSelect } from '@/components/shared/list-filters'
import { SignatureOrName } from '@/components/shared/signature-or-name'
import { defaultLotNo } from '@/lib/lot'
import { nextLotNo } from '@/components/shipment/lot-card/model'
import { localIsoDate } from '@/lib/date-nav'
import { appearanceSpecFor, NEW_CARD_OK, MAX_NEW_ROLLS, SAMPLE_REFS, shrinkPhoto, type Floor, type Sheet, emptySheet, normalizeSheet, type CatalogRow, type LinkField, parseSpec, thicknessText, widthText, catalogValues, settleLink, koDate, stampDate } from './incoming-inspection/model'
import { ResultMark, Field, CatalogField, PassStamp } from './incoming-inspection/parts'

export function IncomingInspectionView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const canWrite = user?.role === 'editor' || user?.role === 'admin'
  const [sheets, setSheets] = useState<Sheet[]>([])
  const [activeId, setActiveId] = useState('')
  const [ready, setReady] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Sheet | null>(null)
  const [catalog, setCatalog] = useState<CatalogRow[]>([])
  const [moving, setMoving] = useState(false)
  const openedQuery = useRef(false)
  const savedSnapshot = useRef<Map<string, string>>(new Map())
  const articleRef = useRef<HTMLElement>(null)
  const [finishing, setFinishing] = useState(false)
  const sheetsRef = useRef(sheets)
  const saveQueue = useRef(Promise.resolve())
  sheetsRef.current = sheets
  const sheet = sheets.find((item) => item.id === activeId) ?? null
  const embed = useEmbedPreview(searchParams, !!sheet)

  useEffect(() => {
    let stop = false
    async function loadCatalog() {
      const response = await fetch('/api/plating-info', { cache: 'no-store' })
      const body = await response.json().catch(() => null)
      if (stop || !response.ok || !Array.isArray(body?.rows)) return
      const rows = (body.rows as { company?: string; product?: string; material?: string }[])
        .map((row) => ({
          company: row.company?.trim() || '',
          spec: row.product?.trim() || '',
          material: row.material?.trim() || '',
        }))
        .filter((row) => row.company && row.spec)
      setCatalog(rows)
    }
    void loadCatalog()
    return () => { stop = true }
  }, [])

  useEffect(() => {
    let stop = false
    async function load() {
      const response = await fetch('/api/incoming-inspections', { cache: 'no-store' })
      const body = await response.json().catch(() => null)
      if (stop) return
      const loaded = response.ok && Array.isArray(body?.data)
        ? (body.data as Partial<Sheet>[]).map((item) => normalizeSheet(item)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : []
      savedSnapshot.current = new Map(loaded.map((item) => [item.id, JSON.stringify(item)]))
      setSheets(loaded)
      setActiveId('')
      setReady(true)
      if (!response.ok) toast.error('수입검사 성적서를 불러오지 못했습니다.')
    }
    void load()
    return () => { stop = true }
  }, [])

  useEffect(() => {
    if (!ready || authLoading || openedQuery.current) return
    const id = searchParams.get('open')
    if (id) {
      const found = sheets.find((item) => item.id === id)
      if (!found) return
      openedQuery.current = true
      setActiveId(found.id)
      return
    }
    const requested = searchParams.get('floor')
    const floorParam = requested ?? String((user?.role !== 'admin' && user?.floor) || 1)
    const nextFloor: Floor = floorParam === '2' || floorParam === '3' ? floorParam : '1'
    // 입고 등록 화면에서 바코드를 들고 넘어온 경우: 그 바코드로 쓰던 성적서가 있으면 열고, 없으면 새로 만들어 입고 정보를 채운다.
    const barcodeParam = cleanBarcode(searchParams.get('barcode') ?? '')
    const owner = barcodeParam ? sheets.find((item) => item.barcode.toUpperCase() === barcodeParam) : undefined
    if (owner) {
      setActiveId(owner.id)
    } else if (barcodeParam && canWrite) {
      void openOrCreateByCode(barcodeParam, nextFloor)
    } else if (searchParams.get('new') === '1' && canWrite) {
      const next = { ...emptySheet(), floor: nextFloor, inspectedOn: localIsoDate(), inspector: user?.displayName ?? '', remark: '실물 보관' }
      setSheets((current) => [next, ...current])
      setActiveId(next.id)
    }
    openedQuery.current = true
  }, [ready, authLoading, sheets, searchParams, canWrite, user?.displayName, user?.role, user?.floor])

  useEffect(() => {
    // 미리보기(embed)는 보기만 한다. 열면서 자동으로 채워지는 값도 저장하지 않는다.
    if (!ready || authLoading || !canWrite || embed) return
    const timer = window.setTimeout(() => {
      saveQueue.current = saveQueue.current.then(async () => {
        const current = sheetsRef.current
        const nextIds = new Set(current.map((item) => item.id))
        const removed = [...savedSnapshot.current.keys()].filter((id) => !nextIds.has(id))
        const changed = current.filter((item) => savedSnapshot.current.get(item.id) !== JSON.stringify(item))
        if (removed.length === 0 && changed.length === 0) return
        const results = await Promise.all([
          ...removed.map((id) => fetch('/api/incoming-inspections', {
            method: 'DELETE',
            headers: JSON_HEADERS,
            body: JSON.stringify({ id }),
          })),
          ...changed.map((item) => fetch('/api/incoming-inspections', {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify(item),
          })),
        ])
        const failed = results.find((response) => !response.ok)
        if (failed) {
          const reason = await failed.json().catch(() => null)
          toast.error(reason?.error || '수입검사 성적서를 저장하지 못했습니다.')
          return
        }
        for (const id of removed) savedSnapshot.current.delete(id)
        for (const item of changed) savedSnapshot.current.set(item.id, JSON.stringify(item))
      }).catch(() => {
        toast.error('수입검사 성적서를 저장하지 못했습니다.')
      })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [sheets, ready, authLoading, canWrite, embed])

  useEffect(() => {
    const onBefore = () => document.body.classList.add('incoming-inspection-print')
    const onAfter = () => document.body.classList.remove('incoming-inspection-print')
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
    }
  }, [])

  useEffect(() => {
    if (!ready || authLoading || !user?.displayName) return
    const today = localIsoDate()
    setSheets((current) => {
      let changed = false
      const next = current.map((item) => {
        if (item.inspectedOn && item.inspector) return item
        changed = true
        return {
          ...item,
          inspectedOn: item.inspectedOn || today,
          inspector: item.inspector || user.displayName,
          updatedAt: new Date().toISOString(),
        }
      })
      return changed ? next : current
    })
  }, [ready, authLoading, user?.displayName])

  /** 완료는 상태(작성중 ↔ 완료)만 바꾼다. 문서탐색기 저장은 '저장' 버튼으로 따로 한다. */
  function setStatus(status: Parameters<typeof docStatusPatch>[0]) {
    if (!sheet) return
    patch(docStatusPatch(status))
  }

  /** 지금 서식을 PDF로 만들어 문서탐색기(수입검사성적서)에 저장한다. 다시 저장하면 이전 문서를 새 것으로 바꾼다. */
  async function saveToExplorer() {
    if (!sheet || finishing) return
    if (!articleRef.current) {
      toast.error('수입검사성적서 화면을 찾지 못해 문서관리에 저장하지 못했습니다.')
      return
    }
    setFinishing(true)
    try {
      const saved = await saveSheetDocument({
        node: articleRef.current,
        documentType: INCOMING_INSPECTION_TYPE,
        sourceSheetId: sheet.id,
        company: sheet.company,
        product: sheet.model || sheet.spec,
        material: sheet.material,
        issueDate: sheet.inspectedOn,
        floor: sheet.floor,
      })
      if (saved.ok) toast.success('문서관리에 수입검사성적서로 저장했습니다.')
      else toast.error(saved.error)
    } finally {
      setFinishing(false)
    }
  }

  function patch(partial: Partial<Sheet>) {
    setSheets((current) => current.map((item) => item.id === activeId ? { ...item, ...partial, updatedAt: new Date().toISOString() } : item))
  }

  /** 입고 바코드를 성적서에 연동하고, 입고등록에 있는 값(업체·규격·수량·로트·입고일)을 채운다. */
  function applyInbound(item: InboundItem, id = activeId) {
    const parsed = parseSpec(item.product)
    setSheets((current) => current.map((row) => {
      if (row.id !== id) return row
      const sameProduct = row.company === item.company && row.spec === item.product
      return {
        ...row,
        floor: item.floor,
        barcode: item.barcode,
        inventoryId: item.inventoryId,
        lotNo: item.lotNo,
        receivedAt: item.receivedAt,
        company: item.company,
        spec: item.product,
        appearanceSpec: appearanceSpecFor(item.company, row.appearanceSpec),
        material: sameProduct ? row.material : '',
        model: sameProduct ? row.model : '',
        thicknessSpec: sameProduct && row.thicknessSpec ? row.thicknessSpec : parsed ? thicknessText(parsed.thickness) : '',
        lengthSpec: sameProduct && row.lengthSpec ? row.lengthSpec : parsed ? widthText(parsed.length) : '',
        drawThickness: parsed?.thickness ?? '',
        drawLength: parsed?.length ?? '',
        ...sheetQuantityFields(item),
        updatedAt: new Date().toISOString(),
      }
    }))
    toast.success(`${item.barcode} 입고 정보를 연동했습니다.`)
  }

  /**
   * 바코드로 성적서를 연다. 로트마다 바코드가 따로인 입고는 성적서가 입고 한 건에 한 장이라,
   * 다른 로트 바코드로 들어와도 같은 입고의 성적서가 있으면 새로 만들지 않고 그것을 연다.
   */
  async function openOrCreateByCode(code: string, nextFloor: Floor) {
    let item: InboundItem | undefined
    try {
      item = findInbound(await fetchInbounds(), code)
    } catch {
      toast.error('입고 정보를 불러오지 못했습니다.')
    }
    const same = item?.inventoryId ? sheetsRef.current.find((row) => row.inventoryId === item?.inventoryId) : undefined
    if (same) {
      setActiveId(same.id)
      return
    }
    const next = { ...emptySheet(), floor: nextFloor, inspectedOn: localIsoDate(), inspector: user?.displayName ?? '', remark: '실물 보관' }
    setSheets((current) => [next, ...current])
    setActiveId(next.id)
    if (item) applyInbound(item, next.id)
    else toast.error(`${code} — 입고등록에서 발급한 바코드를 찾지 못했습니다.`)
  }

  function chooseLink(field: LinkField, value: string) {
    if (!sheet) return
    // 지운 칸보다 뒤(업체 → 규격 → 재질)만 비운다. 업체를 지우면 전부, 규격을 지우면 업체는 남기고, 재질을 지우면 재질만.
    if (!value && field === 'material') {
      patch({ material: '' })
      return
    }
    if (!value && field === 'spec') {
      patch({ spec: '', material: '', model: '', thicknessSpec: '', lengthSpec: '', drawThickness: '', drawLength: '' })
      return
    }
    if (!value) {
      patch({ company: '', spec: '', material: '', model: '', thicknessSpec: '', lengthSpec: '', drawThickness: '', drawLength: '', appearanceSpec: appearanceSpecFor('', sheet.appearanceSpec) })
      return
    }
    const picked = settleLink(catalog, {
      company: field === 'company' ? value : sheet.company,
      spec: field === 'spec' ? value : sheet.spec,
      material: field === 'material' ? value : sheet.material,
    }, field)
    const parsed = parseSpec(picked.spec)
    patch({
      ...picked,
      appearanceSpec: appearanceSpecFor(picked.company, sheet.appearanceSpec),
      model: '',
      thicknessSpec: parsed ? thicknessText(parsed.thickness) : '',
      lengthSpec: parsed ? widthText(parsed.length) : '',
      drawThickness: parsed?.thickness ?? '',
      drawLength: parsed?.length ?? '',
    })
  }

  const link = { company: sheet?.company ?? '', spec: sheet?.spec ?? '', material: sheet?.material ?? '' }
  // 고른 업체·규격에 등록된 재질이 없으면 전체 재질 목록을 보여 준다.
  // 그렇게 고른 재질은 업체·규격 목록을 좁히는 데 쓰지 않는다.
  const linkedMaterials = catalogValues(catalog, 'material', { ...link, material: '' })
  const materialUnlinked = linkedMaterials.length === 0
  const materialOptions = (materialUnlinked ? catalogValues(catalog, 'material', { company: '', spec: '', material: '' }) : linkedMaterials)
    .sort((a, b) => a.localeCompare(b, 'ko'))
  const linkFilter = materialUnlinked ? { ...link, material: '' } : link
  const companyOptions = catalogValues(catalog, 'company', { ...linkFilter, company: '' }).sort((a, b) => a.localeCompare(b, 'ko'))
  const specOptions = catalogValues(catalog, 'spec', { ...linkFilter, spec: '' }).sort((a, b) => {
    const left = parseSpec(a)
    const right = parseSpec(b)
    if (left && right) {
      const thickness = Number(left.thickness) - Number(right.thickness)
      if (thickness) return thickness
      return Number(left.length) - Number(right.length)
    }
    return a.localeCompare(b, 'ko')
  })

  // 바코드를 연동한 성적서는 업체·규격만 있어도 재질이 하나로 정해지면 자동으로 채운다.
  useEffect(() => {
    if (!ready || embed || !canWrite || !sheet?.barcode || sheet.material || catalog.length === 0) return
    const options = catalogValues(catalog, 'material', { company: sheet.company, spec: sheet.spec, material: '' })
    if (options.length === 1) patch({ material: options[0] })
  }, [ready, embed, canWrite, catalog, sheet?.id, sheet?.barcode, sheet?.company, sheet?.spec, sheet?.material])

  useEffect(() => {
    if (!ready || !sheet) return
    const parsed = parseSpec(sheet.spec)
    if (!parsed) return
    const thicknessSpec = thicknessText(parsed.thickness)
    const lengthSpec = widthText(parsed.length)
    const nextThickness = !sheet.thicknessSpec || sheet.thicknessSpec === parsed.thickness ? thicknessSpec : sheet.thicknessSpec
    const nextWidth = !sheet.lengthSpec || sheet.lengthSpec === parsed.length ? lengthSpec : sheet.lengthSpec
    if (nextThickness === sheet.thicknessSpec && nextWidth === sheet.lengthSpec) return
    patch({ thicknessSpec: nextThickness, lengthSpec: nextWidth })
  }, [ready, sheet?.id, sheet?.spec, sheet?.thicknessSpec, sheet?.lengthSpec])

  function removeSheet() {
    if (!pendingDelete) return
    const next = sheets.filter((item) => item.id !== pendingDelete.id)
    setSheets(next)
    if (activeId === pendingDelete.id) {
      const sibling = next.find((item) => item.floor === pendingDelete.floor && !item.done) ?? next.find((item) => !item.done) ?? next[0]
      setActiveId(sibling?.id ?? '')
    }
    setPendingDelete(null)
  }

  async function goToLotCard() {
    if (!sheet || moving) return
    if (!sheet.company.trim() || !sheet.spec.trim() || !sheet.material.trim()) {
      toast.error('업체명, 규격, 재질을 먼저 적습니다.')
      return
    }
    setMoving(true)
    try {
      const response = await fetch('/api/lot-cards', { cache: 'no-store' })
      const body = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(body?.data)) throw new Error('load')
      type CardCarry = { sourceIncomingId?: string; id?: string; createdAt?: string; done?: boolean; product?: string; barcode?: string; inventoryId?: string; lotNo?: string; receivedAt?: string; quantity?: string; rollCount?: string; incomingDate?: string; incomingJudge?: string }
      const all = body.data as CardCarry[]
      const existing = all.find((item) => item.sourceIncomingId === sheet.id)
      // 입고등록 때 롤 수로 미리 만든 이력카드(같은 바코드, 성적서 연결 없음)가 있으면 새로 만들지 않고 이 성적서에 이어 붙인다.
      const code = sheet.barcode.trim().toUpperCase()
      // 로트마다 바코드를 만든 입고는 성적서 한 장에 그 입고의 모든 로트 카드를 이어 붙인다.
      const premade = existing ? [] : all
        .filter((item) => !item.sourceIncomingId && (sheet.inventoryId && item.inventoryId === sheet.inventoryId || (!!code && (item.barcode ?? '').trim().toUpperCase() === code)))
        .sort((a, b) => Number((a as { rollIndex?: number }).rollIndex ?? 0) - Number((b as { rollIndex?: number }).rollIndex ?? 0))
      const now = new Date().toISOString()
      // 이력카드에서 이미 고친 값은 그대로 두고, 비어 있는 칸만 수입검사 성적서 값으로 채운다.
      const fill = (current: string | undefined, next: string) => (current?.trim() ? current : next)
      const carry = (existing: CardCarry | undefined) => ({
        // 새 이력카드는 OK/NG 칸을 OK로 채워 두고, 문제 있는 칸만 NG로 바꾸게 한다. 이미 있는 카드는 건드리지 않는다.
        ...(existing ? {} : NEW_CARD_OK),
        ...(existing ?? {}),
        id: existing?.id || crypto.randomUUID(),
        floor: sheet.floor,
        done: existing?.done === true,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        sourceIncomingId: sheet.id,
        partner: sheet.company,
        product: existing?.product && existing.product !== sheet.spec ? existing.product : '',
        spec: sheet.spec,
        material: sheet.material,
        // 로트마다 바코드가 따로인 카드는 자기 바코드를 지킨다.
        barcode: existing?.barcode || sheet.barcode || '',
        // LOT 번호가 아무 데도 없으면 오늘 날짜-01 로 시작한다.
        lotNo: fill(existing?.lotNo, sheet.lotNo.trim() || defaultLotNo()),
        receivedAt: fill(existing?.receivedAt, sheet.receivedAt),
        quantity: fill(existing?.quantity, cardQuantityText(sheet)),
        rollCount: fill(existing?.rollCount, sheet.lotRoll.trim()),
        incomingDate: fill(existing?.incomingDate, sheet.inspectedOn),
        incomingJudge: fill(existing?.incomingJudge, sheet.judgment),
      })
      const card = carry(existing ?? premade[0])
      const cards: (typeof card & { sortOrder?: number })[] = [card]
      if (premade.length > 0) {
        for (const item of premade.slice(1)) cards.push(carry(item))
      } else if (!existing) {
        // 처음 넘길 때는 성적서의 롤 수(R)만큼 이력카드(롤)를 한 번에 만든다. 현장 작업 목록에 롤이 바로 뜨게.
        const rollTotal = Math.min(Math.max(parseInt(sheet.lotRoll, 10) || 1, 1), MAX_NEW_ROLLS)
        if (rollTotal > 1) Object.assign(card, { sortOrder: 1 })
        for (let index = 1; index < rollTotal; index += 1) {
          cards.push({
            ...card,
            id: crypto.randomUUID(),
            lotNo: nextLotNo(card.lotNo, cards.map((item) => item.lotNo)),
            sortOrder: index + 1,
          })
        }
      }
      const results = await Promise.all(cards.map((item) => fetch('/api/lot-cards', {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify(item),
      })))
      if (results.some((result) => !result.ok)) throw new Error('save')
      router.push(withShipmentBundle(card.id, '/shipment/lot-card'))
    } catch {
      toast.error('이력카드로 넘기지 못했습니다.')
      setMoving(false)
    }
  }

  // 수입검사 성적서는 입고 한 건에 한 장이다. 같은 입고(입고 id 또는 바코드)의 성적서들.
  const sameInbound = sheet
    ? sheets.filter((item) => item.id === sheet.id || (!!sheet.inventoryId && item.inventoryId === sheet.inventoryId) || (!!sheet.barcode && item.barcode === sheet.barcode))
    : []
  const locked = !canWrite
  const sampleRefs = (sheet?.remark ?? '').split(' · ').filter(Boolean)

  return (
    <div className={cn(PAGE_SHELL, 'incoming-inspection-screen')}>
      <div className="no-print contents">
        <PageHeader
          tone="teal"
          icon={ClipboardCheck}
          eyebrow="재고 관리"
          title="수입검사 성적서"
          leading={<BackButton href="/shipment" label="재고 관리 목록으로" />}
          description="성적서를 채우고, 위 흐름 바에서 완료·인쇄하거나 다음 단계 카드를 눌러 이력카드로 이어 씁니다."
          actions={(
            <>
              {canWrite && (
                <Button variant="outline" className={BAND_BUTTON} disabled={!sheet || finishing} onClick={() => void saveToExplorer()}>
                  <Save className="h-4 w-4" /> {finishing ? '저장 중…' : '저장'}
                </Button>
              )}
              <Button className={BAND_BUTTON_PRIMARY} disabled={!sheet} onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> 인쇄
              </Button>
            </>
          )}
        />
        {!embed && <ShipmentTabNav />}
        <ShipmentDocFlowNav
          step="incoming"
          currentId={sheet?.id}
          actions={canWrite && (
            <DocStatusMenu
              className={BAND_BUTTON}
              disabled={!sheet}
              status={docStatusOf(sheet)}
              onChange={setStatus}
              source={{ kind: 'incoming', company: sheet?.company ?? '', product: sheet?.model || sheet?.spec || '', floor: sheet?.floor ?? '1' }}
            />
          )}
          canWrite={canWrite}
          onNext={() => { void goToLotCard() }}
          nextDisabled={!sheet}
          nextLoading={moving}
        />
      </div>

      <div className="incoming-inspection-work flex min-h-[calc(100vh-13rem)] items-stretch gap-4">

      {!sheet && (
        <div className="no-print flex min-h-[297mm] flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-400">
          입고등록 목록에서 '수입검사 작성'을 눌러 성적서를 엽니다
        </div>
      )}

      {sheet && canWrite && sameInbound.length > 1 && (
        <aside className="no-print sticky top-20 w-64 shrink-0 self-start pt-3">
          {/* 수입검사 성적서는 이력카드(로트)가 여러 장이어도 입고 한 건에 한 장이다. 둘 이상 남아 있으면(예전에 잘못 늘어난 것) 목록으로 보이고 지울 수 있다. */}
          <DocSiblingList
            noun="수입검사 성적서"
            items={sameInbound.map((item) => ({
              id: item.id,
              done: item.done,
              title: item.lotNo || item.barcode,
              chips: [['바코드', item.barcode], ['검사일', item.inspectedOn]],
            }))}
            activeId={sheet.id}
            canWrite={canWrite}
            reorderable={false}
            onSelect={setActiveId}
            onDelete={(id) => setPendingDelete(sameInbound.find((item) => item.id === id) ?? null)}
            onReorder={() => undefined}
          />
        </aside>
      )}

      {sheet && (
        <div className="flex min-w-0 flex-1 flex-col items-center gap-3">
        <article ref={articleRef} inert={embed} className={cn('incoming-sheet flex h-[297mm] w-[210mm] shrink-0 flex-col overflow-hidden bg-white px-[10mm] py-[8mm] text-slate-900 shadow-md ring-1 ring-black/10 print:shadow-none print:ring-0', locked && '[&_input]:pointer-events-none [&_textarea]:pointer-events-none [&_select]:pointer-events-none')}>
          {/* 머리: 제목 */}
          <header className="border-b-2 border-slate-900 pb-2 text-center">
            <h2 className="text-[24px] font-extrabold tracking-[0.35em]">수입검사 성적서</h2>
          </header>

          {/* 회사 · 결재 */}
          <div className="mt-3 flex items-end justify-between gap-4">
            <div className="flex items-center gap-2 pb-1">
              <img src="/logo.png" alt="WOORI" className="h-20 w-auto object-contain" />
              <span className="text-[18px] font-bold">우리하이피 (주)</span>
            </div>
            <div className="flex w-[58mm] shrink-0 flex-col">
            <table className="w-full table-fixed border-collapse text-center text-[12px]">
              <colgroup>
                <col className="w-6" />
                <col />
                <col />
              </colgroup>
              <tbody>
                <tr>
                  <th rowSpan={3} className="w-6 border border-slate-800 [writing-mode:vertical-rl]">결재</th>
                  {(['작성', '승인'] as const).map((label) => (
                    <th key={label} className="border border-slate-800 py-0.5 font-semibold">{label}</th>
                  ))}
                </tr>
                <tr>
                  {/* 작성: 지금 로그인한 사람의 서명을 자동으로 넣는다. 승인: 조승현 부장 서명. */}
                  <td className="h-12 border border-slate-800">
                    <SignatureOrName src="/api/auth/signature" name={user?.displayName || user?.username || ''} />
                  </td>
                  <td className="h-12 border border-slate-800">
                    <SignatureOrName src="/api/auth/signature?approver=1" name="조승현 부장" />
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-800 py-0.5 text-[11px] font-semibold">{[user?.displayName || user?.username, user?.jobTitle].filter(Boolean).join(' ')}</td>
                  <td className="border border-slate-800 py-0.5 text-[11px] font-semibold">조승현 부장</td>
                </tr>
              </tbody>
            </table>
            </div>
          </div>

          {/* 기본 정보 */}
          <table className="mt-3 w-full table-fixed border-collapse text-[13px]">
            <colgroup>
              <col className="w-[24mm]" />
              <col />
              <col className="w-[24mm]" />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">업 체 명</th>
                <td className="border border-slate-800 px-1"><CatalogField configName="companies" options={companyOptions} value={sheet.company} onChange={(company) => chooseLink('company', company)} disabled={locked} /></td>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">규 격</th>
                <td className="border border-slate-800 px-1"><CatalogField configName="products" options={specOptions} value={sheet.spec} onChange={(spec) => chooseLink('spec', spec)} disabled={locked} /></td>
              </tr>
              <tr>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">재 질</th>
                <td className="border border-slate-800 px-1"><CatalogField configName="materials" options={materialOptions} value={sheet.material} onChange={(material) => (materialUnlinked && material ? patch({ material }) : chooseLink('material', material))} disabled={locked} /></td>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">LOT 중량</th>
                <td className="border border-slate-800 px-1">
                  <div className="flex items-center gap-1 px-1">
                    <Field value={sheet.lotWeight} onChange={(lotWeight) => patch({ lotWeight })} className="w-14 px-0 text-left" />
                    <span className="print:hidden">
                      <FilterSelect
                        compact
                        label="LOT 중량 단위"
                        disabled={locked}
                        className="h-7 w-16 gap-0.5 border-0 bg-transparent px-1 text-[13px] shadow-none disabled:opacity-100"
                        value={sheet.lotWeightUnit === 'EA' ? 'EA' : 'Kg'}
                        options={['Kg', 'EA']}
                        onChange={(value) => patch({ lotWeightUnit: value === 'EA' ? 'EA' : 'Kg' })}
                      />
                    </span>
                    <span className="hidden print:inline">{sheet.lotWeightUnit === 'EA' ? 'EA' : 'Kg'}</span>
                    <span>/</span>
                    <Field value={sheet.lotRoll} onChange={(lotRoll) => patch({ lotRoll })} className="w-10" />
                    <span>R</span>
                  </div>
                </td>
              </tr>
              <tr>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">검 사 자</th>
                <td className="border border-slate-800 px-1"><Field value={sheet.inspector} onChange={(inspector) => patch({ inspector })} className="text-left" /></td>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">검 사 일</th>
                <td className="border border-slate-800 px-1">
                  <input type="date" value={sheet.inspectedOn} onChange={(event) => patch({ inspectedOn: event.target.value })} className="bg-transparent px-1 text-[13px] outline-none print:hidden" />
                  <span className="hidden px-1 print:inline">{koDate(sheet.inspectedOn)}</span>
                </td>
              </tr>
            </tbody>
          </table>

          {/* 검사 내역 */}
          <p className="mb-1 mt-4 text-[13px] font-bold">■ 검사 내역</p>
          <table className="w-full table-fixed border-collapse text-[12.5px]">
            <colgroup>
              <col className="w-[20mm]" />
              <col className="w-[18mm]" />
              <col />
              <col className="w-[22mm]" />
              <col className="w-[28mm]" />
              <col className="w-[26mm]" />
            </colgroup>
            <thead>
              <tr>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">검사항목</th>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">검사방법</th>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold tracking-[0.3em]">검사규격</th>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">측정값</th>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">검사주기</th>
                <th className="border border-slate-800 bg-slate-100 py-1.5 text-center font-semibold">측정결과</th>
              </tr>
            </thead>
            <tbody>
              <tr className="h-[40mm]">
                <th className="border border-slate-800 font-semibold tracking-[0.3em]">외관</th>
                <td className="border border-slate-800 text-center tracking-[0.3em]">육안</td>
                <td colSpan={2} className="border border-slate-800 px-2">
                  <textarea value={sheet.appearanceSpec} onChange={(event) => patch({ appearanceSpec: event.target.value })} rows={4} className="w-full resize-none overflow-hidden bg-transparent px-2 text-left text-[13px] leading-[1.75] outline-none [field-sizing:content]" />
                </td>
                <td className="border border-slate-800 text-center">REEL마다/LOT</td>
                <td className="border border-slate-800"><ResultMark value={sheet.appearanceResult} onChange={(appearanceResult) => patch({ appearanceResult })} disabled={locked} /></td>
              </tr>
              <tr className="h-[12mm]">
                <th rowSpan={2} className="border border-slate-800 font-semibold tracking-[0.3em]">치수</th>
                <td rowSpan={2} className="border border-slate-800 text-center">V/C</td>
                <td className="border border-slate-800 px-2">
                  <div className="flex items-center gap-2">
                    <span className="w-[22mm] shrink-0 text-[12px]">① 두께(mm)</span>
                    <Field value={sheet.thicknessSpec} onChange={(thicknessSpec) => patch({ thicknessSpec })} placeholder="0.15±0.01" />
                  </div>
                </td>
                <td className="border border-slate-800 px-1">
                  <div className="flex items-center">
                    <Field value={sheet.thicknessValue} onChange={(thicknessValue) => patch({ thicknessValue })} placeholder="0.30" className="font-semibold" />
                    <span className="shrink-0 text-[11px] text-slate-500">mm</span>
                  </div>
                </td>
                <td rowSpan={2} className="border border-slate-800 text-center">REEL마다/LOT</td>
                <td className="border border-slate-800"><ResultMark value={sheet.thicknessResult} onChange={(thicknessResult) => patch({ thicknessResult })} disabled={locked} /></td>
              </tr>
              <tr className="h-[12mm]">
                <td className="border border-slate-800 px-2">
                  <div className="flex items-center gap-2">
                    <span className="w-[22mm] shrink-0 text-[12px]">② 전폭(mm)</span>
                    <Field value={sheet.lengthSpec} onChange={(lengthSpec) => patch({ lengthSpec })} placeholder="61.0 -0.1" />
                  </div>
                </td>
                <td className="border border-slate-800 px-1">
                  <div className="flex items-center">
                    <Field value={sheet.widthValue} onChange={(widthValue) => patch({ widthValue })} placeholder="68.00" className="font-semibold" />
                    <span className="shrink-0 text-[11px] text-slate-500">mm</span>
                  </div>
                </td>
                <td className="border border-slate-800"><ResultMark value={sheet.widthResult} onChange={(widthResult) => patch({ widthResult })} disabled={locked} /></td>
              </tr>
            </tbody>
          </table>

          {/* 검사 시료 (전체 폭). 종합판정 도장은 오른쪽 아래 구석에 찍힌다. */}
          <div className="mt-4 flex min-h-0 flex-1 flex-col border border-slate-800">
              <div className="relative border-b border-slate-800 bg-slate-100 py-1.5 text-center text-[13px] font-semibold tracking-[0.3em]">
                검사 시료
                <div role="group" aria-label="종합판정" className="no-print absolute right-2 top-1/2 flex -translate-y-1/2 gap-1 tracking-normal">
                  {(['합격', '불합격'] as const).map((item) => {
                    const picked = sheet.judgment === item
                    const tone = item === '합격' ? 'border-blue-600 bg-blue-600' : 'border-rose-600 bg-rose-600'
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={picked}
                        disabled={locked}
                        onClick={() => patch({ judgment: picked ? '' : item })}
                        className={cn(
                          'h-7 rounded-full border px-3 text-[12px] font-bold transition-colors disabled:opacity-50',
                          picked ? cn(tone, 'text-white shadow-sm') : 'border-slate-300 bg-white text-slate-500 hover:border-slate-500 hover:text-slate-800',
                        )}
                      >
                        {item}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="relative flex min-h-[70mm] flex-1 items-center justify-center p-2">
                {sheet.samplePhoto ? (
                  <img src={sheet.samplePhoto} alt="검사 시료 사진" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-[12px] text-slate-300 print:hidden">시료 사진을 넣거나 비워 둡니다</span>
                )}
                {canWrite && (
                  <div className="no-print absolute right-2 top-2 flex gap-1">
                    <label className="cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[12px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
                      사진 교체
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          event.target.value = ''
                          if (!file) return
                          void shrinkPhoto(file)
                            .then((samplePhoto) => patch({ samplePhoto }))
                            .catch(() => toast.error('사진을 읽지 못했습니다.'))
                        }}
                      />
                    </label>
                    {sheet.samplePhoto && (
                      <button type="button" onClick={() => patch({ samplePhoto: '' })} className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[12px] text-slate-500 shadow-sm hover:bg-slate-50">
                        제거
                      </button>
                    )}
                  </div>
                )}
                {sheet.judgment && (
                  <div className="pointer-events-none absolute bottom-6 right-6">
                    <PassStamp judgment={sheet.judgment} date={stampDate(sheet.inspectedOn)} />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 border-t border-slate-800 px-3 py-1.5 text-[13px]">
                <span className="shrink-0 font-semibold">시료 참조 :</span>
                {/* 누르면 켜지고 다시 누르면 꺼진다. 인쇄에는 켠 항목만 글자로 나온다. */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {SAMPLE_REFS.map((label) => {
                    const picked = sampleRefs.includes(label)
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={picked}
                        disabled={locked}
                        onClick={() => patch({ remark: SAMPLE_REFS.filter((item) => (item === label ? !picked : sampleRefs.includes(item))).join(' · ') })}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold transition-colors',
                          picked
                            ? 'border-slate-800 bg-slate-800 text-white print:border-0 print:bg-transparent print:px-0 print:text-[13px] print:text-slate-900'
                            : 'border-slate-300 text-slate-400 hover:border-slate-500 hover:text-slate-700 print:hidden',
                        )}
                      >
                        {/* 체크 자리는 늘 비워 둬서 누를 때 버튼 폭이 바뀌지 않게 한다. */}
                        <Check className={cn('h-3 w-3 print:hidden', !picked && 'invisible')} />
                        {label}
                      </button>
                    )
                  })}
                </div>
              </div>
          </div>

          <footer className="mt-3 flex shrink-0 items-center justify-between border-t border-slate-300 pt-1.5 text-[11px] text-slate-500">
            <span>QEP 840-03 (Rev.1)</span>
            <span>우리 하이 피 (주)</span>
            <span>A4 (210×297)</span>
          </footer>
        </article>
        </div>
      )}
      </div>

      <ConfirmDeleteDialog
        open={pendingDelete != null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null) }}
        title="수입검사 성적서 삭제"
        onConfirm={removeSheet}
      >
        이 수입검사 성적서를 목록에서 삭제합니다.
      </ConfirmDeleteDialog>
    </div>
  )
}
