'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { JSON_HEADERS } from '@/lib/auth-client'
import { CUSTOMER_NC_DEFECT_TYPES } from '@/lib/non-conformity'
import { WORK_DEFECT_TYPES } from '@/lib/work-defect'

const LISTS = {
  nc: { config: 'defect-types', base: CUSTOMER_NC_DEFECT_TYPES as readonly string[], used: '부적합' },
  work: { config: 'work-defect-types', base: WORK_DEFECT_TYPES as readonly string[], used: '작업일보' },
}

/**
 * 불량유형 고르기. 없는 유형은 입력해서 추가하고, 필요 없는 유형은 × 로 뺀다.
 * 부적합(nc)과 작업일보(work)는 목록이 따로다. 추가한 유형은 설정 '…defect-types', 뺀 기본 유형은 '…-hidden' 에 남긴다.
 */
export function DefectTypeSelect({ value, onChange, appearance, className = 'h-8', list = 'nc', multiple }: { value: string; onChange: (value: string) => void; appearance?: 'form'; className?: string; list?: keyof typeof LISTS; multiple?: boolean }) {
  const { config, base, used } = LISTS[list]
  const [added, setAdded] = useState<string[]>([])
  const [hidden, setHidden] = useState<string[]>([])
  useEffect(() => {
    let stop = false
    const load = (name: string, set: (list: string[]) => void) => fetch(`/api/config?name=${name}`, { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => { if (!stop && Array.isArray(body?.data)) set(body.data) })
      .catch(() => undefined)
    void load(config, setAdded)
    void load(`${config}-hidden`, setHidden)
    return () => { stop = true }
  }, [config])
  // 뺀 기본 유형을 다시 입력해 추가하면 added 에 들어와 도로 보인다.
  const shownBase = base.filter((type) => !hidden.includes(type) && !added.includes(type))
  const options = [...shownBase, ...added]

  async function send(method: 'POST' | 'DELETE', name: string, type: string) {
    const response = await fetch('/api/config', { method, headers: JSON_HEADERS, body: JSON.stringify({ name, value: type }) })
    const body = await response.json().catch(() => null)
    if (!response.ok || !Array.isArray(body?.data)) throw new Error(body?.error ?? '삭제하지 못했습니다.')
    return body.data as string[]
  }

  async function remove(type: string) {
    const ok = await confirmModal({ title: `"${type}"을(를) 목록에서 삭제할까요?`, description: `이미 이 유형으로 등록한 ${used}의 내용은 바뀌지 않습니다.`, confirmLabel: '삭제', destructive: true })
    if (!ok) return
    try {
      if (added.includes(type)) setAdded(await send('DELETE', config, type))
      if (base.includes(type)) setHidden(await send('POST', `${config}-hidden`, type))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제하지 못했습니다.')
    }
  }

  return (
    <SearchableCombobox
      appearance={appearance}
      multiple={multiple}
      configName={config}
      className={className}
      options={options}
      listAll
      value={value}
      onChange={onChange}
      onOptionsChange={setAdded}
      canDelete={() => true}
      onDelete={(type) => void remove(type)}
      placeholder="선택"
    />
  )
}
