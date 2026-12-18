'use client'

import { Fragment, useState, useEffect } from 'react'
import { Plus, Trash2, Loader2, Search, X, Pencil } from 'lucide-react'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { notifyDataChanged } from '@/lib/data-events'
import { getSession, JSON_HEADERS } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { searchText } from '@/lib/product-name'
import { normalizeSpecification, SPECIFICATION_GROUPS, specificationGroup } from '@/lib/specification'
import { getFirstChosung } from '@/lib/korean'
import { MATERIAL_GROUPS, materialGroup } from '@/lib/material-group'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

interface ConfigManagerProps {
  configName: string
  label: string
  /** 가나다순 초성 묶음. 끄면 등록순 그대로 */
  initials?: boolean
}

function authHeadersOrThrow(): HeadersInit {
  const session = getSession()
  if (!session) {
    throw new Error('로그인이 필요합니다.')
  }
  return JSON_HEADERS
}

function Highlight({ text, keyword }: { text: string; keyword: string }) {
  const at = keyword ? text.toLowerCase().indexOf(keyword) : -1
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-sm bg-amber-200/70 text-foreground dark:bg-amber-400/30">{text.slice(at, at + keyword.length)}</mark>
      {text.slice(at + keyword.length)}
    </>
  )
}

export function ConfigManager({
  configName,
  label,
  initials = false
}: ConfigManagerProps) {

  const [items, setItems] = useState<string[]>([])
  const [newItem, setNewItem] = useState('')
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')

  const [deletingItem, setDeletingItem] = useState<string | null>(null)
  const [forceDeleteTarget, setForceDeleteTarget] = useState<string | null>(null)
  const [usage, setUsage] = useState<{ label: string; count: number }[]>([])

  const canRename = getSession()?.role === 'admin'
  // 업체명 수정. count 는 확인 단계에서 바뀔 기록 수
  const [editing, setEditing] = useState<{ from: string; to: string; count: number | null } | null>(null)
  const [renaming, setRenaming] = useState(false)

  const handleRename = async () => {
    if (!editing) return
    const { from, count } = editing
    const to = editing.to.trim()
    const preview = count === null
    setRenaming(true)
    try {
      const res = await fetch('/api/config', {
        method: 'PATCH',
        headers: authHeadersOrThrow(),
        body: JSON.stringify({ name: configName, value: from, newValue: to, preview })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      if (preview) {
        setEditing({ from, to: data.value, count: data.count })
        return
      }
      setItems(data.data)
      setEditing(null)
      notifyDataChanged('all')
      toast.success(`"${from}" → "${to}" 로 바꿨습니다. (기록 ${data.count}건)`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : '수정에 실패했습니다.')
    } finally {
      setRenaming(false)
    }
  }

  const loadItems = async () => {
    setLoading(true)

    const res = await fetch(`/api/config?name=${configName}`)
    const data = await res.json()

    setItems(data.data || [])
    setLoading(false)
  }

  useEffect(() => {
    loadItems()
  }, [configName])

  const handleAdd = async () => {
    const trimmed = newItem.trim()
    if (!trimmed) return
    setAdding(true)

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: authHeadersOrThrow(),
        body: JSON.stringify({
          name: configName,
          value: trimmed
        })
      })

      const data = await res.json()

      if (!res.ok)
        throw new Error(data.error)

      setItems(data.data)
      setNewItem('')
      setQuery('')
      notifyDataChanged('config')

      // 서버가 표기를 다듬었을 수 있으므로 저장된 값을 알려 준다
      toast.success(`"${data.data[0] ?? trimmed}"이(가) 추가되었습니다.`)
      if (configName === 'specifications' && !normalizeSpecification(trimmed))
        toast.warning('도금사양 형식을 알 수 없어 입력한 그대로 저장했습니다. 예: Ni 1~3 / Sn 4~10')

    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : '추가에 실패했습니다.'
      )
    } finally {
      setAdding(false)
    }
  }

  const handleDelete = async (value: string) => {
    setDeletingItem(value)

    try {
      const res = await fetch('/api/config', {
        method: 'DELETE',
        headers: authHeadersOrThrow(),
        body: JSON.stringify({
          name: configName,
          value
        })
      })

      const data = await res.json()

      if (res.status === 409 && data.used === true) {
        setUsage(data.usage ?? [])
        setForceDeleteTarget(value)
        return
      }
      if (!res.ok)
        throw new Error(data.error)
      setItems(data.data)
      notifyDataChanged('config')
      toast.success(`"${value}"이(가) 삭제되었습니다.`)

    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : '삭제에 실패했습니다.'
      )

    } finally {
      setDeletingItem(null)
    }
  }

  const handleForceDelete = async () => {
    if (!forceDeleteTarget)
      return
    const value = forceDeleteTarget
    setDeletingItem(value)

    try {
      const res = await fetch('/api/config', {
        method: 'DELETE',
        headers: authHeadersOrThrow(),
        body: JSON.stringify({
          name: configName,
          value,
          force: true
        })
      })
      const data = await res.json()
      if (!res.ok)
        throw new Error(data.error)
      setItems(data.data)
      notifyDataChanged('config')
      toast.success(`"${value}"이(가) 삭제되었습니다.`)
      setForceDeleteTarget(null)
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : '삭제에 실패했습니다.'
      )
    } finally {
      setDeletingItem(null)
    }
  }

  const forceDeleting = Boolean(
    forceDeleteTarget && deletingItem === forceDeleteTarget,
  )

  const keyword = searchText(query.trim())
  const indexed = items.map((value, index) => ({ value, index }))
  const filtered = indexed.filter(({ value }) => !keyword || searchText(value).includes(keyword))
  // 숫자·영문으로 시작하는 이름은 초성이 없어 뒤에 따로 모은다
  const isKorean = (name: string) => /^[ㄱ-ㅎ가-힣]/.test(name)
  // 재질은 원자재 종류, 도금사양은 금속 조합으로 묶는다
  const grouping = configName === 'materials'
    ? { of: materialGroup, order: MATERIAL_GROUPS }
    : configName === 'specifications'
      ? { of: specificationGroup, order: SPECIFICATION_GROUPS }
      : null
  const byName = (a: { value: string }, b: { value: string }) => a.value.localeCompare(b.value, 'ko', { numeric: true })
  const visible = grouping
    ? [...filtered].sort((a, b) => grouping.order.indexOf(grouping.of(a.value)) - grouping.order.indexOf(grouping.of(b.value)) || byName(a, b))
    : initials
      ? [...filtered].sort((a, b) => Number(!isKorean(a.value)) - Number(!isKorean(b.value)) || byName(a, b))
      : filtered
  // 묶음 제목: 첫 글자의 초성 (겹자음은 홑자음에 합친다)
  const head = (name: string) => {
    if (grouping) return grouping.of(name)
    if (!isKorean(name)) return '숫자·영문'
    const first = getFirstChosung(name)
    return ({ ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ' } as Record<string, string>)[first] ?? first
  }
  const duplicate = Boolean(newItem.trim()) && items.includes(newItem.trim())

  return (
    <>
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* 검색칸 하나로 검색과 추가를 함께 한다 */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={e => {
              setQuery(e.target.value)
              setNewItem(e.target.value)
            }}
            onKeyDown={e => {
              // 검색 결과가 하나도 없을 때만 Enter 로 추가한다 (일부만 치고 누른 Enter 로 잘못 추가되지 않게)
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && !loading && visible.length === 0)
                void handleAdd()
            }}
            placeholder={`${label} 검색 또는 새 ${label} 입력`}
            className="h-11 pl-10 pr-9 text-[15px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(''); setNewItem('') }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="검색어 지우기"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <Button onClick={() => void handleAdd()} disabled={adding || !newItem.trim() || duplicate} className="h-11 gap-1 px-4">
          {adding ? <Loader2 className="h-4 w-4 animate-spin"/> : <Plus className="h-4 w-4"/>}
          추가
        </Button>
      </div>

      <p className="shrink-0 px-1 text-xs text-muted-foreground">
        {keyword ? <>검색 결과 <b className="text-foreground">{visible.length}</b>개 / </> : null}
        전체 <b className="text-foreground">{items.length}</b>개
      </p>

      <div className="min-h-40 flex-1 overflow-y-auto rounded-xl border bg-muted/50 p-3 shadow-inner [scrollbar-width:thin]">
        {loading ? (
          <div className="flex h-32 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground"/>
          </div>
        ) : visible.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            {keyword ? `"${query.trim()}" 검색 결과가 없습니다. Enter 나 추가 버튼으로 새로 등록할 수 있습니다.` : '등록된 항목이 없습니다.'}
          </div>
        ) : (
          <div className="space-y-1.5">
            {visible.map(({ value }, i) => (
              <Fragment key={value}>
                {(grouping || initials) && (i === 0 || head(visible[i - 1].value) !== head(value)) && (
                  <p className="flex items-center gap-2 pt-2 first:pt-0 after:h-px after:flex-1 after:bg-border">
                    <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-600 px-1.5 text-[13px] font-bold text-white dark:bg-slate-300 dark:text-slate-900">{head(value)}</span>
                  </p>
                )}
                <div
                  className={cn(
                    'group flex items-center gap-1 rounded-xl border border-l-4 border-l-blue-500 bg-card px-4 py-2 shadow-xs transition-shadow hover:shadow-md',
                    deletingItem === value && 'opacity-50'
                  )}
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-bold" title={value}>
                    <Highlight text={value} keyword={keyword} />
                  </span>
                  {canRename && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => setEditing({ from: value, to: value, count: null })}
                      aria-label={`${value} 수정`}
                      title="수정"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => void handleDelete(value)}
                    disabled={deletingItem === value}
                    aria-label={`${value} 삭제`}
                    title="삭제"
                  >
                    {deletingItem === value
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin"/>
                      : <Trash2 className="h-3.5 w-3.5"/>}
                  </Button>
                </div>
              </Fragment>
            ))}
          </div>
        )}
      </div>
    </div>

    <Dialog open={!!editing} onOpenChange={(open) => { if (!open && !renaming) setEditing(null) }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{label} 수정</DialogTitle>
        </DialogHeader>
        {editing && (
          <div className="space-y-3">
            <Input
              value={editing.to}
              onChange={e => setEditing({ from: editing.from, to: e.target.value, count: null })}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && editing.count === null && editing.to.trim() && editing.to.trim() !== editing.from)
                  void handleRename()
              }}
              aria-label={`새 ${label}`}
              className="h-11"
            />
            {editing.count !== null && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                <p><b>{editing.from}</b> → <b>{editing.to}</b></p>
                <p className="mt-1">문서·재고·점검 등 기록 <b>{editing.count.toLocaleString()}건</b>의 값이 함께 바뀝니다. 이미 만든 PDF 안의 글자와 파일명은 그대로입니다.</p>
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditing(null)} disabled={renaming}>취소</Button>
          <Button onClick={() => void handleRename()} disabled={renaming || !editing?.to.trim() || editing.to.trim() === editing.from}>
            {renaming ? <Loader2 className="h-4 w-4 animate-spin" /> : editing?.count === null ? '다음' : '모두 변경'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog
      open={!!forceDeleteTarget}
      onOpenChange={(open) => {
        if (!open && !forceDeleting) setForceDeleteTarget(null)
      }}
    >
      <AlertDialogContent className="data-[size=default]:sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-xl">사용 중인 항목 삭제</AlertDialogTitle>
          <AlertDialogDescription
            render={<div />}
            className="w-full space-y-3 text-left text-base text-muted-foreground"
          >
            <p className="text-lg font-bold text-foreground">{forceDeleteTarget}</p>
            <p>아래 기록에서 사용 중입니다. 목록에서 제거하시겠습니까?</p>
            {usage.length > 0 && (
              <ul className="divide-y divide-border rounded-lg border bg-muted/40 px-4">
                {usage.map(item => (
                  <li key={item.label} className="flex items-center justify-between py-2">
                    <span>{item.label}</span>
                    <b className="tabular-nums text-foreground">{item.count.toLocaleString()}건</b>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-sm">
              이미 등록된 기록의 값은 그대로 남고, 선택 목록에서만 제거됩니다.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={forceDeleting}>취소</AlertDialogCancel>
          <AlertDialogAction
            disabled={forceDeleting}
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={(event) => {
              event.preventBaseUIHandler()
              void handleForceDelete()
            }}
          >
            {forceDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              '삭제'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  )
}
