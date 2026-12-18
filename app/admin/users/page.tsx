'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { ShieldAlert } from 'lucide-react'
import { Plus, Trash2, Edit, Eye, EyeOff, Pencil, RefreshCw, UserRound, UserCheck, ArrowUpDown, KeyRound, PenLine, Info, Check, RotateCw, ImageIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BAND_BUTTON, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { JSON_HEADERS } from '@/lib/auth-client'
import { RoleChoice } from '@/lib/types'
import { cn } from '@/lib/utils'
import { isUserOnline } from '@/lib/user-presence'
import { UserRow, formatJoinDateLong, DISPLAY_NAME_MAX, UserSortKey, UserSortDir, USER_SORT_OPTIONS, USER_SORT_LABEL, preferredSortDir, compareUsersForSort } from '@/app/admin/users/model'
import { JobTitleLabel, JobTitleSelect, DepartmentSelect, FloorSelect, RoleSelect, RoleBadge, UserAvatar, PresenceBadge, AccountStatusBadge } from '@/app/admin/users/fields'
import { FilterSelect } from '@/components/shared/list-filters'

export default function AdminUsersPage() {
  const { user } = useAuth()
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [userSort, setUserSort] = useState<UserSortKey>('presence')
  const [userSortDir, setUserSortDir] = useState<UserSortDir>('desc')

  // Create dialog
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    username: '',
    displayName: '',
    jobTitle: '',
    password: '',
    role: 'viewer' as RoleChoice,
    floor: '',
    department: '',
  })
  const [creating, setCreating] = useState(false)

  // Edit dialog
  const [editTarget, setEditTarget] = useState<UserRow | null>(null)
  const [editForm, setEditForm] = useState({
    displayName: '',
    jobTitle: '',
    role: 'viewer' as RoleChoice,
    password: '',
    floor: '',
    department: '',
  })
  const [departments, setDepartments] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null)
  const [signaturePickedPreview, setSignaturePickedPreview] = useState<string | null>(null)
  const [signatureFile, setSignatureFile] = useState<File | null>(null)
  const [signatureLoading, setSignatureLoading] = useState(false)
  const [signatureSaving, setSignatureSaving] = useState(false)
  const [showEditPassword, setShowEditPassword] = useState(false)
  const [showCreatePassword, setShowCreatePassword] = useState(false)

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/users', {
        cache: 'no-store',
      })
  
      if (!res.ok) {
        const data = await res.json()
        toast.error(data.error || '사용자 목록을 불러올 수 없습니다.')
        return
      }
  
      const data = await res.json()
      setUsers(data.data || [])
  
    } catch (error) {
      console.error('loadUsers error:', error)
      toast.error('서버와 연결할 수 없습니다.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadUsers() }, [loadUsers])

  useEffect(() => {
    fetch('/api/organization', { cache: 'no-store' })
      .then((res) => res.json())
      .then(({ data }) => {
        const list: { name?: unknown }[] = data?.departments ?? []
        setDepartments(list.map((item) => String(item.name ?? '').trim()).filter(Boolean))
      })
      .catch(() => toast.error('부서 목록을 불러올 수 없습니다.'))
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => { loadUsers() }, 30_000)
    return () => window.clearInterval(id)
  }, [loadUsers])

  useEffect(() => {
    if (!editTarget) {
      setSignaturePreview(null)
      setSignatureFile(null)
      setSignaturePickedPreview((current) => {
        if (current) URL.revokeObjectURL(current)
        return null
      })
      return
    }
    let objectUrl: string | null = null
    setSignatureLoading(true)
    setSignaturePreview(null)
    setSignatureFile(null)
    setSignaturePickedPreview((current) => {
      if (current) URL.revokeObjectURL(current)
      return null
    })
    fetch(`/api/auth/signature?userId=${encodeURIComponent(editTarget.id)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return
        const blob = await res.blob()
        if (!blob.size) return
        objectUrl = URL.createObjectURL(blob)
        setSignaturePreview(objectUrl)
      })
      .finally(() => setSignatureLoading(false))
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [editTarget])

  const refreshSignaturePreview = async (userId: string) => {
    const res = await fetch(`/api/auth/signature?userId=${encodeURIComponent(userId)}`, {
      cache: 'no-store',
    })
    setSignaturePreview((current) => {
      if (current) URL.revokeObjectURL(current)
      return null
    })
    if (!res.ok) return
    const blob = await res.blob()
    if (!blob.size) return
    setSignaturePreview(URL.createObjectURL(blob))
  }

  const pickSignatureFile = (file: File | null) => {
    setSignatureFile(file)
    setSignaturePickedPreview((current) => {
      if (current) URL.revokeObjectURL(current)
      return file ? URL.createObjectURL(file) : null
    })
  }

  const saveSignatureForEditTarget = async () => {
    if (!editTarget || !signatureFile) return
    setSignatureSaving(true)
    try {
      const body = new FormData()
      body.append('file', signatureFile)
      body.append('userId', editTarget.id)
      const res = await fetch('/api/auth/signature', { method: 'PUT', body })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || '서명 저장 실패')
      toast.success('서명을 저장했습니다.')
      setUsers(prev => prev.map(u => u.id === editTarget.id ? { ...u, hasSignature: true } : u))
      setEditTarget(prev => (prev ? { ...prev, hasSignature: true } : prev))
      setSignatureFile(null)
      setSignaturePickedPreview((current) => {
        if (current) URL.revokeObjectURL(current)
        return null
      })
      await refreshSignaturePreview(editTarget.id)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : '서명 저장 실패')
    } finally {
      setSignatureSaving(false)
    }
  }

  const removeSignatureForEditTarget = async () => {
    if (!editTarget) return
    setSignatureSaving(true)
    try {
      const res = await fetch(`/api/auth/signature?userId=${encodeURIComponent(editTarget.id)}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || '서명 삭제 실패')
      toast.success('서명을 삭제했습니다.')
      setUsers(prev => prev.map(u => u.id === editTarget.id ? { ...u, hasSignature: false } : u))
      setEditTarget(prev => (prev ? { ...prev, hasSignature: false } : prev))
      setSignaturePreview((current) => {
        if (current) URL.revokeObjectURL(current)
        return null
      })
      pickSignatureFile(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : '서명 삭제 실패')
    } finally {
      setSignatureSaving(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadUsers()
    setRefreshing(false)
  }

  const handleCreate = async () => {
    if (!createForm.username || !createForm.displayName || !createForm.password) {
      toast.error('모든 필드를 입력해주세요.')
      return
    }
    setCreating(true)
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(createForm),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast.success('사용자가 추가되었습니다.')
      setUsers(prev => [...prev, data.user])
      setCreateOpen(false)
      setCreateForm({ username: '', displayName: '', jobTitle: '', password: '', role: 'viewer', floor: '', department: '' })
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : '추가에 실패했습니다.')
    } finally {
      setCreating(false)
    }
  }

  const handleEdit = async () => {
    if (!editTarget) return
    setEditing(true)
    try {
      const body: Record<string, string> = {}
      if (editForm.displayName) body.displayName = editForm.displayName
      if (editForm.role) body.role = editForm.role
      if (editForm.password) body.password = editForm.password
      body.floor = editForm.floor
      body.jobTitle = editForm.jobTitle.trim()
      body.department = editForm.department

      const res = await fetch(`/api/users/${editTarget.id}`, {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast.success('사용자 정보가 수정되었습니다.')
      setUsers(prev => prev.map(u => u.id === editTarget.id ? { ...u, ...data.user } : u))
      setEditTarget(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : '수정에 실패했습니다.')
    } finally {
      setEditing(false)
    }
  }

  const handleApprove = async (target: UserRow) => {
    try {
      const res = await fetch(`/api/users/${target.id}`, {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify({ approve: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast.success(`${target.displayName} 계정을 승인했습니다.`)
      setUsers(prev => prev.map(u => u.id === target.id ? { ...u, status: undefined } : u))
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : '승인에 실패했습니다.')
    }
  }

  // System 계정의 이름·권한·비밀번호는 본인만 바꾼다.
  const editLocked = Boolean(editTarget?.isSystem && editTarget.id !== user?.id)
  const pendingCount = users.filter(u => u.status === 'pending').length
  const onlineCount = users.filter(u => u.status !== 'pending' && isUserOnline(u.lastSeenAt)).length
  const sortedUsers = useMemo(
    () => [...users].sort((a, b) => compareUsersForSort(a, b, userSort, userSortDir)),
    [users, userSort, userSortDir],
  )

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast.success('사용자가 삭제되었습니다.')
      setUsers(prev => prev.filter(u => u.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : '삭제에 실패했습니다.')
    } finally {
      setDeleting(false)
    }
  }

  const canManage = user?.role === 'admin'

  if (user && user.role !== 'admin' && user.role !== 'editor') {
    return (
      <div className="flex items-center justify-center h-[70vh]">
        <div className="text-center">
  
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-red-50 dark:bg-red-950/30 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7 text-red-500" />
          </div>
  
          <h1 className="text-2xl font-bold mb-2">
            접근 권한이 없습니다.
          </h1>
  
          <p className="text-muted-foreground">
            사용자 관리는 담당자 이상만 볼 수 있습니다.
          </p>
  
        </div>
      </div>
    )
  }

  return (
    <div className={cn(PAGE_SHELL, 'space-y-6')}>
      <PageHeader
        tone="orange"
        icon={UserRound}
        eyebrow="ORGANIZATION · 조직/사용자"
        title="사용자 관리"
        description={
          <>
            {canManage ? '계정을 추가하거나 권한을 변경합니다.' : '계정 목록을 조회합니다.'}
            {pendingCount > 0 && (
              <span className="ml-2 rounded-full bg-[oklch(0.74_0.16_62)] px-2 py-0.5 text-xs font-bold text-white">승인 대기 {pendingCount}명</span>
            )}
          </>
        }
        stat={{ label: '전체 사용자', value: users.length, unit: '명' }}
        actions={
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed ${BAND_BUTTON}`}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: '전체 계정', value: users.length, unit: '명' },
          { label: '접속 중', value: onlineCount, unit: '명', highlight: onlineCount > 0 },
          { label: '승인 대기', value: pendingCount, unit: '명', highlight: pendingCount > 0 },
        ].map((item) => (
          <div
            key={item.label}
            className={cn(
              'rounded-xl border bg-card px-4 py-3 shadow-sm',
              item.highlight && 'border-orange-200 dark:border-orange-900/50',
            )}
          >
            <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {loading ? '—' : item.value}
              <span className="ml-1 text-sm font-normal text-muted-foreground">{item.unit}</span>
            </p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/25 px-4 py-2.5 sm:px-5">
          <p className="text-xs text-muted-foreground">
            {loading ? '불러오는 중…' : `표시 ${sortedUsers.length}명`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <Button size="sm" className="h-8 gap-1.5 shadow-none" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              사용자 추가
            </Button>
          )}
          <div className="inline-flex overflow-hidden rounded-lg border border-input bg-background shadow-none">
            <FilterSelect
              compact
              label="목록 정렬 기준"
              className="h-8 gap-1 rounded-none border-0 px-2.5 text-xs shadow-none"
              value={userSort}
              options={[...USER_SORT_OPTIONS]}
              format={(key) => USER_SORT_LABEL[key as UserSortKey]}
              onChange={(next) => {
                const key = next as UserSortKey
                if (key !== userSort) setUserSortDir(preferredSortDir(key))
                setUserSort(key)
              }}
            />
            <button
              type="button"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center border-l border-input hover:bg-muted"
              aria-label={
                userSortDir === 'asc'
                  ? `${USER_SORT_LABEL[userSort]} 오름차순. 내림차순으로 바꾸기`
                  : `${USER_SORT_LABEL[userSort]} 내림차순. 오름차순으로 바꾸기`
              }
              onClick={() => setUserSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'))}
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          </div>
          </div>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-muted-foreground">
            <UserRound className="h-10 w-10 opacity-30" />
            <p className="text-sm">등록된 사용자가 없습니다.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {sortedUsers.map((u) => (
              <li
                key={u.id}
                className="grid grid-cols-1 gap-2 px-4 py-3 transition-colors hover:bg-muted/25 sm:grid-cols-[minmax(0,1fr)_5.75rem_auto] sm:items-center sm:gap-x-4 sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-3 sm:items-center">
                  <UserAvatar name={u.displayName} pending={u.status === 'pending'} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-0">
                        <span className="truncate text-base font-semibold text-foreground">{u.displayName}</span>
                        {u.jobTitle ? (
                          <>
                            <span className="mx-1.5 text-muted-foreground/50" aria-hidden>
                              ·
                            </span>
                            <JobTitleLabel title={u.jobTitle} className="shrink-0 text-sm font-semibold text-foreground/75" />
                          </>
                        ) : null}
                      </span>
                      <AccountStatusBadge pending={u.status === 'pending'} />
                      <PresenceBadge lastSeenAt={u.lastSeenAt} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {u.department && <>{u.department}<span className="mx-1.5 text-muted-foreground/50" aria-hidden>·</span></>}
                      <span className="font-mono">@{u.username}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center sm:justify-center">
                  <RoleBadge role={u.isSystem ? 'system' : u.role} />
                </div>

                {canManage && (
                  <div className="flex items-center justify-end gap-1">
                    {u.status === 'pending' && (
                      <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" onClick={() => handleApprove(u)}>
                        <UserCheck className="h-3.5 w-3.5" />
                        승인
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setEditTarget(u)
                        setEditForm({
                          displayName: u.displayName,
                          jobTitle: u.jobTitle ?? '',
                          role: u.isSystem ? 'system' : u.role,
                          password: '',
                          floor: u.floor ? String(u.floor) : '',
                          department: u.department ?? '',
                        })
                      }}
                      title="수정"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleteTarget(u)}
                      disabled={u.id === user?.id || u.isSystem}
                      title="삭제"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Create user dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open)
          if (!open) setShowCreatePassword(false)
        }}
      >
        <DialogContent className="flex max-h-[min(92dvh,880px)] max-w-xl flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
          <div className="flex shrink-0 items-start gap-3 px-6 pt-6 pb-1">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[oklch(0.55_0.19_258/0.12)] text-[oklch(0.48_0.19_258)] dark:bg-[oklch(0.55_0.19_258/0.2)] dark:text-[oklch(0.72_0.16_258)]">
              <Plus className="h-5 w-5" />
            </div>
            <DialogHeader className="min-w-0 flex-1 space-y-1 text-left">
              <DialogTitle className="text-lg font-semibold leading-tight">사용자 추가</DialogTitle>
              <p className="text-sm font-normal text-muted-foreground">새 계정을 만들고 권한·직급을 지정합니다.</p>
            </DialogHeader>
          </div>

          <div className="mx-6 mt-4 flex shrink-0 items-start gap-2.5 rounded-lg border border-[oklch(0.55_0.19_258/0.15)] bg-[oklch(0.55_0.19_258/0.06)] px-4 py-3 text-sm text-foreground dark:border-[oklch(0.55_0.19_258/0.25)] dark:bg-[oklch(0.55_0.19_258/0.1)]">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[oklch(0.48_0.19_258)] dark:text-[oklch(0.72_0.16_258)]" />
            <p className="text-muted-foreground">
              기본 권한은 <span className="font-medium text-foreground">일반</span>입니다.
              <br />
              관리자가 추가한 계정은 별도 승인 없이 바로 로그인할 수 있습니다.
            </p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="grid gap-5 px-6 py-5 pb-6">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="new-username" className="text-sm font-medium">
                    아이디 <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="new-username"
                    value={createForm.username}
                    onChange={(e) => setCreateForm((p) => ({ ...p, username: e.target.value }))}
                    placeholder="로그인에 사용할 아이디"
                    autoComplete="off"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="new-display" className="text-sm font-medium">
                    표시 이름 <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id="new-display"
                      value={createForm.displayName}
                      maxLength={DISPLAY_NAME_MAX}
                      className="pr-14"
                      onChange={(e) =>
                        setCreateForm((p) => ({
                          ...p,
                          displayName: e.target.value.slice(0, DISPLAY_NAME_MAX),
                        }))
                      }
                      placeholder="예: 홍길동"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums text-muted-foreground">
                      {createForm.displayName.length} / {DISPLAY_NAME_MAX}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="new-password" className="flex items-center gap-1.5 text-sm font-medium">
                  <KeyRound className="h-4 w-4 text-muted-foreground" />
                  초기 비밀번호 <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showCreatePassword ? 'text' : 'password'}
                    value={createForm.password}
                    className="pr-10"
                    onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="최소 8자 권장"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => setShowCreatePassword((v) => !v)}
                    aria-label={showCreatePassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                  >
                    {showCreatePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-2">
                  <Label className="text-sm font-medium">직급</Label>
                  <JobTitleSelect
                    value={createForm.jobTitle}
                    onChange={(jobTitle) => setCreateForm((p) => ({ ...p, jobTitle }))}
                  />
                </div>
                <div className="grid gap-2">
                  <Label className="text-sm font-medium">부서</Label>
                  <DepartmentSelect
                    value={createForm.department}
                    departments={departments}
                    onChange={(department) => setCreateForm((p) => ({ ...p, department }))}
                  />
                </div>
                <div className="grid gap-2">
                  <Label className="text-sm font-medium">층 지정</Label>
                  <FloorSelect
                    value={createForm.floor}
                    onChange={(floor) => setCreateForm((p) => ({ ...p, floor }))}
                  />
                </div>
                <div className="grid gap-2 sm:col-span-3">
                  <Label className="text-sm font-medium">권한</Label>
                  <RoleSelect
                    value={createForm.role}
                    triggerDetail
                    onChange={(role) => setCreateForm((p) => ({ ...p, role }))}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/30 px-6 py-4 pb-6 sm:flex-row sm:justify-end">
            <Button variant="outline" className="min-w-[5rem] bg-background" onClick={() => setCreateOpen(false)}>
              취소
            </Button>
            <Button
              className="min-w-[5rem] gap-1.5 bg-[oklch(0.52_0.19_258)] hover:bg-[oklch(0.46_0.19_258)]"
              onClick={handleCreate}
              disabled={creating}
            >
              <Check className="h-4 w-4" />
              {creating ? '추가 중…' : '추가'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit user dialog */}
      <Dialog
        open={!!editTarget}
        onOpenChange={(v) => {
          if (!v) {
            setEditTarget(null)
            setShowEditPassword(false)
          }
        }}
      >
        <DialogContent className="flex max-h-[min(92dvh,880px)] max-w-xl flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
          <div className="flex shrink-0 items-start gap-3 px-6 pt-6 pb-1">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[oklch(0.55_0.19_258/0.12)] text-[oklch(0.48_0.19_258)] dark:bg-[oklch(0.55_0.19_258/0.2)] dark:text-[oklch(0.72_0.16_258)]">
              <Pencil className="h-5 w-5" />
            </div>
            <DialogHeader className="min-w-0 flex-1 space-y-1 text-left">
              <DialogTitle className="text-lg font-semibold leading-tight">사용자 수정</DialogTitle>
              <p className="text-sm font-normal text-muted-foreground">{editLocked ? 'System 계정의 이름·권한·비밀번호는 본인만 바꿀 수 있습니다.' : '사용자 정보를 수정할 수 있습니다.'}</p>
            </DialogHeader>
          </div>

          {editTarget && (
            <div className="mx-6 mt-4 flex shrink-0 items-center gap-2.5 rounded-lg border border-[oklch(0.55_0.19_258/0.15)] bg-[oklch(0.55_0.19_258/0.06)] px-4 py-3 text-sm text-foreground dark:border-[oklch(0.55_0.19_258/0.25)] dark:bg-[oklch(0.55_0.19_258/0.1)]">
              <UserRound className="h-5 w-5 shrink-0 text-[oklch(0.48_0.19_258)] dark:text-[oklch(0.72_0.16_258)]" />
              <span>
                <span className="font-medium">{editTarget.displayName}</span>
                {' · '}
                가입일: {formatJoinDateLong(editTarget.createdAt)}
              </span>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="grid gap-5 px-6 py-5 pb-6">
            <div className="grid gap-2">
              <Label htmlFor="edit-display" className="text-sm font-medium">
                표시 이름 <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="edit-display"
                  disabled={editLocked}
                  value={editForm.displayName}
                  maxLength={DISPLAY_NAME_MAX}
                  className="pr-14"
                  onChange={(e) => setEditForm((p) => ({ ...p, displayName: e.target.value.slice(0, DISPLAY_NAME_MAX) }))}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums text-muted-foreground">
                  {editForm.displayName.length} / {DISPLAY_NAME_MAX}
                </span>
              </div>
            </div>

            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
              <div className="grid gap-2">
                <Label className="text-sm font-medium">직급</Label>
                <JobTitleSelect
                  value={editForm.jobTitle}
                  onChange={(jobTitle) => setEditForm((p) => ({ ...p, jobTitle }))}
                />
              </div>
              <div className="grid gap-2">
                <Label className="text-sm font-medium">부서</Label>
                <DepartmentSelect
                  value={editForm.department}
                  departments={departments}
                  onChange={(department) => setEditForm((p) => ({ ...p, department }))}
                />
              </div>
              <div className="grid gap-2">
                <Label className="text-sm font-medium">층 지정</Label>
                <FloorSelect
                  value={editForm.floor}
                  onChange={(floor) => setEditForm((p) => ({ ...p, floor }))}
                />
              </div>
              <div className="grid gap-2">
                <Label className="text-sm font-medium">권한</Label>
                {editLocked ? (
                  <p className="flex h-9 items-center rounded-lg border border-input bg-muted/40 px-2.5 text-sm text-muted-foreground">System</p>
                ) : (
                  <RoleSelect
                    value={editForm.role}
                    onChange={(role) => setEditForm((p) => ({ ...p, role }))}
                  />
                )}
              </div>
            </div>

            <div className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="mb-3 flex items-center gap-1.5 text-sm font-medium">
                <PenLine className="h-4 w-4 text-[oklch(0.48_0.19_258)]" />
                결재 서명
                <button
                  type="button"
                  className="ml-0.5 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="4M·결재 문서에 사용할 서명입니다. 관리자가 대신 등록할 수 있습니다."
                  aria-label="결재 서명 안내"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="relative flex min-h-[140px] items-center justify-center rounded-lg border bg-background p-4">
                {signatureLoading ? (
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                ) : signaturePickedPreview || signaturePreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={signaturePickedPreview || signaturePreview || ''}
                    alt="서명 미리보기"
                    className="max-h-32 max-w-full object-contain"
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">등록된 서명이 없습니다.</p>
                )}
                {editTarget && !signatureLoading && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-2 top-2 h-8 w-8 text-muted-foreground hover:text-foreground"
                    title="서명 미리보기 새로고침"
                    disabled={signatureSaving}
                    onClick={() => void refreshSignaturePreview(editTarget.id)}
                  >
                    <RotateCw className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <label className="relative inline-flex h-9 cursor-pointer items-center gap-1.5 overflow-hidden rounded-md bg-[oklch(0.52_0.19_258)] px-3 text-sm font-medium text-white hover:bg-[oklch(0.46_0.19_258)] dark:bg-[oklch(0.55_0.19_258)] dark:hover:bg-[oklch(0.5_0.19_258)]">
                  <PenLine className="h-4 w-4" />
                  파일 선택
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    className="absolute inset-0 cursor-pointer opacity-0"
                    onChange={(e) => pickSignatureFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5 bg-background"
                  disabled={!signatureFile || signatureSaving}
                  onClick={saveSignatureForEditTarget}
                >
                  <ImageIcon className="h-4 w-4 text-muted-foreground" />
                  {signatureSaving ? '저장 중…' : '서명 저장'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5 bg-background text-muted-foreground hover:text-destructive"
                  disabled={signatureSaving || (!editTarget?.hasSignature && !signaturePreview && !signaturePickedPreview)}
                  onClick={removeSignatureForEditTarget}
                >
                  <Trash2 className="h-4 w-4" />
                  서명 삭제
                </Button>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-pw" className="flex items-center gap-1.5 text-sm font-medium">
                <KeyRound className="h-4 w-4 text-muted-foreground" />
                새 비밀번호
              </Label>
              <div className="relative">
                <Input
                  id="edit-pw"
                  disabled={editLocked}
                  type={showEditPassword ? 'text' : 'password'}
                  value={editForm.password}
                  className="pr-10"
                  onChange={(e) => setEditForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="변경할 때만 입력해주세요"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => setShowEditPassword((v) => !v)}
                  aria-label={showEditPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                >
                  {showEditPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/30 px-6 py-4 pb-6 sm:flex-row sm:justify-end">
            <Button variant="outline" className="min-w-[5rem] bg-background" onClick={() => setEditTarget(null)}>
              취소
            </Button>
            <Button className="min-w-[5rem] gap-1.5 bg-[oklch(0.52_0.19_258)] hover:bg-[oklch(0.46_0.19_258)]" onClick={handleEdit} disabled={editing}>
              <Check className="h-4 w-4" />
              {editing ? '저장 중…' : '저장'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <ConfirmDeleteDialog open={!!deleteTarget} onOpenChange={v => !v && setDeleteTarget(null)} title="사용자 삭제" onConfirm={handleDelete} pending={deleting}>
        <strong>{deleteTarget?.displayName}</strong> ({deleteTarget?.username}) 계정을 삭제하시겠습니까?
        <br />이 작업은 되돌릴 수 없습니다.
      </ConfirmDeleteDialog>
    </div>
  )
}
