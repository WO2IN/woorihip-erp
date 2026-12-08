'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Filter, Plus, RotateCcw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { JSON_HEADERS } from '@/lib/auth-client'
import { allocateNextQualificationCertNo, createQualificationLedgerRowDraft, filterQualificationLedger, mergeQualificationLedgerDepartments, QUALIFICATION_LEDGER_NAMES, sortQualificationLedger, summarizeQualificationLedger, updateQualificationLedgerRow, type QualificationLedgerRow } from '@/lib/qualification-ledger'
import { JOB_TITLES_MENU } from '@/lib/user-job-titles'
import { cn } from '@/lib/utils'
import { LEDGER_ALL, LedgerFilters, LEDGER_STATUS_OPTIONS, withSelectedFilterOption, defaultLedgerFilters, ledgerYearOptions, countLedgerActiveFilters, LedgerRegisterForm, QualificationLedgerSaveRow, LedgerEditForm, emptyLedgerRegisterForm, ledgerEditFormFromRow } from './model'
import { QualificationLedgerRowFormFields } from './row-form'
import { LedgerInsetField, QualificationLedgerSummary } from './summary'
import { QualificationLedgerList, QualificationLedgerSidebar } from './ledger-list'

export function QualificationLedgerTab() {
  const { user } = useAuth()
  const canManage = user?.role === 'admin'
  const [filters, setFilters] = useState<LedgerFilters>(() => defaultLedgerFilters())
  const [rows, setRows] = useState<QualificationLedgerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [registerForm, setRegisterForm] = useState<LedgerRegisterForm>(() => emptyLedgerRegisterForm())
  const [editOpen, setEditOpen] = useState(false)
  const [editingRow, setEditingRow] = useState<QualificationLedgerRow | null>(null)
  const [editForm, setEditForm] = useState<LedgerEditForm>(() => ({
    ...emptyLedgerRegisterForm(),
    certNo: '',
    cancelDate: '',
    cancelReason: '',
  }))
  const [organizationDepartments, setOrganizationDepartments] = useState<string[]>(() =>
    mergeQualificationLedgerDepartments([]),
  )
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeCount = useMemo(() => countLedgerActiveFilters(filters), [filters])
  const years = useMemo(() => ledgerYearOptions(), [])

  const ledgerDepartmentOptions = useMemo(
    () => mergeQualificationLedgerDepartments(organizationDepartments),
    [organizationDepartments],
  )
  const departmentOptions = useMemo(
    () => withSelectedFilterOption(ledgerDepartmentOptions, filters.department),
    [ledgerDepartmentOptions, filters.department],
  )
  const jobTitleOptions = useMemo(
    () => withSelectedFilterOption([...JOB_TITLES_MENU], filters.rank),
    [filters.rank],
  )
  useEffect(() => {
    if (
      filters.qualification !== LEDGER_ALL &&
      !(QUALIFICATION_LEDGER_NAMES as readonly string[]).includes(filters.qualification)
    ) {
      setFilters((prev) => ({ ...prev, qualification: LEDGER_ALL }))
    }
  }, [filters.qualification])

  useEffect(() => {
    fetch('/api/organization', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        const list = Array.isArray(result.data?.departments) ? result.data.departments : []
        const names = list
          .map((department: { name?: string }) => (typeof department.name === 'string' ? department.name.trim() : ''))
          .filter(Boolean)
          .sort((a: string, b: string) => a.localeCompare(b, 'ko'))
        setOrganizationDepartments(mergeQualificationLedgerDepartments(names))
      })
      .catch(() => setOrganizationDepartments(mergeQualificationLedgerDepartments([])))
  }, [])

  useEffect(() => {
    fetch('/api/quality/qualifications', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        if (Array.isArray(result.data)) setRows(result.data)
        else setRows([])
      })
      .catch(() => toast.error('자격인증 대장을 불러오지 못했습니다.'))
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(
    () => filterQualificationLedger(rows, { ...filters, qualification: filters.qualification, department: filters.department, rank: filters.rank, status: filters.status }),
    [rows, filters],
  )

  const summary = useMemo(() => summarizeQualificationLedger(filtered, filters.year), [filtered, filters.year])

  const patchFilters = (part: Partial<LedgerFilters>) => setFilters((prev) => ({ ...prev, ...part }))
  const reset = () => setFilters(defaultLedgerFilters())

  const persistRows = async (nextRows: QualificationLedgerSaveRow[], detail: string) => {
    if (!user) {
      toast.error('로그인이 필요합니다.')
      return false
    }
    if (!canManage) {
      toast.error('관리자만 등록·수정할 수 있습니다.')
      return false
    }
    setSaving(true)
    try {
      const response = await fetch('/api/quality/qualifications', {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ rows: nextRows, detail }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : '저장하지 못했습니다.')
      const saved = Array.isArray(result.data) ? result.data : nextRows
      setRows(saved)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장하지 못했습니다.')
      return false
    } finally {
      setSaving(false)
    }
  }

  const submitRegister = async () => {
    const name = registerForm.name.trim()
    if (!name) {
      toast.error('성명을 입력해 주세요.')
      return
    }
    if (!registerForm.qualification) {
      toast.error('자격명을 선택해 주세요.')
      return
    }
    const draft = createQualificationLedgerRowDraft({
      qualification: registerForm.qualification,
      name,
      department: registerForm.department,
      rank: registerForm.rank,
      joinDate: registerForm.joinDate,
      acquiredDate: registerForm.acquiredDate,
      expiryDate: registerForm.expiryDate,
      certNo: allocateNextQualificationCertNo(rows),
    })
    if (!draft) {
      toast.error('입력값을 확인해 주세요.')
      return
    }
    const rowForSave: QualificationLedgerSaveRow = {
      ...draft,
      ...(registerForm.idPhotoPending ? { idPhotoPending: registerForm.idPhotoPending } : {}),
    }
    const nextRows = [...rows, rowForSave].sort(sortQualificationLedger)
    const ok = await persistRows(nextRows, `자격인증 등록: ${name} · ${registerForm.qualification}`)
    if (!ok) return
    setRegisterForm(emptyLedgerRegisterForm())
    setRegisterOpen(false)
    toast.success('자격인증 대장에 등록했습니다.')
  }

  const openEdit = (row: QualificationLedgerRow) => {
    setEditingRow(row)
    setEditForm(ledgerEditFormFromRow(row))
    setEditOpen(true)
  }

  const submitEdit = async () => {
    if (!editingRow) return
    const name = editForm.name.trim()
    if (!name) {
      toast.error('성명을 입력해 주세요.')
      return
    }
    if (!editForm.qualification) {
      toast.error('자격명을 선택해 주세요.')
      return
    }
    const updated = updateQualificationLedgerRow(editingRow, {
      qualification: editForm.qualification,
      name,
      department: editForm.department,
      rank: editForm.rank,
      joinDate: editForm.joinDate,
      acquiredDate: editForm.acquiredDate,
      expiryDate: editForm.expiryDate,
      cancelDate: editForm.cancelDate,
      cancelReason: editForm.cancelReason,
      certNo: editForm.certNo.trim(),
      idPhotoFileId: editForm.idPhotoPending ? editingRow.idPhotoFileId : editForm.idPhotoFileId,
    })
    if (!updated) {
      toast.error('입력값을 확인해 주세요.')
      return
    }
    const rowForSave: QualificationLedgerSaveRow = {
      ...updated,
      ...(editForm.idPhotoPending ? { idPhotoPending: editForm.idPhotoPending } : {}),
    }
    const nextRows = rows.map((row) => (row.id === editingRow.id ? rowForSave : row)).sort(sortQualificationLedger)
    const ok = await persistRows(nextRows, `자격인증 수정: ${name} · ${editForm.qualification}`)
    if (!ok) return
    setEditOpen(false)
    setEditingRow(null)
    setEditForm({ ...emptyLedgerRegisterForm(), certNo: '', cancelDate: '', cancelReason: '' })
    toast.success('자격인증 정보를 수정했습니다.')
  }

  const registerDialog = canManage ? (
    <Dialog
      open={registerOpen}
      onOpenChange={(open) => {
        setRegisterOpen(open)
        if (!open) setRegisterForm(emptyLedgerRegisterForm())
      }}
    >
      <DialogTrigger
        render={
          <Button
            type="button"
            className="h-9 shrink-0 rounded-lg bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-700"
          />
        }
      >
        <Plus className="size-4" />
        자격 등록
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>자격인증 등록</DialogTitle>
        </DialogHeader>
        <QualificationLedgerRowFormFields
          form={registerForm}
          onPatch={(part) => setRegisterForm((prev) => ({ ...prev, ...part }))}
          ledgerDepartmentOptions={ledgerDepartmentOptions}
        />
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="outline" className="h-9 min-w-20" onClick={() => setRegisterOpen(false)} disabled={saving}>
            취소
          </Button>
          <Button type="button" className="h-9 min-w-20 bg-emerald-600 text-white hover:bg-emerald-700" onClick={submitRegister} disabled={saving}>
            {saving ? '저장 중…' : '등록'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ) : null

  const editDialog = canManage ? (
    <Dialog
      open={editOpen}
      onOpenChange={(open) => {
        setEditOpen(open)
        if (!open) {
          setEditingRow(null)
          setEditForm({ ...emptyLedgerRegisterForm(), certNo: '', cancelDate: '', cancelReason: '' })
        }
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>자격인증 수정</DialogTitle>
        </DialogHeader>
        <QualificationLedgerRowFormFields
          form={editForm}
          showCancelFields
          onPatch={(part) => setEditForm((prev) => ({ ...prev, ...part }))}
          ledgerDepartmentOptions={withSelectedFilterOption(ledgerDepartmentOptions, editForm.department)}
        />
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="outline" className="h-9 min-w-20" onClick={() => setEditOpen(false)} disabled={saving}>
            취소
          </Button>
          <Button type="button" className="h-9 min-w-20 bg-emerald-600 text-white hover:bg-emerald-700" onClick={submitEdit} disabled={saving}>
            {saving ? '저장 중…' : '저장'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ) : null

  return (
    <div className="flex flex-col gap-4">
      {editDialog}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-border dark:bg-card sm:p-5" aria-label="조회 조건">
        <header className={cn('flex flex-wrap items-center justify-between gap-3', filtersOpen && 'mb-4')}>
          <button
            type="button"
            className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
          >
            <Filter className="size-4 text-emerald-600" />
            조회 조건
            <ChevronDown className={cn('size-4 text-slate-400 transition-transform', filtersOpen && 'rotate-180')} />
          </button>
          <div className="flex items-center gap-2">
            {activeCount > 0 && (
              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {activeCount}
              </span>
            )}
            {filtersOpen && (
              <Button type="button" variant="outline" className="h-9 rounded-full border-slate-200 bg-white px-4" onClick={reset}>
                <RotateCcw className="mr-1.5 h-4 w-4" />
                초기화
              </Button>
            )}
          </div>
        </header>

        {filtersOpen && (
        <div className="flex flex-nowrap items-stretch gap-3 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1.5">
          <LedgerInsetField label="기준년도" className="min-w-[6.75rem]">
            <Select value={filters.year} onValueChange={(value) => patchFilters({ year: value ?? LEDGER_ALL })}>
              <SelectTrigger aria-label="기준년도" className="h-7 w-full border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0">
                {filters.year === LEDGER_ALL ? '전체' : `${filters.year}년`}
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={LEDGER_ALL}>전체</SelectItem>
                  {years.map((year) => (
                    <SelectItem key={year} value={String(year)}>{year}년</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </LedgerInsetField>

          <LedgerInsetField label="자격명" className="min-w-[8rem]">
            <Select
              value={filters.qualification}
              onValueChange={(value) => patchFilters({ qualification: value ?? LEDGER_ALL })}
            >
              <SelectTrigger aria-label="자격명" className="h-7 w-full border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0">
                {filters.qualification === LEDGER_ALL ? '전체' : filters.qualification}
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={LEDGER_ALL}>전체</SelectItem>
                  {QUALIFICATION_LEDGER_NAMES.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </LedgerInsetField>

          <LedgerInsetField label="소속" className="min-w-[7rem]">
            <Select value={filters.department} onValueChange={(value) => patchFilters({ department: value ?? LEDGER_ALL })}>
              <SelectTrigger aria-label="소속" className="h-7 w-full border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0">
                {filters.department === LEDGER_ALL ? '전체' : filters.department}
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={LEDGER_ALL}>전체</SelectItem>
                  {departmentOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </LedgerInsetField>

          <LedgerInsetField label="직위" className="min-w-[6.5rem]">
            <Select value={filters.rank} onValueChange={(value) => patchFilters({ rank: value ?? LEDGER_ALL })}>
              <SelectTrigger aria-label="직위" className="h-7 w-full border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0">
                {filters.rank === LEDGER_ALL ? '전체' : filters.rank}
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={LEDGER_ALL}>전체</SelectItem>
                  {jobTitleOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </LedgerInsetField>

          <LedgerInsetField label="상태" className="min-w-[6.5rem]">
            <Select value={filters.status} onValueChange={(value) => patchFilters({ status: value ?? LEDGER_ALL })}>
              <SelectTrigger aria-label="상태" className="h-7 w-full border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0">
                {LEDGER_STATUS_OPTIONS.find((o) => o.value === filters.status)?.label ?? '전체'}
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {LEDGER_STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </LedgerInsetField>

          <LedgerInsetField label="성명 검색" className="min-w-[10rem] flex-[1.3]">
            <div className="relative">
              <Input
                value={filters.name}
                onChange={(e) => patchFilters({ name: e.target.value })}
                placeholder="이름을 입력하세요"
                className="h-7 border-0 bg-transparent px-0 pr-6 shadow-none focus-visible:ring-0"
                aria-label="성명"
              />
              <Search className="pointer-events-none absolute right-0 top-1 size-4 text-slate-400" />
            </div>
          </LedgerInsetField>
        </div>
        )}
      </section>

      <QualificationLedgerSummary summary={summary} />

      <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,18rem)]">
        <QualificationLedgerList
          loading={loading}
          rows={filtered}
          totalUnfiltered={rows.length}
          baseYear={filters.year}
          onShowAll={reset}
          registerAction={registerDialog}
          canManage={canManage}
          onEditRow={openEdit}
        />
        <QualificationLedgerSidebar rows={filtered} />
      </div>
    </div>
  )
}
