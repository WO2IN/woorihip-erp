'use client'

import { useEffect, useState, useTransition } from 'react'
import { Edit2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog'
import { Field, FieldLabel, FieldContent } from '@/components/ui/field'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { FLOOR_OPTIONS, toFloorSelectValue } from '@/lib/floor'
import { FilterSelect } from '@/components/shared/list-filters'
import { departmentNames, orgPeople } from '@/lib/organization'

interface NumberFieldDef {
  key: string
  label: string
  defaultValue?: number | null
}

interface SheetHeaderEditorProps {
  id: number
  name: string
  floor?: string
  department: string
  manager: string
  standard?: string
  updateAction: (id: number, data: any) => Promise<any>
  showStandard?: boolean
  standardLabel?: string
  numberFields?: NumberFieldDef[]
}

const labelClass = 'text-xs font-semibold text-muted-foreground'

function buildFormValues(
  name: string,
  department: string,
  manager: string,
  standard: string | undefined,
  floor: string | undefined,
  numberFields: NumberFieldDef[] | undefined,
) {
  const values: Record<string, string> = {
    name,
    department,
    manager,
    standard: standard ?? '',
    floor: toFloorSelectValue(floor, name),
  }

  if (numberFields) {
    for (const field of numberFields) {
      values[field.key] = field.defaultValue != null ? String(field.defaultValue) : ''
    }
  }

  return values
}

export function SheetHeaderEditor({
  id,
  name,
  department,
  manager,
  standard,
  floor,
  updateAction,
  showStandard,
  standardLabel = "관리기준",
  numberFields,
}: SheetHeaderEditorProps) {
  const [open, setOpen] = useState(false)
  const [formValues, setFormValues] = useState<Record<string, string>>(() =>
    buildFormValues(name, department, manager, standard, floor, numberFields),
  )
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const [organization, setOrganization] = useState<unknown>(null)

  useEffect(() => {
    if (!open) return
    void fetch('/api/organization', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body) => setOrganization(body?.data ?? null))
      .catch(() => undefined)
  }, [open])

  // '온도 하한선(LCL, ℃)'처럼 앞 낱말이 같은 칸끼리 묶어서 '온도 관리선' 상자로 보여준다
  const numberGroups: { title: string; fields: NumberFieldDef[] }[] = []
  for (const field of numberFields ?? []) {
    const [title, ...rest] = field.label.split(' ')
    const group = numberGroups.find((item) => item.title === title) ?? (numberGroups.push({ title, fields: [] }), numberGroups[numberGroups.length - 1])
    group.fields.push({ ...field, label: rest.join(' ') || field.label })
  }

  const people = orgPeople(organization)
  const withCurrent = (list: string[], current: string) => ['', ...(current && !list.includes(current) ? [current] : []), ...list]
  const orgDepartments = departmentNames(organization)
  // '생산팀'처럼 예전에 직접 적은 이름도 조직도의 '생산부'와 같은 부서로 본다
  const stem = (name: string) => name.replace(/\s/g, '').replace(/[부팀]$/, '')
  const sameDepartment = (department: string) => stem(department) === stem(formValues.department ?? '')
  const departmentOptions = withCurrent(orgDepartments, formValues.department ?? '')
  // 고른 부서 사람만 나온다. 조직도에 없는 부서 이름이면 조직도 전체가 나온다
  const managerOptions = withCurrent(
    (people.some((person) => sameDepartment(person.department)) ? people.filter((person) => sameDepartment(person.department)) : people).map((person) => person.display),
    formValues.manager ?? '',
  )

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setFormValues(buildFormValues(name, department, manager, standard, floor, numberFields))
    }
    setOpen(nextOpen)
  }

  function updateField(key: string, value: string) {
    setFormValues((current) => ({ ...current, [key]: value }))
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data: Record<string, string | number | null> = {
      name: formValues.name,
      floor: formValues.floor || '',
      department: formValues.department,
      manager: formValues.manager,
    }
    if (showStandard) {
      data.standard = formValues.standard
    }
    if (numberFields) {
      for (const field of numberFields) {
        const raw = formValues[field.key] ?? ''
        data[field.key] = raw === '' ? null : Number(raw)
      }
    }

    startTransition(async () => {
      try {
        await updateAction(id, data)
        toast.success('수정되었습니다.')
        setOpen(false)
        router.refresh()
      } catch (err) {
        toast.error('오류가 발생했습니다.')
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        className="no-print ml-2 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-card text-slate-600 shadow-sm transition-colors hover:bg-muted hover:text-foreground dark:border-white/20 dark:text-slate-300"
      >
        <Edit2Icon className="h-3.5 w-3.5" />
    </DialogTrigger>
      <DialogContent className="max-h-[90dvh] gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-5 pb-3 pt-5">
          <DialogTitle className="text-base font-bold">기본 정보 수정</DialogTitle>
          <DialogDescription className="text-xs">점검표 머리글과 인쇄 양식에 표시되는 내용입니다.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col">
          <div className="flex flex-col gap-4 px-5 py-4">
            <Field>
              <FieldLabel htmlFor="name" className={labelClass}>항목명 / 설비명</FieldLabel>
              <FieldContent>
                <Input id="name" name="name" value={formValues.name} onChange={(e) => updateField('name', e.target.value)} required className="h-10 text-sm font-medium" />
              </FieldContent>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="floor" className={labelClass}>층</FieldLabel>
                <FieldContent>
                  <FilterSelect
                    compact
                    label="층"
                    value={formValues.floor ?? ''}
                    options={['', ...FLOOR_OPTIONS.map((option) => option.value)]}
                    format={(value) => FLOOR_OPTIONS.find((option) => option.value === value)?.label ?? '미지정'}
                    onChange={(value) => updateField('floor', value)}
                  />
                </FieldContent>
              </Field>
              <Field>
                <FieldLabel htmlFor="department" className={labelClass}>점검부서</FieldLabel>
                <FieldContent>
                  <FilterSelect
                    compact
                    search
                    label="점검부서"
                    value={formValues.department ?? ''}
                    options={departmentOptions}
                    format={(value) => value || '미지정'}
                    onChange={(value) => {
                      updateField('department', value)
                      const manager = people.find((person) => person.display === formValues.manager)
                      if (value && manager && stem(manager.department) !== stem(value)) updateField('manager', '')
                    }}
                  />
                </FieldContent>
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="manager" className={labelClass}>담당자</FieldLabel>
              <FieldContent>
                <FilterSelect
                  compact
                  search
                  label="담당자"
                  value={formValues.manager ?? ''}
                  options={managerOptions}
                  format={(value) => value || '미지정'}
                  onChange={(value) => {
                    updateField('manager', value)
                    const person = people.find((item) => item.display === value)
                    if (person) updateField('department', person.department)
                  }}
                />
              </FieldContent>
            </Field>
            {showStandard && (
              <Field>
                <FieldLabel htmlFor="standard" className={labelClass}>{standardLabel}</FieldLabel>
                <FieldContent>
                  <Input id="standard" name="standard" value={formValues.standard} onChange={(e) => updateField('standard', e.target.value)} className="h-10 text-sm" />
                </FieldContent>
              </Field>
            )}
            {numberGroups.map((group) => (
              <section key={group.title} className="rounded-xl border bg-muted/30 p-3">
                <h3 className="mb-2 text-sm font-bold">{group.title} 관리선</h3>
                <div className="grid grid-cols-2 gap-3">
                  {group.fields.map((field) => (
                    <Field key={field.key}>
                      <FieldLabel htmlFor={field.key} className={labelClass}>{field.label}</FieldLabel>
                      <FieldContent>
                        <Input
                          id={field.key}
                          name={field.key}
                          type="number"
                          step="0.1"
                          value={formValues[field.key] ?? ''}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          className="h-10 bg-background text-sm tabular-nums"
                        />
                      </FieldContent>
                    </Field>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-b-xl">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
              취소
            </Button>
            <Button type="submit" disabled={isPending}>
              저장
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
