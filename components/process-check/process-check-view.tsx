'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ClipboardCheck, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { canOperateFloor, homeFloor } from '@/lib/access'
import { Button } from '@/components/ui/button'
import { BAND_BUTTON, BAND_BUTTON_PRIMARY, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/components/auth/auth-context'
import { useSecretToggle } from '@/hooks/use-secret-toggle'
import { JSON_HEADERS } from '@/lib/auth-client'
import { useDataChanged } from '@/lib/data-events'
import { cn } from '@/lib/utils'
import { FloatingHeaderBar } from '@/components/shared/floating-header-bar'
import {
  ProcessCheckRecord,
  ProcessFloor,
  ProcessLineId,
  ProcessTemplate,
  recordFloor,
  recordLineId,
} from '@/lib/process-checklist'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Screen, hubHref, lineModel } from './model'
import { TemplateEditor } from './template-editor'
import { RecordForm } from './record-views'
import { LineBoard } from './line-board'

export function ProcessCheckView() {
  const router = useRouter()
  const { user } = useAuth()
  const [secretReveal] = useSecretToggle()
  const home = homeFloor(user)
  const [floor, setFloor] = useState<ProcessFloor>(home ?? 1)
  const editable = canOperateFloor(user, floor)
  const [lineId, setLineId] = useState<ProcessLineId | null>(null)
  const [screen, setScreen] = useState<Screen>('board')
  const [records, setRecords] = useState<ProcessCheckRecord[]>([])
  const [templates, setTemplates] = useState<ProcessTemplate[]>([])
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [viewing, setViewing] = useState<ProcessCheckRecord | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const openedFromQuery = useRef(false)

  useEffect(() => {
    if (openedFromQuery.current || loading) return
    const params = new URLSearchParams(window.location.search)
    const requestedLine = params.get('line')
    const requestedFloor = Number(params.get('floor'))
    const hasFloor = requestedFloor === 1 || requestedFloor === 2 || requestedFloor === 3
    const wantsCreate = params.get('create') === '1'
    if (wantsCreate && !user) return
    openedFromQuery.current = true
    const queryFloor = hasFloor ? requestedFloor as ProcessFloor : null
    if (queryFloor) setFloor(queryFloor)
    if (wantsCreate && queryFloor && canOperateFloor(user, queryFloor)) {
      setEditingTemplateId(null)
      setScreen('template')
      return
    }
    const model = requestedLine ? lineModel(requestedLine, templates) : null
    if (!requestedLine || !model) {
      router.replace(hubHref(queryFloor))
      return
    }
    const template = templates.find((item) => item.id === requestedLine)
    setFloor(queryFloor ?? template?.floor ?? home ?? 1)
    setLineId(requestedLine)
    setScreen('board')
  }, [loading, templates, user, router, home])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/process-checks', {
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('기록을 불러오지 못했습니다.')
      const result = await response.json()
      setRecords(result.data || [])
      const templatesResponse = await fetch('/api/process-templates', {
        cache: 'no-store',
      })
      if (templatesResponse.ok) {
        const templatesResult = await templatesResponse.json()
        setTemplates(templatesResult.data || [])
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '기록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])
  useDataChanged(() => void load(), [load])

  const line = lineId ? lineModel(lineId, templates) : null
  const lineRecords = line
    ? records.filter((record) => recordFloor(record) === floor && recordLineId(record) === line.id)
    : []
  const goHub = () => router.push(hubHref(floor))

  const removeTemplate = async (id: string) => {
    if (!(await confirmModal({ title: '이 점검표를 삭제할까요?', description: '이미 저장된 기록은 목록에서 빠집니다.', confirmLabel: '삭제', destructive: true }))) return
    try {
      const response = await fetch('/api/process-templates', {
        method: 'DELETE',
        headers: JSON_HEADERS,
        body: JSON.stringify({ id }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '삭제에 실패했습니다.')
      toast.success('점검표를 삭제했습니다.')
      if (lineId === id) {
        goHub()
        return
      }
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제에 실패했습니다.')
    }
  }

  const remove = async (id: string) => {
    if (!(await confirmModal({ title: '이 공정 점검 기록을 삭제할까요?', confirmLabel: '삭제', destructive: true }))) return
    try {
      const response = await fetch('/api/process-checks', {
        method: 'DELETE',
        headers: JSON_HEADERS,
        body: JSON.stringify({ id }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '삭제에 실패했습니다.')
      toast.success('기록을 삭제했습니다.')
      if (viewing?.id === id) setViewing(null)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제에 실패했습니다.')
    }
  }

  const goBack = () => {
    setViewing(null)
    setEditingId(null)
    if (screen === 'form') {
      setScreen('board')
      return
    }
    if (screen === 'template' && editingTemplateId) {
      setEditingTemplateId(null)
      setScreen('board')
      return
    }
    goHub()
  }
  const startRecord = () => {
    setEditingId(null)
    setViewing(null)
    setScreen('form')
  }
  const readonlyNote = user?.role === 'viewer'
    ? '일반 계정은 점검 기록을 보기만 할 수 있습니다.'
    : home != null && !editable
      ? `${floor}층은 조회만 가능합니다. 기록과 점검표 수정은 ${home}층에서만 할 수 있습니다.`
      : ''

  return (
    <main className={PAGE_SHELL}>
      <PageHeader
        tone="amber"
        icon={ClipboardCheck}
        eyebrow="PROCESS CHECK · 공정 점검"
        title={screen === 'template' && !editingTemplateId ? '새 점검표' : line?.name ?? '공정 점검'}
        description={
          <>
            {screen === 'board' && line && `${floor}층 · ${line.company ? `${line.company} · ` : ''}${line.department || '부서 미지정'} · ${line.inspector || '점검자 미지정'} · 항목 ${line.fields.length}개${editable ? '' : ' · 조회만 가능'}`}
            {screen === 'form' && (editingId ? '점검 기록을 수정합니다.' : '새 점검 기록을 작성합니다.')}
            {screen === 'template' && (editingTemplateId ? '점검 항목을 수정합니다.' : `${floor}층에 새 점검표와 항목을 만듭니다.`)}
          </>
        }
        leading={
          <Button variant="outline" size="icon" className={cn('size-10 shrink-0', BAND_BUTTON_PRIMARY)} aria-label="뒤로" onClick={goBack}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
        }
        actions={screen === 'board' && line ? (
          <>
            <Button variant="outline" size="icon" className={BAND_BUTTON} aria-label="새로고침" title="새로고침" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
            </Button>
            {editable && line.custom && (
              <Button
                variant="outline"
                className={BAND_BUTTON}
                onClick={() => {
                  setEditingTemplateId(line.id)
                  setScreen('template')
                }}
              >
                <Pencil className="h-4 w-4 sm:mr-1.5" /> <span className="hidden sm:inline">항목 수정</span>
              </Button>
            )}
            {editable && user?.role === 'admin' && (
              <Button variant="outline" className={BAND_BUTTON} aria-label="점검표 삭제" onClick={() => void removeTemplate(line.id)}>
                <Trash2 className="h-4 w-4 sm:mr-1.5" /> <span className="hidden sm:inline">점검표 삭제</span>
              </Button>
            )}
            {editable && (
              <Button className={cn(BAND_BUTTON_PRIMARY, 'hidden md:inline-flex')} onClick={startRecord}>
                <Plus className="mr-1.5 h-4 w-4" /> 기록하기
              </Button>
            )}
          </>
        ) : undefined}
      />
      <FloatingHeaderBar
        left={
          <Button variant="outline" size="icon" className={cn('size-10 shrink-0 shadow-lg', BAND_BUTTON_PRIMARY)} aria-label="뒤로" onClick={goBack}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
        }
      />

      {readonlyNote && screen === 'board' && (
        <p className="rounded-xl border border-dashed bg-muted/30 px-4 py-2.5 text-sm text-muted-foreground">{readonlyNote}</p>
      )}

      {screen === 'template' && (
        <TemplateEditor
          floor={floor}
          template={templates.find((item) => item.id === editingTemplateId) ?? null}
          onDone={(id) => {
            setEditingTemplateId(null)
            if (!id) {
              goHub()
              return
            }
            setLineId(id)
            setScreen('board')
            router.replace(`/process-check?floor=${floor}&line=${encodeURIComponent(id)}`)
            void load()
          }}
        />
      )}

      {screen !== 'template' && !line && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-24 rounded-2xl" />)}
          </div>
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      )}

      {screen === 'form' && line && (
        <RecordForm
          floor={floor}
          line={line}
          editable={editable}
          secretReveal={secretReveal}
          editing={lineRecords.find((record) => record.id === editingId) ?? null}
          onCancel={() => {
            setEditingId(null)
            setScreen('board')
          }}
          onDone={() => {
            setEditingId(null)
            setScreen('board')
            void load()
          }}
        />
      )}

      {screen === 'board' && line && (
        <LineBoard
          loading={loading}
          line={line}
          records={lineRecords}
          editable={editable}
          secretReveal={secretReveal}
          viewing={viewing}
          onCreate={startRecord}
          onView={setViewing}
          onEdit={(record) => {
            setEditingId(record.id)
            setViewing(null)
            setScreen('form')
          }}
          onDelete={remove}
        />
      )}
    </main>
  )
}
