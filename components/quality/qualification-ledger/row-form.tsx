'use client'

import { type ReactNode } from 'react'
import { toast } from 'sonner'
import { QUALIFICATION_ID_PHOTO_PLACEHOLDER_URL } from '@/lib/qualification-id-photo-placeholder'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { QUALIFICATION_LEDGER_NAMES } from '@/lib/qualification-ledger'
import { JOB_TITLES_MENU } from '@/lib/user-job-titles'
import { cn } from '@/lib/utils'
import { LedgerRegisterForm, LedgerEditForm, compressIdPhoto, LEDGER_REGISTER_SELECT_EMPTY } from './model'

export function QualificationLedgerRowFormFields({
  form,
  onPatch,
  ledgerDepartmentOptions,
  showCancelFields,
}: {
  form: LedgerRegisterForm | LedgerEditForm
  onPatch: (part: Partial<LedgerRegisterForm & LedgerEditForm>) => void
  ledgerDepartmentOptions: string[]
  showCancelFields?: boolean
}) {
  const cancelForm = showCancelFields ? (form as LedgerEditForm) : null
  const hasCustomIdPhoto = Boolean(form.idPhotoFileId || form.idPhotoPending)
  const idPhotoDisplaySrc = form.idPhotoPreview || QUALIFICATION_ID_PHOTO_PLACEHOLDER_URL

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card">
      <div className="h-1 bg-emerald-600" />
      <div className="flex items-start gap-6 px-5 pt-5 pb-4">
        <div className="flex w-28 shrink-0 flex-col items-center gap-1.5">
          <label className="group relative block w-full cursor-pointer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={idPhotoDisplaySrc}
              alt=""
              className={cn(
                'aspect-[3/4] w-full rounded-lg shadow-sm ring-1 ring-slate-200',
                hasCustomIdPhoto ? 'object-cover' : 'object-contain bg-white',
              )}
            />
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                void compressIdPhoto(file)
                  .then((data) => onPatch({ idPhotoPending: data, idPhotoPreview: data }))
                  .catch(() => toast.error('증명사진을 읽지 못했습니다.'))
              }}
            />
          </label>
          {hasCustomIdPhoto ? (
            <button
              type="button"
              className="text-[11px] text-slate-400 underline-offset-2 hover:text-slate-600 hover:underline"
              onClick={() => onPatch({ idPhotoFileId: '', idPhotoPending: '', idPhotoPreview: '' })}
            >
              사진 삭제
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">클릭해서 등록</span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <ResumeField label="성명">
              <Input
                value={form.name}
                onChange={(event) => onPatch({ name: event.target.value })}
                className="h-10 bg-white text-base font-semibold"
                placeholder="홍길동"
              />
            </ResumeField>
            <ResumeField label="자격명">
              <Select
                value={form.qualification || LEDGER_REGISTER_SELECT_EMPTY}
                onValueChange={(value) =>
                  onPatch({
                    qualification: !value || value === LEDGER_REGISTER_SELECT_EMPTY ? '' : value,
                  })
                }
              >
                <SelectTrigger aria-label="자격명" className="h-10 w-full bg-white">
                  {form.qualification || '자격 선택'}
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={LEDGER_REGISTER_SELECT_EMPTY}>자격 선택</SelectItem>
                    {QUALIFICATION_LEDGER_NAMES.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </ResumeField>
          </div>
          <div className={cn('grid gap-3', cancelForm ? 'grid-cols-3' : 'grid-cols-2')}>
            <ResumeField label="소속">
              <Select
                value={form.department || LEDGER_REGISTER_SELECT_EMPTY}
                onValueChange={(value) =>
                  onPatch({
                    department: !value || value === LEDGER_REGISTER_SELECT_EMPTY ? '' : value,
                  })
                }
              >
                <SelectTrigger aria-label="소속" className="h-10 w-full bg-white">
                  {form.department || '부서 선택'}
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={LEDGER_REGISTER_SELECT_EMPTY}>부서 선택</SelectItem>
                    {ledgerDepartmentOptions.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </ResumeField>
            <ResumeField label="직위">
              <Select
                value={form.rank || LEDGER_REGISTER_SELECT_EMPTY}
                onValueChange={(value) =>
                  onPatch({
                    rank: !value || value === LEDGER_REGISTER_SELECT_EMPTY ? '' : value,
                  })
                }
              >
                <SelectTrigger aria-label="직위" className="h-10 w-full bg-white">
                  {form.rank || '직위 선택'}
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={LEDGER_REGISTER_SELECT_EMPTY}>직위 선택</SelectItem>
                    {JOB_TITLES_MENU.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </ResumeField>
            {cancelForm ? (
              <ResumeField label="인증번호">
                <Input
                  value={cancelForm.certNo}
                  onChange={(event) => onPatch({ certNo: event.target.value })}
                  className="h-10 bg-white font-medium tabular-nums"
                  placeholder="QA-00"
                  aria-label="인증번호"
                />
              </ResumeField>
            ) : null}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4 dark:border-border dark:bg-muted/20">
        <p className="mb-2.5 text-[11px] font-bold tracking-wide text-slate-500">재직 · 자격 일자</p>
        <div className="grid grid-cols-3 gap-3">
          <ResumeField label="입사일">
            <Input
              type="date"
              value={form.joinDate}
              onChange={(event) => onPatch({ joinDate: event.target.value })}
              className="h-10 bg-white tabular-nums"
            />
          </ResumeField>
          <ResumeField label="취득일">
            <Input
              type="date"
              value={form.acquiredDate}
              onChange={(event) => onPatch({ acquiredDate: event.target.value })}
              className="h-10 bg-white tabular-nums"
            />
          </ResumeField>
          <ResumeField label="만료일">
            <Input
              type="date"
              value={form.expiryDate}
              onChange={(event) => onPatch({ expiryDate: event.target.value })}
              className="h-10 bg-white tabular-nums"
            />
          </ResumeField>
        </div>
      </div>

      {cancelForm ? (
        <div className="border-t border-slate-100 px-5 py-4 dark:border-border">
          <p className="mb-2.5 text-[11px] font-bold tracking-wide text-slate-500">인증 취소</p>
          <div className="grid grid-cols-[12rem_minmax(0,1fr)] gap-3">
            <ResumeField label="취소일자">
              <Input
                type="date"
                value={cancelForm.cancelDate}
                onChange={(event) => onPatch({ cancelDate: event.target.value })}
                className="h-10 bg-white tabular-nums"
              />
            </ResumeField>
            <ResumeField label="취소 사유">
              <Input
                value={cancelForm.cancelReason}
                onChange={(event) => onPatch({ cancelReason: event.target.value })}
                className="h-10 bg-white"
                placeholder="사유 입력"
              />
            </ResumeField>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function ResumeField({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <Label className="text-[11px] font-medium text-slate-500">{label}</Label>
      {children}
    </div>
  )
}
