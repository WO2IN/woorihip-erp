'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Barcode, Copy, Printer, Save } from 'lucide-react'
import { DocStatusMenu, docStatusOf, docStatusPatch } from '@/components/shipment/doc-status-menu'
import { useAuth } from '@/components/auth/auth-context'
import { Button } from '@/components/ui/button'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { BAND_BUTTON, BAND_BUTTON_PRIMARY, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { BackButton } from '@/components/shared/back-button'
import { BulkSaveDialog } from '@/components/shipment/bulk-save-dialog'
import { ShipmentDocFlowNav } from '@/components/shipment/shipment-doc-flow-nav'
import { ShipmentTabNav } from '@/components/shipment/shipment-tab-nav'
import { dashedDate } from '@/lib/lot-range'
import { DocSiblingList, type SiblingItem } from '@/components/shipment/doc-sibling-list'
import { JSON_HEADERS } from '@/lib/auth-client'
import { withShipmentBundle } from '@/lib/shipment-bundle'
import { lotRangeText, saveSheetDocument } from '@/lib/sheet-document'
import { LOT_CARD_TYPE } from '@/lib/file-types'
import { useEmbedPreview } from '@/hooks/use-embed-preview'
import { cn } from '@/lib/utils'
import { defaultLotNo } from '@/lib/lot'
import { explorerQuantity, Card, normalizeCard, readLocalCards, clearLocalCards, metalChunk, platingToSpec, JudgeKey, JUDGED_FIELDS, dimensionDefaults, canWriteLotCards, nextSeqNo, nextLotNo, cardName } from '@/components/shipment/lot-card/model'
import { JudgeMark, Slot, ListSlot, WeightSlot, splitWeight, ApprovalBox, SpecField, OkNgSlot, PlatedCells, Section, MiniField, PlatingColumn, WorkDate } from '@/components/shipment/lot-card/fields'

/** '20261209-01' → 제목 '2026-12-09', 아래 줄 '01'. 이 모양이 아니면 로트번호를 제목으로 그대로 쓴다. */
function lotCardTitles(lotNo: string): { title: string; subtitle?: string } {
  const match = lotNo.trim().match(/^(.*)-(\d+)$/)
  if (!match) return { title: dashedDate(lotNo) }
  return { title: dashedDate(match[1]), subtitle: match[2] }
}

type WorkInfo = { workStatus?: string; workDefect?: boolean; workDefectType?: string }

/** 현장 작업 표시: 불량이 먼저, 그다음 작업중·작업 완료, 아직이면 작업 전 */
function workOf(info?: WorkInfo): SiblingItem['work'] {
  if (info?.workDefect) return { label: `불량${info.workDefectType ? ` · ${info.workDefectType}` : ''}`, tone: 'defect' }
  if (info?.workStatus === 'done') return { label: '작업 완료', tone: 'done' }
  if (info?.workStatus === 'working') return { label: '작업중', tone: 'working' }
  return { label: '작업 전', tone: 'idle' }
}

export function LotCardView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const canWrite = user?.role === 'editor' || user?.role === 'admin'
  const [cards, setCards] = useState<Card[]>([])
  const [activeId, setActiveId] = useState('')
  const [ready, setReady] = useState(false)
  const [companies, setCompanies] = useState<string[]>([])
  const [platingRows, setPlatingRows] = useState<{ company: string; product: string; gold: string; nickel: string; gap?: string; plateWidth?: string }[]>([])
  const [pendingDelete, setPendingDelete] = useState<Card | null>(null)
  const [moving, setMoving] = useState(false)
  const openedQuery = useRef(false)
  const savedSnapshot = useRef<Map<string, string>>(new Map())
  const articleRef = useRef<HTMLElement>(null)
  const [finishing, setFinishing] = useState(false)
  const cardsRef = useRef(cards)
  const saveQueue = useRef(Promise.resolve())
  cardsRef.current = cards

  useEffect(() => {
    let stop = false
    async function loadCards() {
      const response = await fetch('/api/lot-cards', { cache: 'no-store' })
      const body = await response.json().catch(() => null)
      if (stop) return
      if (!response.ok || !Array.isArray(body?.data)) {
        const local = readLocalCards()
        setCards(local)
        setActiveId('')
        setReady(true)
        toast.error('이력카드를 데이터베이스에서 불러오지 못했습니다.')
        return
      }
      const loaded = (body.data as Partial<Card>[]).map((item) => normalizeCard(item))
      const serverIds = new Set(loaded.map((card) => card.id))
      const localOnly = readLocalCards().filter((card) => !serverIds.has(card.id))
      let merged = loaded
      let migrated = false
      if (canWriteLotCards() && localOnly.length > 0) {
        const uploaded = await Promise.all(localOnly.map((card) => fetch('/api/lot-cards', {
          method: 'PUT',
          headers: JSON_HEADERS,
          body: JSON.stringify(card),
        })))
        migrated = uploaded.every((item) => item.ok)
        if (migrated) merged = [...localOnly, ...loaded]
      }
      if (localOnly.length === 0 || migrated) clearLocalCards()
      if (stop) return
      const confirmed = new Set(serverIds)
      if (migrated) for (const card of localOnly) confirmed.add(card.id)
      savedSnapshot.current = new Map(merged.filter((card) => confirmed.has(card.id)).map((card) => [card.id, JSON.stringify(card)]))
      setCards(merged)
      setActiveId('')
      setReady(true)
    }
    void loadCards()
    return () => { stop = true }
  }, [])

  useEffect(() => {
    if (!ready || openedQuery.current) return
    const id = searchParams.get('open')
    if (!id) {
      openedQuery.current = true
      return
    }
    const found = cards.find((item) => item.id === id)
    if (!found) return
    openedQuery.current = true
    setActiveId(found.id)
  }, [ready, cards, searchParams])

  useEffect(() => {
    let stop = false
    async function loadLists() {
      const [companyRes, platingRes] = await Promise.all([
        fetch('/api/config?name=companies', { cache: 'no-store' }).then((response) => response.json()).catch(() => null),
        fetch('/api/plating-info', { cache: 'no-store' }).then((response) => response.json()).catch(() => null),
      ])
      if (stop) return
      setCompanies(Array.isArray(companyRes?.data) ? companyRes.data : [])
      setPlatingRows(Array.isArray(platingRes?.rows) ? platingRes.rows : [])
    }
    void loadLists()
    return () => { stop = true }
  }, [])

  // 현장에서 누른 작업 상태(작업중·완료·불량)는 서버에서 따로 받아 보여 준다. 카드 저장과는 상관없다.
  const [workMap, setWorkMap] = useState<Record<string, WorkInfo>>({})
  useEffect(() => {
    let stop = false
    async function loadWork() {
      const response = await fetch('/api/lot-cards', { cache: 'no-store' }).catch(() => null)
      const body = await response?.json().catch(() => null)
      if (stop || !Array.isArray(body?.data)) return
      setWorkMap(Object.fromEntries((body.data as (WorkInfo & { id: string })[]).map((row) => [row.id, { workStatus: row.workStatus, workDefect: row.workDefect, workDefectType: row.workDefectType }])))
    }
    void loadWork()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void loadWork() }, 10000)
    return () => { stop = true; window.clearInterval(timer) }
  }, [])

  const card = cards.find((item) => item.id === activeId)
  // 같은 입고 바코드(없으면 같은 수입검사)로 만든 이력카드들. 롤마다 한 장씩 여러 장일 수 있다.
  const siblings = card
    ? cards
      .filter((item) => item.id === card.id
        || (card.barcode && item.barcode.toUpperCase() === card.barcode.toUpperCase())
        // 로트마다 바코드를 따로 만든 입고: 같은 입고의 로트(롤)들이 한 묶음이다.
        || (card.inventoryId && item.inventoryId === card.inventoryId)
        || (!card.barcode && card.sourceIncomingId && item.sourceIncomingId === card.sourceIncomingId))
      .sort((a, b) => (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity) || a.createdAt.localeCompare(b.createdAt))
    : []

  const embed = useEmbedPreview(searchParams, !!card)

  // LOT 번호가 비어 있는 카드를 열면 오늘 날짜-01 을 기본으로 넣는다. (완료한 카드·보기 전용은 건드리지 않는다)
  useEffect(() => {
    if (!ready || !canWrite || !card || card.done || card.lotNo.trim()) return
    patch({ lotNo: defaultLotNo() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, canWrite, card?.id])

  const partnerOptions = [...new Set((card?.spec
    ? platingRows.filter((row) => row.product === card.spec).map((row) => row.company)
    : companies
  ).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'))
  const productOptions = [...new Set((card?.partner
    ? platingRows.filter((row) => row.company === card.partner).map((row) => row.product)
    : platingRows.map((row) => row.product)
  ).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'))
  const platingMatches = platingRows.filter((row) => row.company === card?.partner && row.product === card?.spec)
  const platedItems = card
    ? card.platedItems ?? dimensionDefaults({ full: card.platedFullWidth, gaps: [card.platedGap, card.platedGap2 ?? '', card.platedGap3 ?? ''], plates: [card.platedPlateWidth, card.platedPlateWidth2 ?? ''] }, platingMatches[0])
    : []
  const maskItems = card
    ? card.maskItems ?? dimensionDefaults({ full: card.maskFullWidth, gaps: [card.maskGap], plates: [card.maskPlateWidth] }, platingMatches[0])
    : []
  /**
   * 그 공정 칸에 값을 넣으면 판정이 비어 있을 때 '합격'을 자동으로 넣고, 칸 값이 모두 비면 자동으로 넣은 '합격'을 다시 뺀다.
   * (OK·NG 를 고른 칸, 칸 이름, 작업일자·도금 스펙은 값으로 치지 않는다. OK 는 새 카드에 미리 체크돼 있어 측정값이 아니다.
   *  불합격·특채로 고른 판정은 건드리지 않는다.)
   */
  const judged = (key: JudgeKey) => (partial: Partial<Card>) => {
    if (!card) return
    // 아직 저장 안 된 기본 치수 칸(설정·예전 값에서 만든 것)도 값으로 본다.
    const next: Card = { ...card, maskItems: card.maskItems ?? maskItems, platedItems: card.platedItems ?? platedItems, ...partial }
    const filled = JUDGED_FIELDS[key].some((field) => {
      const value = next[field]
      return typeof value === 'string'
        ? value.trim() !== '' && value !== 'NG' && value !== 'OK'
        : Array.isArray(value) && value.some((item) => 'value' in item && typeof item.value === 'string' && item.value.trim() !== '')
    })
    const judge = card[key]
    patch(filled && !judge ? { ...partial, [key]: '합격' } : !filled && judge === '합격' ? { ...partial, [key]: '' } : partial)
  }
  const specFor = (metal: 'Ni' | 'Au' | 'Sn') => {
    const values = [...new Set(platingMatches.flatMap((row) => {
      const nickel = metalChunk(row.nickel, metal, metal === 'Ni')
      const gold = metalChunk(row.gold, metal, metal === 'Au')
      return [nickel, gold].map(platingToSpec).filter(Boolean)
    }))]
    return values.length === 1 ? values[0] : ''
  }
  const nickel = specFor('Ni')
  const gold = specFor('Au')
  const tin = specFor('Sn')

  useEffect(() => {
    if (!ready || !card) return
    const next: Partial<Card> = {}
    if (nickel && card.niSpec !== nickel) next.niSpec = nickel
    if (gold && card.auSpec !== gold) next.auSpec = gold
    if (tin && card.snSpec !== tin) next.snSpec = tin
    if (Object.keys(next).length > 0) patch(next)
  }, [ready, card?.id, card?.partner, card?.spec, nickel, gold, tin])

  // 데이터가 있는 공정만 OK/NG 칸을 OK 로 채운다 (없는 공정은 비워 둔다). 이미 값이 있으면 건드리지 않는다.
  // 마스킹은 치수·히팅온도·작업속도·압착압력 중 하나라도 적혀 있을 때, 도금(Ni·Au·Sn)은 도금 스펙이 적혀 있을 때.
  const maskFilled = !!card && (
    [card.maskHeat, card.maskSpeed, card.maskPressure].some((value) => (value ?? '').trim() !== '')
    || (card.maskItems ?? []).some((item) => (item.value ?? '').trim() !== '')
  )
  useEffect(() => {
    if (!ready || !card || card.done) return
    const next: Partial<Card> = {}
    if (maskFilled && !card.maskTape && !card.maskWear) { next.maskTape = 'OK'; next.maskWear = 'OK' }
    if (card.niSpec.trim() && !card.niTape && !card.niStrip) { next.niTape = 'OK'; next.niStrip = 'OK' }
    if (card.auSpec.trim() && !card.auTape && !card.auStrip) { next.auTape = 'OK'; next.auStrip = 'OK' }
    if (card.snSpec.trim() && !card.snTape && !card.snStrip) { next.snTape = 'OK'; next.snStrip = 'OK' }
    if (Object.keys(next).length > 0) patch(next)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, card?.id, maskFilled, card?.niSpec, card?.auSpec, card?.snSpec])

  useEffect(() => {
    // 미리보기(embed)는 보기만 한다. 열면서 자동으로 채워지는 값도 저장하지 않는다.
    if (!ready || authLoading || !canWrite || embed) return
    const timer = window.setTimeout(() => {
      saveQueue.current = saveQueue.current.then(async () => {
        const current = cardsRef.current
        const nextIds = new Set(current.map((card) => card.id))
        const removed = [...savedSnapshot.current.keys()].filter((id) => !nextIds.has(id))
        const changed = current.filter((card) => savedSnapshot.current.get(card.id) !== JSON.stringify(card))
        if (removed.length === 0 && changed.length === 0) return
        const results = await Promise.all([
          ...removed.map((id) => fetch('/api/lot-cards', {
            method: 'DELETE',
            headers: JSON_HEADERS,
            body: JSON.stringify({ id }),
          })),
          ...changed.map((card) => fetch('/api/lot-cards', {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify(card),
          })),
        ])
        if (!results.every((response) => response.ok)) {
          toast.error('이력카드를 데이터베이스에 저장하지 못했습니다.')
          return
        }
        for (const id of removed) savedSnapshot.current.delete(id)
        for (const card of changed) savedSnapshot.current.set(card.id, JSON.stringify(card))
        clearLocalCards()
      }).catch(() => {
        toast.error('이력카드를 데이터베이스에 저장하지 못했습니다.')
      })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [cards, ready, authLoading, canWrite, embed])

  useEffect(() => {
    // 인쇄 직전에 내용 높이를 재서 A4 한 장(287mm, 여백 5mm 제외)을 넘으면 그 비율만큼 줄여 한 장에 넣는다.
    const onBefore = () => {
      document.body.classList.add('lot-card-print')
      const sheet = articleRef.current
      if (!sheet) return
      const mm = 96 / 25.4
      const content = sheet.scrollHeight - 10 * mm
      const zoom = Math.min(1, (285 * mm) / Math.max(content, 1))
      sheet.style.setProperty('--print-zoom', String(zoom))
    }
    const onAfter = () => {
      document.body.classList.remove('lot-card-print')
      articleRef.current?.style.removeProperty('--print-zoom')
    }
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
      document.body.classList.remove('lot-card-print')
    }
  }, [])

  function updateCard(recipe: (current: Card) => Card) {
    setCards((current) => current.map((item) => item.id === activeId ? recipe(item) : item))
  }

  /** 완료는 상태(작성중 ↔ 완료)만 바꾼다. 문서탐색기 저장은 '저장' 버튼으로 따로 한다. */
  function setStatus(status: Parameters<typeof docStatusPatch>[0]) {
    if (picked.length) { bulkStatus(picked, status); return }
    if (!card) return
    patch(docStatusPatch(status))
  }

  /** 지금 서식을 PDF로 만들어 문서탐색기(이력카드)에 저장한다. 다시 저장하면 이전 문서를 새 것으로 바꾼다. */
  async function saveToExplorer(quiet = false) {
    if (!card || finishing) return false
    if (!articleRef.current) {
      if (!quiet) toast.error('이력카드 화면을 찾지 못해 문서탐색기에 저장하지 못했습니다.')
      return false
    }
    setFinishing(true)
    try {
      const saved = await saveSheetDocument({
        node: articleRef.current,
        documentType: LOT_CARD_TYPE,
        sourceSheetId: card.id,
        company: card.partner,
        product: card.product || card.spec,
        lotStart: card.lotNo,
        material: card.material,
        issueDate: card.receivedAt || card.workDate || card.createdAt.slice(0, 10),
        floor: card.floor,
        // 같은 입고의 이력카드가 여러 장이면 탐색기에서 'LOT 범위' 폴더 한 곳에 모은다.
        lotGroup: siblings.length > 1 ? lotRangeText(siblings.map((item) => item.lotNo)) : undefined,
        // 수량 칸: 도금 후 수량, 비어 있으면 해당 롤 무게. 카드 화면의 도금 후 칸은 건드리지 않는다.
        ...explorerQuantity(card),
      })
      if (!quiet) {
        if (saved.ok) toast.success('문서탐색기에 이력카드로 저장했습니다.')
        else toast.error(saved.error)
      }
      return saved.ok
    } finally {
      setFinishing(false)
    }
  }

  /** 체크한 이력카드의 상태를 한꺼번에 바꾼다. 저장은 목록이 바뀌면 자동으로 된다. */
  function bulkStatus(ids: string[], status: Parameters<typeof docStatusPatch>[0]) {
    const now = new Date().toISOString()
    setCards((current) => current.map((item) => ids.includes(item.id) ? { ...item, ...docStatusPatch(status), updatedAt: now } : item))
    toast.success(`이력카드 ${ids.length}장을 ${status === 'done' ? '완료' : status === 'defect' ? '불량' : '작성중'}으로 바꿨습니다.${status === 'defect' ? ' (부적합 등록 없음)' : ''}`)
  }

  /** 체크한 이력카드를 하나씩 화면에 띄워 문서탐색기에 저장한다. (서식 화면을 PDF로 만들기 때문에 카드마다 화면을 바꿔야 한다.) */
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
    if (!bulkQueue.length || run.busy || !card || card.id !== bulkQueue[0]) return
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
      if (run.fail) toast.error(`문서탐색기에 ${run.ok}장 저장, ${run.fail}장은 저장하지 못했습니다.`)
      else toast.success(`이력카드 ${run.ok}장을 문서탐색기에 저장했습니다.`)
    })()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkQueue, card?.id])

  function patch(partial: Partial<Card>) {
    updateCard((current) => ({ ...current, ...partial, updatedAt: new Date().toISOString() }))
  }

  function copyCard() {
    if (!card) return
    const now = new Date().toISOString()
    const next: Card = {
      ...card,
      id: crypto.randomUUID(),
      lotNo: nextLotNo(card.lotNo, siblings.map((item) => item.lotNo)),
      seqNo: nextSeqNo(card.seqNo, siblings.map((item) => item.seqNo)),
      done: false,
      defect: false,
      sortOrder: undefined,
      createdAt: now,
      updatedAt: now,
      maskItems: card.maskItems?.map((row) => ({ ...row })),
      platedItems: card.platedItems?.map((row) => ({ ...row })),
    }
    // 현장 작업 기록(작업 시작·완료)은 롤마다 따로라 복사하지 않는다.
    const work = next as Card & Record<string, unknown>
    for (const key of ['workStatus', 'workStartedAt', 'workStartedBy', 'workDoneAt', 'workDoneBy', 'workLine', 'workDefect', 'workNote']) delete work[key]
    setCards((current) => [next, ...current])
    setActiveId(next.id)
  }

  function removeCard(id: string) {
    const removed = cards.find((item) => item.id === id)
    const next = cards.filter((item) => item.id !== id)
    setCards(next)
    if (activeId === id) {
      const sibling = siblings.find((item) => item.id !== id) ?? next.find((item) => item.floor === removed?.floor && !item.done) ?? next.find((item) => !item.done) ?? next[0]
      setActiveId(sibling?.id ?? '')
    }
    setPendingDelete(null)
  }

  async function goToOutgoing() {
    if (!card || moving) return
    const productName = card.product.trim() || card.spec.trim()
    if (!card.partner.trim() || !productName) {
      toast.error('업체와 규격을 먼저 확인합니다.')
      return
    }
    setMoving(true)
    try {
      const [reportRes, platingRes] = await Promise.all([
        fetch('/api/outgoing-reports', { cache: 'no-store' }),
        fetch('/api/plating-info', { cache: 'no-store' }),
      ])
      const reportBody = await reportRes.json().catch(() => null)
      const platingBody = await platingRes.json().catch(() => null)
      if (!reportRes.ok || !Array.isArray(reportBody?.data)) throw new Error('load')
      const rows = Array.isArray(platingBody?.rows) ? platingBody.rows as { company?: string; product?: string; material?: string; gold?: string; nickel?: string; specification?: string }[] : []
      const matches = rows.filter((row) => row.company === card.partner && row.product === productName && (!card.material || row.material === card.material))
      const platingSpec = [...new Set(matches.map((row) => (row.specification?.trim() || [row.gold, row.nickel].filter(Boolean).join(' / '))).filter(Boolean))][0] ?? ''
      // 같은 입고에서 나온 이력카드들은 출하성적서 한 장을 같이 쓴다.
      const reports = reportBody.data as { sourceLotCardId?: string; id?: string; createdAt?: string; customer?: string; product?: string; spec?: string; material?: string; platingSpec?: string; done?: boolean; barcode?: string; lotNo?: string; lotSize?: string; issuedOn?: string }[]
      const siblingIds = new Set(siblings.map((item) => item.id))
      const existing = reports.find((item) => item.sourceLotCardId === card.id)
        ?? reports.find((item) => item.sourceLotCardId && siblingIds.has(item.sourceLotCardId))
        ?? (card.barcode ? reports.find((item) => item.barcode?.toUpperCase() === card.barcode.toUpperCase()) : undefined)
      const now = new Date().toISOString()
      // 출하성적서에서 이미 고친 값은 그대로 두고, 비어 있는 칸만 이력카드 값으로 채운다.
      const fill = (current: string | undefined, next: string) => (current?.trim() ? current : next)
      const report = {
        ...(existing ?? {}),
        id: existing?.id || crypto.randomUUID(),
        floor: card.floor,
        done: existing?.done === true,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        sourceLotCardId: existing?.sourceLotCardId || card.id,
        customer: fill(existing?.customer, card.partner),
        product: fill(existing?.product, productName),
        spec: fill(existing?.spec || existing?.product, productName),
        material: fill(existing?.material, card.material || ''),
        platingSpec: fill(existing?.platingSpec, platingSpec),
        barcode: card.barcode || existing?.barcode || '',
        lotNo: fill(existing?.lotNo, card.lotNo.trim()),
        lotSize: fill(existing?.lotSize, (card.platedQuantity || card.quantity).trim()),
        issuedOn: fill(existing?.issuedOn, card.shipDate || card.workDate),
      }
      const saved = await fetch('/api/outgoing-reports', {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify(report),
      })
      if (!saved.ok) throw new Error('save')
      router.push(withShipmentBundle(report.id, '/shipment/outgoing-report'))
    } catch {
      toast.error('출하성적서로 넘기지 못했습니다.')
      setMoving(false)
    }
  }


  return (
    <div className={cn(PAGE_SHELL, 'lot-card-screen')}>
      <div className="no-print contents">
        <PageHeader
          tone="teal"
          icon={Barcode}
          eyebrow="재고 관리"
          title="LOT 이력카드"
          leading={<BackButton href="/shipment" label="재고 관리 목록으로" />}
          description="이력카드를 채우고, 위 흐름 바에서 완료·인쇄하거나 다음 단계 카드를 눌러 출하성적서로 이어 씁니다."
          actions={(
            <>
              {canWrite && (
                <Button variant="outline" className={BAND_BUTTON} disabled={!card || finishing || bulkQueue.length > 0} onClick={() => (picked.length ? bulkSave(picked) : void saveToExplorer())}>
                  <Save className="h-4 w-4" /> {finishing || bulkQueue.length > 0 ? '저장 중…' : picked.length ? `저장 (${picked.length}장)` : '저장'}
                </Button>
              )}
              {canWrite && (
                <Button variant="outline" className={BAND_BUTTON} disabled={!card} onClick={copyCard}>
                  <Copy className="h-4 w-4" /> 복사
                </Button>
              )}
              <Button className={BAND_BUTTON_PRIMARY} disabled={!card} onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> 인쇄
              </Button>
            </>
          )}
        />
        {!embed && <ShipmentTabNav />}
        <ShipmentDocFlowNav
          step="lot-card"
          currentId={card?.id}
          from={card ? { sourceIncomingId: card.sourceIncomingId, inventoryId: card.inventoryId, barcode: card.barcode } : undefined}
          actions={canWrite && (
            <DocStatusMenu
              className={BAND_BUTTON}
              disabled={!card}
              status={docStatusOf(card)}
              count={picked.length}
              onChange={setStatus}
              source={{ kind: 'process', company: card?.partner ?? '', product: card?.product ?? '', floor: card?.floor ?? '1' }}
            />
          )}
          canWrite={canWrite}
          onNext={() => { void goToOutgoing() }}
          nextDisabled={!card}
          nextLoading={moving}
        />
      </div>

      <div className="flex min-h-[calc(100vh-13rem)] items-stretch gap-4">
        {card && (
          <aside className="no-print w-72 shrink-0">
            <DocSiblingList
              noun="이력카드"
              barcode={card.barcode}
              items={siblings.map((item) => ({
                id: item.id,
                done: item.done,
                defect: item.defect,
                // 출하성적서 목록과 같은 모양: 제목은 날짜(2026-12-09), 로트 끝자리는 그 아래 한 줄.
                ...lotCardTitles(item.lotNo),
                chips: [['고객 LOT', item.customerLot], ['롤 무게', item.rollWeight]],
                work: workOf(workMap[item.id]),
              }))}
              activeId={card.id}
              canWrite={canWrite}
              onSelect={setActiveId}
              onDelete={(id) => setPendingDelete(siblings.find((item) => item.id === id) ?? null)}
              onReorder={(order) => setCards((current) => current.map((item) => {
                const index = order.indexOf(item.id)
                return index < 0 || item.sortOrder === index ? item : { ...item, sortOrder: index }
              }))}
              checked={picked}
              onCheckedChange={setCheckedIds}
            />
          </aside>
        )}
        {card ? (
      <div className="flex min-w-0 flex-1 flex-col items-center overflow-x-auto">
        <article ref={articleRef} inert={embed} className={cn('lot-card-sheet flex h-[297mm] w-[210mm] max-w-full shrink-0 flex-col gap-2 bg-white px-[5mm] py-[5mm] text-black shadow-md ring-1 ring-black/10 print:shadow-none print:ring-0', !canWrite && '[&_input]:pointer-events-none [&_select]:pointer-events-none [&_textarea]:pointer-events-none [&_button]:pointer-events-none [&_[role=button]]:pointer-events-none')}>
          <header className="flex items-stretch overflow-hidden  border border-black">
            <div className="relative flex flex-1 items-center justify-center px-3 py-3">
              <img src="/logo.png" alt="WOORI" className="absolute left-3 top-1/2 h-11 w-auto -translate-y-1/2 object-contain" />
              <h2 className="text-center text-[22px] font-extrabold tracking-[0.16em] text-black">LOT 이력카드</h2>
            </div>
            <ApprovalBox name={user?.displayName || user?.username || ''} jobTitle={user?.jobTitle} />
          </header>

          {/* 기본 정보: 고객 → 품명(규격) → LOT No. / 고객 LOT No. → 원자재(업체·순번·롤·무게) */}
          <div className="overflow-hidden  border border-black">
            <div className="grid grid-cols-5 [&>*]:border-b [&>*]:border-r [&>*]:border-black">
              <div className="col-span-3 min-w-0">
                <ListSlot label="고객" configName="companies" options={partnerOptions} value={card.partner} onChange={(partner) => {
                  const names = [...new Set(platingRows.filter((row) => row.company === partner).map((row) => row.product).filter(Boolean))]
                  const spec = names.includes(card.spec) ? card.spec : names.length === 1 ? names[0] : ''
                  patch({ partner, spec, product: spec || card.product })
                }} onOptionsChange={setCompanies} creatable={!card.spec} />
              </div>
              <div className="col-span-2 min-w-0 !border-r-0">
                <Slot label="입고일자" type="date" value={card.receivedAt} onChange={(receivedAt) => patch({ receivedAt })} />
              </div>
              <div className="col-span-5 min-w-0 !border-r-0">
                <ListSlot label="품명(규격)" configName="products" options={productOptions} value={card.spec} onChange={(spec) => {
                  const names = [...new Set(platingRows.filter((row) => row.product === spec).map((row) => row.company).filter(Boolean))]
                  const partner = names.includes(card.partner) ? card.partner : names.length === 1 ? names[0] : ''
                  patch({ spec, product: spec, partner })
                }} onOptionsChange={() => undefined} creatable={false} />
              </div>
              <div className="col-span-3 min-w-0">
                <Slot label="LOT No." value={card.lotNo} onChange={(lotNo) => patch({ lotNo })} />
              </div>
              <div className="col-span-2 min-w-0 !border-r-0">
                <Slot label="고객 LOT No." value={card.customerLot} onChange={(customerLot) => patch({ customerLot })} />
              </div>
            </div>
            <div className="flex">
              <div className="flex w-[18mm] shrink-0 items-center justify-center border-r border-black bg-white text-[12px] font-bold text-black">원자재</div>
              <div className="grid min-w-0 flex-1 grid-cols-4 [&>*]:border-b [&>*]:border-r [&>*]:border-black">
                <div className="col-span-2 min-w-0"><Slot label="원자재 업체명" value={card.materialVendor} onChange={(materialVendor) => patch({ materialVendor })} labelClass="w-[96px] px-1.5" /></div>
                <div className="min-w-0"><Slot compact label="순번" value={card.seqNo} onChange={(seqNo) => patch({ seqNo })} /></div>
                <div className="min-w-0 !border-r-0"><Slot compact label="롤수" value={card.rollCount} onChange={(rollCount) => {
                  // 같은 수입검사에서 나온 다른 이력카드도 롤수를 같이 바꾼다 (성적서는 서버가 바꾼다).
                  const source = card.sourceIncomingId
                  setCards((current) => current.map((item) => (item.id === card.id || (source && item.sourceIncomingId === source) ? { ...item, rollCount, updatedAt: new Date().toISOString() } : item)))
                }} /></div>
                <div className="min-w-0 !border-b-0"><Slot compact label="분리 NO" value={card.splitNo ?? ''} onChange={(splitNo) => patch({ splitNo })} /></div>
                <div className="min-w-0 !border-b-0"><WeightSlot label="전체 무게" value={card.quantity} onChange={(quantity) => patch({ quantity })} /></div>
                <div className="min-w-0 !border-b-0"><WeightSlot label="해당 롤 무게" value={card.rollWeight} defaultUnit={splitWeight(card.quantity).unit || 'Kg'} onChange={(rollWeight) => patch({ rollWeight })} /></div>
                <div className="min-w-0 !border-b-0 !border-r-0"><WeightSlot label="도금 후" value={card.platedQuantity} defaultUnit={splitWeight(card.rollWeight).unit || splitWeight(card.quantity).unit || 'Kg'} onChange={(platedQuantity) => patch({ platedQuantity })} /></div>
              </div>
            </div>
          </div>
          <Section
            title="마스킹"
            note="이음매 n=30cm (1Reel) · Ac=0"
            judge={<JudgeMark value={card.maskJudge} onChange={(maskJudge) => patch({ maskJudge })} />}
            extra={<WorkDate value={card.maskDate} onChange={(maskDate) => patch({ maskDate })} />}
          >
            <PlatedCells items={maskItems} onChange={(next) => judged('maskJudge')({ maskItems: next })} />
            <div className="grid grid-cols-3 divide-x divide-black border-t border-black">
              <Slot label="히팅온도" unit="℃" value={card.maskHeat ?? ''} onChange={(maskHeat) => judged('maskJudge')({ maskHeat })} />
              <Slot label="작업속도" value={card.maskSpeed ?? ''} onChange={(maskSpeed) => judged('maskJudge')({ maskSpeed })} />
              <Slot label="압착압력" value={card.maskPressure ?? ''} onChange={(maskPressure) => judged('maskJudge')({ maskPressure })} labelClass="w-[80px] px-2" />
            </div>
            <div className="grid grid-cols-2 divide-x divide-black border-t border-black">
              <OkNgSlot label="TAPE 절단부 잔여물 확인" labelClass="w-auto" value={card.maskTape ?? ''} onChange={(maskTape) => judged('maskJudge')({ maskTape })} />
              <OkNgSlot label="칼날 마모 상태" labelClass="w-auto" value={card.maskWear ?? ''} onChange={(maskWear) => judged('maskJudge')({ maskWear })} />
            </div>
          </Section>

          <Section
            title="도금 후"
            note="이음매 n=30cm (1Reel) · Ac=0"
            judge={<JudgeMark value={card.platedJudge} onChange={(platedJudge) => patch({ platedJudge })} />}
            extra={<WorkDate value={card.platedDate} onChange={(platedDate) => patch({ platedDate })} />}
          >
            <PlatedCells items={platedItems} onChange={(next) => judged('platedJudge')({ platedItems: next })} />
          </Section>

          <div className="grid grid-cols-3 divide-x divide-black overflow-hidden  border border-black">
            <PlatingColumn title="Ni 공정" note="초/종물 · 이음매 50cm 제외 · Ac=0" judge={<JudgeMark value={card.niJudge} onChange={(niJudge) => patch({ niJudge })} />} extra={<WorkDate value={card.niDate} onChange={(niDate) => patch({ niDate })} />}>
              <SpecField value={card.niSpec} onChange={(niSpec) => patch({ niSpec })} />
              <MiniField label="초물" unit="μm" value={card.niFirst} onChange={(niFirst) => judged('niJudge')({ niFirst })} />
              <MiniField label="종물" unit="μm" value={card.niLast} onChange={(niLast) => judged('niJudge')({ niLast })} />
              <div className="border-t border-black"><OkNgSlot label="TAPE 잔여물" value={card.niTape ?? ''} onChange={(niTape) => judged('niJudge')({ niTape })} /></div>
              <div className="border-t border-black"><OkNgSlot label="밀착검사" value={card.niStrip ?? ''} onChange={(niStrip) => judged('niJudge')({ niStrip })} /></div>
            </PlatingColumn>
            <PlatingColumn title="Au 공정" note="초/종물 · 이음매 50cm 제외 · Ac=0" judge={<JudgeMark value={card.auJudge} onChange={(auJudge) => patch({ auJudge })} />} extra={<WorkDate value={card.auDate} onChange={(auDate) => patch({ auDate })} />}>
              <SpecField value={card.auSpec} onChange={(auSpec) => patch({ auSpec })} />
              <MiniField label="초물" unit="μm" value={card.auFirst} onChange={(auFirst) => judged('auJudge')({ auFirst })} />
              <MiniField label="종물" unit="μm" value={card.auLast} onChange={(auLast) => judged('auJudge')({ auLast })} />
              <div className="border-t border-black"><OkNgSlot label="TAPE 잔여물" value={card.auTape ?? ''} onChange={(auTape) => judged('auJudge')({ auTape })} /></div>
              <div className="border-t border-black"><OkNgSlot label="밀착검사" value={card.auStrip ?? ''} onChange={(auStrip) => judged('auJudge')({ auStrip })} /></div>
            </PlatingColumn>
            <PlatingColumn title="Sn 공정" note="초/종물 · 이음매 50cm 제외 · Ac=0" judge={<JudgeMark value={card.snJudge} onChange={(snJudge) => patch({ snJudge })} />} extra={<WorkDate value={card.snDate} onChange={(snDate) => patch({ snDate })} />}>
              <SpecField value={card.snSpec} onChange={(snSpec) => patch({ snSpec })} />
              <MiniField label="초물" unit="μm" value={card.snFirst} onChange={(snFirst) => judged('snJudge')({ snFirst })} />
              <MiniField label="종물" unit="μm" value={card.snLast} onChange={(snLast) => judged('snJudge')({ snLast })} />
              <div className="border-t border-black"><OkNgSlot label="TAPE 잔여물" value={card.snTape ?? ''} onChange={(snTape) => judged('snJudge')({ snTape })} /></div>
              <div className="border-t border-black"><OkNgSlot label="밀착검사" value={card.snStrip ?? ''} onChange={(snStrip) => judged('snJudge')({ snStrip })} /></div>
            </PlatingColumn>
          </div>

          <Section
            title="출하검사"
            note="이음매 50cm 제외 · Ac=0"
            judge={<JudgeMark value={card.shipJudge} onChange={(shipJudge) => patch({ shipJudge })} />}
            extra={<WorkDate value={card.shipDate} onChange={(shipDate) => patch({ shipDate })} />}
          >
            <div className="grid grid-cols-3 divide-x divide-black border-b border-black">
              <Slot label="Ni두께" unit="μm" value={card.niThickness} onChange={(niThickness) => judged('shipJudge')({ niThickness })} />
              <Slot label="Au두께" unit="μm" value={card.auThickness} onChange={(auThickness) => judged('shipJudge')({ auThickness })} />
              <Slot label="Sn두께" unit="μm" value={card.snThickness} onChange={(snThickness) => judged('shipJudge')({ snThickness })} />
            </div>
            <div className="grid grid-cols-3 divide-x divide-black">
              <OkNgSlot label="밀착" value={card.adhesion} onChange={(adhesion) => judged('shipJudge')({ adhesion })} />
              <OkNgSlot label="납땜성" value={card.solder} onChange={(solder) => judged('shipJudge')({ solder })} />
              <OkNgSlot label="염수" value={card.salt} onChange={(salt) => judged('shipJudge')({ salt })} />
            </div>
          </Section>

          <footer className="mt-auto flex items-center justify-between px-0.5 text-[12px] text-black">
            <span>QEP-400-01 (Rev.0)</span>
            <span>A4 (210×297)</span>
          </footer>
        </article>
      </div>
        ) : (
          <div className="flex min-h-64 flex-1 items-center justify-center rounded-xl border border-dashed border-black text-[15px] text-slate-400">
            수입검사 성적서에서 'LOT 이력카드로 이어쓰기'를 눌러 이력카드를 엽니다
          </div>
        )}
      </div>
      <ConfirmDeleteDialog
        open={pendingDelete != null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null) }}
        title="이력카드 삭제"
        onConfirm={() => { if (pendingDelete) removeCard(pendingDelete.id) }}
      >
        {pendingDelete ? `${cardName(pendingDelete, siblings.findIndex((item) => item.id === pendingDelete.id))} 이력카드를 삭제합니다. 되돌릴 수 없습니다.` : '이 이력카드를 삭제합니다.'}
      </ConfirmDeleteDialog>
      <BulkSaveDialog open={bulkQueue.length > 0} noun="이력카드" total={bulkTotal} done={bulkTotal - bulkQueue.length} current={card?.lotNo} />
    </div>
  )
}
