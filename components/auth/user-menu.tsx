'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,  
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ChevronRight, ClipboardList, Layers, LogOut, User, ShieldCheck, Eye, Pencil, PenLine, Trash2, Upload, Globe, Wrench, X } from 'lucide-react'
import { SessionUser, RoleChoice } from '@/lib/types'

const ROLE_LABEL: Record<RoleChoice, string> = {
  system: 'System',
  guest: '게스트',
  viewer: '일반',
  editor: '담당자',
  admin: '관리자',
}

const ROLE_ICON: Record<RoleChoice, React.ReactNode> = {
  system: <Wrench className="w-3 h-3" />,
  guest: <Globe className="w-3 h-3" />,
  viewer: <Eye className="w-3 h-3" />,
  editor: <Pencil className="w-3 h-3" />,
  admin: <ShieldCheck className="w-3 h-3" />,
}

const ROLE_COLOR: Record<RoleChoice, string> = {
  system: 'text-violet-500',
  guest: 'text-emerald-500',
  viewer: 'text-muted-foreground',
  editor: 'text-blue-500',
  admin: 'text-amber-500',
}

export function UserMenu() {
  const { user, logout, replaceUser } = useAuth()
  const router = useRouter()
  const [accountOpen, setAccountOpen] = useState(false)
  if (!user) return null

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex shrink-0 items-center gap-2 h-8 px-1.5 sm:px-2.5 text-sm font-medium hover:bg-muted rounded-lg outline-none"
        aria-label="사용자 메뉴"
      >
        <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
          <User className="w-3.5 h-3.5 text-primary" />
        </div>

        <span className="hidden sm:block max-w-[100px] truncate text-foreground">
          {user.displayName}
        </span>

        <span
          className={`hidden sm:flex items-center gap-0.5 text-[11px] font-medium ${ROLE_COLOR[user.isSystem ? 'system' : user.role]}`}
        >
          {ROLE_ICON[user.isSystem ? 'system' : user.role]}
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-semibold text-foreground truncate">
                {user.displayName}
              </p>

              <p className={`text-xs flex items-center gap-1 ${ROLE_COLOR[user.isSystem ? 'system' : user.role]}`}>
                {ROLE_ICON[user.isSystem ? 'system' : user.role]}
                {ROLE_LABEL[user.isSystem ? 'system' : user.role]}
              </p>
            </div>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          {user.role !== 'guest' && (
            <>
            <DropdownMenuItem onClick={() => setAccountOpen(true)} className="cursor-pointer gap-2">
              <User className="w-4 h-4" />
              내 정보
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push('/approvals')} className="cursor-pointer gap-2">
              <ClipboardList className="w-4 h-4" />
              결재 현황
            </DropdownMenuItem>
            </>
          )}

          <DropdownMenuItem
            onClick={logout}
            className="text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer gap-2"
          >
            <LogOut className="w-4 h-4" />
            로그아웃
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
    <AccountDialog user={user} open={accountOpen} onOpenChange={setAccountOpen} onSaved={replaceUser} />
    </>
  )
}

function AccountDialog({ user, open, onOpenChange, onSaved }: { user: SessionUser; open: boolean; onOpenChange: (open: boolean) => void; onSaved: (user: SessionUser) => void }) {
  const [savedPreview, setSavedPreview] = useState<string | null>(null)
  const [pickedPreview, setPickedPreview] = useState<string | null>(null)
  const [picked, setPicked] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    let objectUrl = ''
    fetch('/api/auth/signature', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok || cancelled) return
        objectUrl = URL.createObjectURL(await response.blob())
        if (!cancelled) setSavedPreview(objectUrl)
      })
      .catch(() => {})
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      setSavedPreview(null)
      setEditing(false)
      setPicked(null)
      setPickedPreview((current) => {
        if (current) URL.revokeObjectURL(current)
        return null
      })
    }
  }, [open])

  const preview = pickedPreview || savedPreview
  const facts = [
    { label: '아이디', value: user.username, icon: User },
    { label: '권한', value: ROLE_LABEL[user.isSystem ? 'system' : user.role], icon: ShieldCheck },
    { label: '담당 층', value: user.floor ? `${user.floor}층` : '전체', icon: Layers },
  ]

  const save = async () => {
    if (!picked) return
    setSaving(true)
    try {
      const body = new FormData()
      body.append('file', picked)
      const response = await fetch('/api/auth/signature', { method: 'PUT', body })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.user) {
        toast.error(result?.error || '서명을 저장하지 못했습니다.')
        return
      }
      onSaved(result.user)
      setPicked(null)
      setPickedPreview((current) => {
        if (current) URL.revokeObjectURL(current)
        return null
      })
      const saved = await fetch('/api/auth/signature', { cache: 'no-store' })
      if (saved.ok) {
        const url = URL.createObjectURL(await saved.blob())
        setSavedPreview((current) => {
          if (current) URL.revokeObjectURL(current)
          return url
        })
      }
      setEditing(false)
      toast.success('서명을 저장했습니다. 흰 배경은 지우고 결재칸 크기에 맞춥니다.')
    } catch {
      toast.error('서명을 저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      const response = await fetch('/api/auth/signature', { method: 'DELETE' })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.user) {
        toast.error(result?.error || '서명을 지우지 못했습니다.')
        return
      }
      onSaved(result.user)
      setSavedPreview(null)
      setPicked(null)
      setPickedPreview((current) => {
        if (current) URL.revokeObjectURL(current)
        return null
      })
      toast.success('서명을 지웠습니다.')
    } catch {
      toast.error('서명을 지우지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const pick = (file: File | null) => {
    setPicked(file)
    setPickedPreview((current) => {
      if (current) URL.revokeObjectURL(current)
      return file ? URL.createObjectURL(file) : null
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="max-h-[92dvh] gap-0 overflow-y-auto overflow-x-hidden bg-[linear-gradient(115deg,#c3c9d1_0%,#eef1f4_32%,#cfd5dc_55%,#f4f6f8_78%,#bcc3cc_100%)] p-0 text-[#0f1b33] ring-black/15 sm:max-w-[560px]">
        {/* 명함: 왼쪽 위 로고, 왼쪽 아래 이름, 오른쪽 아래 계정 정보. 서명 줄을 누르면 따로 창이 뜬다. */}
        <div className="flex min-h-80 flex-col justify-between gap-8 p-7">
          <div className="flex items-start justify-between">
            <Image src="/new-logo.png" alt="WOORI" width={1621} height={970} className="-ml-3 -mt-3 h-20 w-auto object-contain" />
            <DialogTitle className="sr-only">내 정보</DialogTitle>
            <DialogClose aria-label="닫기" className="-mr-4 -mt-4 flex size-10 items-center justify-center rounded-lg text-slate-700 outline-none transition-colors hover:bg-black/10 hover:text-black focus-visible:ring-2 focus-visible:ring-[#0b4fd0]">
              <X className="size-4" />
            </DialogClose>
          </div>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 border-l-4 border-[#ff8a1c] pl-3">
              <DialogDescription className="text-sm font-medium text-slate-700">{user.department || '부서 미지정'}</DialogDescription>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="truncate text-3xl font-bold leading-tight">{user.displayName}</span>
                {user.jobTitle && <span className="shrink-0 text-lg font-medium text-slate-700">{user.jobTitle}</span>}
              </p>
            </div>
            <div className="w-full shrink-0 sm:w-48">
              <dl className="space-y-1.5 text-sm">
                {facts.map(({ label, value, icon: Icon }) => (
                  <div key={label} className="flex items-center gap-2">
                    <dt className="flex w-20 shrink-0 items-center gap-1.5 text-slate-600"><Icon className="size-3.5 text-[#0b4fd0]" />{label}</dt>
                    <dd className="min-w-0 truncate font-semibold" title={value}>{value}</dd>
                  </div>
                ))}
                <div className="flex items-center gap-2">
                  <dt className="flex w-20 shrink-0 items-center gap-1.5 text-slate-600"><PenLine className="size-3.5 text-[#0b4fd0]" />서명</dt>
                  <dd>
                    <button type="button" title={user.hasSignature ? '서명 바꾸기' : '서명 올리기'} onClick={() => setEditing(true)}
                      className="-mx-1.5 -my-1 flex items-center gap-0.5 rounded-md px-1.5 py-1 font-semibold text-[#0b4fd0] outline-none transition-colors hover:bg-black/10 focus-visible:bg-black/10">
                      {user.hasSignature ? '등록됨' : '미등록'}
                      <ChevronRight className="size-4" />
                    </button>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* 서명 수정 창 (닫으면 고르던 그림은 버린다) */}
        <Dialog open={editing} onOpenChange={(next) => { setEditing(next); if (!next) pick(null) }}>
          <DialogContent className="gap-4 p-5 sm:max-w-md">
            <div>
              <DialogTitle className="text-base font-bold">결재 서명</DialogTitle>
              <DialogDescription className="mt-1.5">결재칸에 들어가는 서명입니다.</DialogDescription>
            </div>
            {/* 서류의 서명란: 밑줄 위에 서명을 놓는다. 서명이 검은색이라 종이는 희게 둔다. */}
            <div className="flex h-44 flex-col rounded-lg border bg-white px-5 pb-3 text-slate-500">
              <div className="flex min-h-0 flex-1 items-end justify-center border-b border-slate-400">
                {preview
                  ? <img src={preview} alt={`${user.displayName} 서명`} className="max-h-32 max-w-[90%] object-contain" />
                  : <p className="pb-12 text-sm">아직 서명이 없습니다.</p>}
              </div>
              <p className="mt-2 truncate text-center text-xs">{picked ? `${picked.name} (저장 전)` : [user.displayName, user.jobTitle].filter(Boolean).join(' ')}</p>
            </div>
            <div className="flex justify-end gap-2">
              {picked ? (
                <>
                  <Button type="button" variant="outline" className="h-10" onClick={() => pick(null)} disabled={saving}>취소</Button>
                  <Button type="button" className="h-10" onClick={save} disabled={saving}>{saving ? '저장 중' : '서명 저장'}</Button>
                </>
              ) : (
                <>
                  {savedPreview && <Button type="button" variant="ghost" className="h-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={remove} disabled={saving}><Trash2 className="size-4" />서명 삭제</Button>}
                  <label className="relative flex h-10 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors focus-within:ring-2 focus-within:ring-ring/50 hover:bg-primary/90">
                    <Upload className="size-4" />
                    {savedPreview ? '서명 바꾸기' : '서명 올리기'}
                    <input
                      key={savedPreview ? 'saved' : 'empty'}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="absolute inset-0 cursor-pointer opacity-0"
                      onChange={(event) => pick(event.target.files?.[0] ?? null)}
                    />
                  </label>
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}
