'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { JSON_HEADERS } from '@/lib/auth-client'
import { loadState, type DocKey, type IatfState } from '@/lib/iatf/model'

export type MainView = 'dash' | 'audits' | 'audit' | 'report' | 'db' | 'set'
export type AuditTab = 'info' | 'target' | 'eval' | 'pa' | 'find' | 'docs'
export type DbTab = 'proc' | 'cl' | 'mx'
export type ViewState = { view: MainView; aid: string | null; tab: AuditTab; doc: DocKey; carIdx: number | null; year: number | null; dbTab: DbTab; dbQ: string }

const VIEW_KEY = 'woori_internal_audit_v1_v'
const DEFAULT_VIEW: ViewState = { view: 'dash', aid: null, tab: 'info', doc: 'plan', carIdx: null, year: null, dbTab: 'proc', dbQ: '' }

type SaveStatus = { state: 'idle' | 'saving' | 'saved' | 'error'; at?: string }

type IatfContext = {
  S: IatfState
  /** 상태를 고치고(선택) 화면을 다시 그린 뒤 저장한다. now 면 바로 저장 */
  commit: (mutate?: (S: IatfState) => void, now?: boolean) => void
  /** 화면은 그대로 두고 저장만 (서식 노란 칸 입력처럼 화면이 이미 바뀐 경우) */
  touch: (now?: boolean) => void
  V: ViewState
  go: (patch: Partial<ViewState>) => void
  confirm: (message: string, onOk: () => void) => void
  saveStatus: SaveStatus
}

const Ctx = createContext<IatfContext | null>(null)

export function useIatf() {
  const value = useContext(Ctx)
  if (!value) throw new Error('IatfProvider 안에서만 쓸 수 있습니다.')
  return value
}

export function IatfProvider({ children }: { children: ReactNode }) {
  const stateRef = useRef<IatfState | null>(null)
  const [, setVersion] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [V, setV] = useState<ViewState>(DEFAULT_VIEW)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ state: 'idle' })
  const [pendingConfirm, setPendingConfirm] = useState<{ message: string; onOk: () => void } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const queue = useRef<Promise<void>>(Promise.resolve())

  const save = useCallback((now?: boolean) => {
    window.clearTimeout(timer.current)
    const run = () => {
      const body = JSON.stringify(stateRef.current)
      setSaveStatus({ state: 'saving' })
      queue.current = queue.current.then(async () => {
        const response = await fetch('/api/quality/iatf/state', { method: 'PUT', headers: JSON_HEADERS, body }).catch(() => null)
        if (response?.ok) {
          const d = new Date()
          setSaveStatus({ state: 'saved', at: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` })
        } else {
          setSaveStatus({ state: 'error' })
          const result = await response?.json().catch(() => ({}))
          toast.error(result?.error || '내부심사 데이터를 저장하지 못했습니다.')
        }
      })
    }
    if (now) run()
    else timer.current = window.setTimeout(run, 400)
  }, [])

  useEffect(() => {
    let stop = false
    fetch('/api/quality/iatf/state', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body.error || '내부심사 데이터를 불러오지 못했습니다.')
        return body.data
      })
      .then((data) => {
        if (stop) return
        const fresh = !data || !data.s26
        stateRef.current = loadState(data)
        // 처음 열 때 만든 시드·예시 데이터는 바로 저장해 둔다.
        if (fresh) save(true)
        try {
          const saved = JSON.parse(window.localStorage.getItem(VIEW_KEY) || 'null')
          if (saved) setV({ ...DEFAULT_VIEW, ...saved, carIdx: null })
        } catch { /* 저장된 화면 위치가 없으면 대시보드 */ }
        setVersion((value) => value + 1)
      })
      .catch((error: Error) => { if (!stop) setLoadError(error.message) })
    return () => { stop = true }
  }, [save])

  const commit = useCallback((mutate?: (S: IatfState) => void, now?: boolean) => {
    if (!stateRef.current) return
    mutate?.(stateRef.current)
    setVersion((value) => value + 1)
    save(now)
  }, [save])
  const touch = useCallback((now?: boolean) => save(now), [save])

  const go = useCallback((patch: Partial<ViewState>) => {
    setV((current) => {
      const next = { ...current, ...patch }
      try { window.localStorage.setItem(VIEW_KEY, JSON.stringify(next)) } catch { /* 저장 못 해도 화면은 바뀐다 */ }
      return next
    })
  }, [])

  const confirm = useCallback((message: string, onOk: () => void) => setPendingConfirm({ message, onOk }), [])

  // Ctrl+S : 바로 저장
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault()
        save(true)
        toast.success('저장되었습니다')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save])

  // 상태는 제자리에서 고치므로 다시 그릴 때마다 새 값으로 내려보낸다.
  const S = stateRef.current
  const value: IatfContext | null = S ? { S, commit, touch, V, go, confirm, saveStatus } : null

  if (loadError) return <p className="py-20 text-center text-sm text-red-600">{loadError}</p>
  if (!value) return <p className="py-20 text-center text-sm text-muted-foreground">내부심사 데이터를 불러오는 중…</p>
  return (
    <Ctx.Provider value={value}>
      {children}
      <ConfirmDeleteDialog
        open={pendingConfirm != null}
        onOpenChange={(open) => { if (!open) setPendingConfirm(null) }}
        title="확인"
        onConfirm={() => { pendingConfirm?.onOk(); setPendingConfirm(null) }}
      >
        {pendingConfirm?.message}
      </ConfirmDeleteDialog>
    </Ctx.Provider>
  )
}
