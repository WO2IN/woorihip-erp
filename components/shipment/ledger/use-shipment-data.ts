'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useDataChanged } from '@/lib/data-events'
import type { Floor3WorkLog } from '@/lib/floor3-work-log'
import type { ProcessCheckRecord, ProcessTemplate } from '@/lib/process-checklist'
import type { DocumentMetadata } from '@/lib/types'

/** 재고 관리 화면이 쓰는 목록들을 한 번에 불러온다. 다른 화면에서 데이터가 바뀌면 자동으로 다시 불러온다. */
export function useShipmentData() {
  const [documents, setDocuments] = useState<DocumentMetadata[]>([])
  const [inventory, setInventory] = useState<DocumentMetadata[]>([])
  const [workLogs, setWorkLogs] = useState<Floor3WorkLog[]>([])
  const [processChecks, setProcessChecks] = useState<ProcessCheckRecord[]>([])
  const [processTemplates, setProcessTemplates] = useState<ProcessTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)
    else setLoading(true)
    try {
      const [docRes, invRes, checkRes, templateRes, workRes] = await Promise.all([
        fetch('/api/documents', { cache: 'no-store' }),
        fetch('/api/inventory', { cache: 'no-store' }),
        fetch('/api/process-checks', { cache: 'no-store' }),
        fetch('/api/process-templates', { cache: 'no-store' }),
        fetch('/api/floor3-work-logs', { cache: 'no-store' }),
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

  return { documents, setDocuments, inventory, workLogs, processChecks, processTemplates, loading, refreshing, load }
}
