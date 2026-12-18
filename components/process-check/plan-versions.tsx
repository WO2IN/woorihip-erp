'use client'

import { useEffect, useState } from 'react'
import { Pencil, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { confirmModal } from '@/components/shared/confirm-modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { JSON_HEADERS } from '@/lib/auth-client'
import type { PlanDoc, PlanVersion } from '@/lib/process-plan'

const URL = '/api/process-layout/versions'

/** 저장한 도면: 지금 도면에 이름을 붙여 남기고, 남겨 둔 도면을 다시 불러온다. */
export function PlanVersions({ areaId, doc, onLoad, loadLabel = '불러오기' }: { areaId: string; doc: PlanDoc; onLoad: (version: PlanVersion) => void; loadLabel?: string }) {
  const [versions, setVersions] = useState<PlanVersion[] | null>(null)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  /** 이름을 고치는 중인 것 */
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)

  useEffect(() => {
    fetch(`${URL}?areaId=${areaId}`, { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => null)
        if (!response.ok) throw new Error(body?.error || '저장한 도면을 불러오지 못했습니다.')
        setVersions(body.data)
      })
      .catch((error) => { setVersions([]); toast.error(error instanceof Error ? error.message : '저장한 도면을 불러오지 못했습니다.') })
  }, [areaId])

  // 이름을 비우면 '버전 N' (이미 있는 번호 다음)
  const nextName = `버전 ${Math.max(0, ...(versions ?? []).map((row) => Number(row.name.match(/^버전 (\d+)$/)?.[1] ?? 0))) + 1}`

  async function request(method: 'POST' | 'PATCH' | 'DELETE', payload: object) {
    const response = await fetch(URL, { method, headers: JSON_HEADERS, body: JSON.stringify(payload) })
    const body = await response.json().catch(() => null)
    if (!response.ok) throw new Error(body?.error || '저장하지 못했습니다.')
    return body
  }

  async function keep() {
    setSaving(true)
    try {
      const body = await request('POST', { areaId, name: name.trim() || nextName, doc })
      setVersions((current) => [body.data as PlanVersion, ...(current ?? [])])
      setName('')
      toast.success(`‘${body.data.name}’으로 저장했습니다.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '보관하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  async function rename(version: PlanVersion) {
    const next = renaming?.name.trim()
    setRenaming(null)
    if (!next || next === version.name) return
    try {
      const body = await request('PATCH', { id: version.id, name: next })
      setVersions((current) => (current ?? []).map((row) => (row.id === version.id ? body.data as PlanVersion : row)))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '이름을 바꾸지 못했습니다.')
    }
  }

  async function overwrite(version: PlanVersion) {
    if (!(await confirmModal({ title: `‘${version.name}’에 덮어쓸까요?`, description: '지금 화면의 도면으로 바뀝니다. 보관해 둔 이전 내용은 되돌릴 수 없습니다.', confirmLabel: '덮어쓰기', destructive: true }))) return
    try {
      const body = await request('PATCH', { id: version.id, doc })
      setVersions((current) => (current ?? []).map((row) => (row.id === version.id ? body.data as PlanVersion : row)))
      toast.success(`‘${version.name}’에 덮어썼습니다.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '덮어쓰지 못했습니다.')
    }
  }

  async function remove(version: PlanVersion) {
    if (!(await confirmModal({ title: `‘${version.name}’을(를) 지울까요?`, description: '저장한 도면에서 지우면 되돌릴 수 없습니다.', confirmLabel: '삭제', destructive: true }))) return
    try {
      await request('DELETE', { id: version.id })
      setVersions((current) => (current ?? []).filter((row) => row.id !== version.id))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '지우지 못했습니다.')
    }
  }

  return (
    <div className="flex max-h-[30rem] flex-col text-foreground">
      <div className="space-y-2 border-b p-3">
        <p className="text-sm font-extrabold">저장한 도면</p>
        <div className="flex gap-1.5">
          <Input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} placeholder={nextName} className="h-8 text-sm" />
          <Button type="button" size="sm" className="h-8 shrink-0" disabled={saving || versions === null} onClick={() => void keep()}>지금 도면 보관</Button>
        </div>
      </div>
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
        {versions === null ? (
          <li className="px-3 py-6 text-center text-xs text-muted-foreground">불러오는 중…</li>
        ) : versions.length === 0 ? (
          <li className="px-3 py-6 text-center text-xs text-muted-foreground">저장한 도면이 없습니다.</li>
        ) : versions.map((version) => (
          <li key={version.id} className="flex items-center gap-2 px-3 py-2">
            <div className="min-w-0 flex-1">
              {renaming?.id === version.id ? (
                <Input
                  autoFocus
                  value={renaming.name}
                  maxLength={40}
                  aria-label="저장한 도면 이름"
                  className="h-7 text-sm"
                  onChange={(event) => setRenaming({ id: version.id, name: event.target.value })}
                  onBlur={() => void rename(version)}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return
                    if (event.key === 'Enter') event.currentTarget.blur()
                    if (event.key === 'Escape') { event.stopPropagation(); setRenaming(null) }
                  }}
                />
              ) : (
                <p className="truncate text-sm font-semibold">{version.name}</p>
              )}
              <p className="truncate text-[11px] text-muted-foreground">{new Date(version.savedAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })} · {version.savedBy}</p>
            </div>
            <Button type="button" variant="outline" size="sm" className="h-7" onClick={() => onLoad(version)}>{loadLabel}</Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`${version.name}에 덮어쓰기`} title="지금 도면으로 덮어쓰기" className="text-muted-foreground" onClick={() => void overwrite(version)}><Save className="h-3.5 w-3.5" /></Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`${version.name} 이름 수정`} title="이름 수정" className="text-muted-foreground" onClick={() => setRenaming({ id: version.id, name: version.name })}><Pencil className="h-3.5 w-3.5" /></Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`${version.name} 삭제`} className="text-muted-foreground hover:text-destructive" onClick={() => void remove(version)}><Trash2 className="h-3.5 w-3.5" /></Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
