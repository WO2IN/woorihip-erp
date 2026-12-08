'use client'

import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from '@/components/ui/select'
import { JSON_HEADERS } from '@/lib/auth-client'
import { ProcessFieldSpec, ProcessFloor, ProcessTemplate } from '@/lib/process-checklist'
import { lineName, linesOf } from '@/lib/production-lines'
import { confirmModal } from '@/components/shared/confirm-modal'
import { ORG_EMPTY, formatSpecNumber } from './model'

export type DraftItem = ProcessFieldSpec & { center: string; minus: string; plus: string; choiceOptions: string[] }

export function defaultChoiceOptions(item?: ProcessFieldSpec): string[] {
  const saved = item?.options?.filter(Boolean) ?? []
  if (saved.length >= 2) return [...saved]
  if (saved.length === 1) return [...saved, '']
  return ['', '']
}

export function normalizeChoiceOptionList(values: string[]): string[] {
  const seen = new Set<string>()
  const options: string[] = []
  for (const value of values) {
    const label = value.trim()
    if (!label || seen.has(label)) continue
    seen.add(label)
    options.push(label)
  }
  return options
}

export function toDraft(item: ProcessFieldSpec): DraftItem {
  const hasRange = item.min != null && item.max != null
  const center = item.target ?? (hasRange ? (item.min! + item.max!) / 2 : undefined)
  return {
    ...item,
    center: center == null ? '' : formatSpecNumber(center),
    minus: hasRange && center != null ? formatSpecNumber(center - item.min!) : '',
    plus: hasRange && center != null ? formatSpecNumber(item.max! - center) : '',
    choiceOptions: defaultChoiceOptions(item),
  }
}

export type DraftSection = { id: string; title: string; items: DraftItem[] }

export function emptyDraftItem(): DraftItem {
  return {
    id: crypto.randomUUID(),
    no: 0,
    label: '',
    type: 'yesno',
    center: '',
    minus: '',
    plus: '',
    choiceOptions: ['', ''],
  }
}

export function ChoiceOptionsEditor({
  options,
  onChange,
}: {
  options: string[]
  onChange: (next: string[]) => void
}) {
  return (
    <div className="mt-2 space-y-2 sm:pl-8">
      <p className="text-xs font-medium text-muted-foreground">선택지 목록 (2개 이상)</p>
      <ul className="space-y-2 rounded-lg border bg-muted/20 p-2">
        {options.map((opt, index) => (
          <li key={index} className="flex items-center gap-2">
            <span className="w-6 shrink-0 text-center text-xs font-semibold text-muted-foreground">{index + 1}</span>
            <Input
              value={opt}
              placeholder={`선택지 ${index + 1}`}
              onChange={(event) => {
                const next = [...options]
                next[index] = event.target.value
                onChange(next)
              }}
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              disabled={options.length <= 2}
              onClick={() => onChange(options.filter((_, rowIndex) => rowIndex !== index))}
            >
              삭제
            </Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...options, ''])}>
        <Plus className="mr-1 h-4 w-4" />
        선택지 추가
      </Button>
    </div>
  )
}

export function draftSections(template: ProcessTemplate | null): DraftSection[] {
  if (!template) return [{ id: crypto.randomUUID(), title: '', items: [emptyDraftItem()] }]
  if (template.sections && template.sections.length > 0) {
    return template.sections.map((section) => ({
      id: section.id,
      title: section.title,
      items: section.fields.map(toDraft),
    }))
  }
  return [{ id: crypto.randomUUID(), title: '', items: template.items.map(toDraft) }]
}

/** 조직도 라벨("팀장 홍길동")을 직급 배지 + 이름으로 보여준다. */
export function OrgPersonLabel({ label }: { label: string }) {
  const space = label.indexOf(' ')
  if (space <= 0) return <span className="font-medium">{label}</span>
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">{label.slice(0, space)}</span>
      <span className="truncate font-medium text-foreground">{label.slice(space + 1)}</span>
    </span>
  )
}

export function TemplateEditor({
  floor,
  template,
  onDone,
}: {
  floor: ProcessFloor
  template: ProcessTemplate | null
  onDone: (id?: string) => void
}) {
  const [name, setName] = useState(template?.name ?? '')
  const [department, setDepartment] = useState(template?.department ?? '')
  const [inspector, setInspector] = useState(template?.inspector ?? '')
  const [lineNo, setLineNo] = useState<number | undefined>(template?.lineNo)
  const [orgDepartments, setOrgDepartments] = useState<{ name: string; people: string[] }[]>([])

  // 부서·점검자는 조직도에 등록된 목록에서만 고른다.
  useEffect(() => {
    fetch('/api/organization', { cache: 'no-store' })
      .then((response) => response.json())
      .then((result) => {
        const list = Array.isArray(result.data?.departments) ? result.data.departments : []
        setOrgDepartments(list.map((item: { name?: string; people?: { label?: string; kind?: string }[] }) => ({
          name: item.name ?? '',
          people: (item.people ?? []).filter((person) => person.kind === 'person' && person.label).map((person) => person.label as string),
        })).filter((item: { name: string }) => item.name))
      })
      .catch(() => setOrgDepartments([]))
  }, [])

  const orgNames = orgDepartments.map((item) => item.name)
  const departmentOptions = department && !orgNames.includes(department) ? [department, ...orgNames] : orgNames
  const orgPeople = department ? orgDepartments.find((item) => item.name === department)?.people ?? [] : []
  const inspectorOptions = inspector && !orgPeople.includes(inspector) ? [inspector, ...orgPeople] : orgPeople
  const changeDepartment = (next: string) => {
    const nextPeople = orgDepartments.find((item) => item.name === next)?.people ?? []
    setDepartment(next)
    setInspector((current) => (nextPeople.includes(current) ? current : ''))
  }
  const [sections, setSections] = useState<DraftSection[]>(() => draftSections(template))
  const [saving, setSaving] = useState(false)

  const updateItem = (sectionId: string, itemId: string, patch: Partial<DraftItem>) => {
    setSections((current) => current.map((section) => section.id === sectionId
      ? { ...section, items: section.items.map((item) => item.id === itemId ? { ...item, ...patch } : item) }
      : section))
  }

  const save = async () => {
    const labeledCount = sections.reduce((count, section) => count + section.items.filter((item) => item.label.trim()).length, 0)
    let no = 0
    const cleaned = sections.flatMap((section) => {
      const title = section.title.trim()
      const fields = section.items.flatMap((item): ProcessFieldSpec[] => {
        const label = item.label.trim()
        if (!label) return []
        no += 1
        if (item.type === 'choice') {
          const options = normalizeChoiceOptionList(item.choiceOptions)
          if (options.length < 2) return []
          return [{ id: item.id, no, label, type: 'choice' as const, options, ...(item.multiple || label === '생산품목' ? { multiple: true } : {}) }]
        }
        if (item.type === 'yesno') return [{ id: item.id, no, label, type: 'yesno' as const }]
        const center = Number(item.center)
        const minus = Number(item.minus)
        const plus = Number(item.plus)
        if (!Number.isFinite(center) || !Number.isFinite(minus) || !Number.isFinite(plus) || minus < 0 || plus < 0) return []
        return [{
          id: item.id,
          no,
          label,
          type: 'number' as const,
          unit: item.unit?.trim() || undefined,
          target: center,
          min: center - minus,
          max: center + plus,
        }]
      })
      if (!title || fields.length === 0) return []
      return [{ id: section.id, title, fields }]
    })
    const cleanedCount = cleaned.reduce((count, section) => count + section.fields.length, 0)
    const active = sections.filter((section) => section.title.trim() || section.items.some((item) => item.label.trim()))
    if (!name.trim()) {
      toast.error('점검 이름을 입력해주세요.')
      return
    }
    if (active.length === 0 || labeledCount === 0) {
      toast.error('큰 항목과 점검 항목을 하나 이상 입력해주세요.')
      return
    }
    if (active.some((section) => !section.title.trim())) {
      toast.error('큰 항목 이름을 입력해주세요. 예: 랙작업, 에칭, 징게이트')
      return
    }
    if (active.some((section) => !section.items.some((item) => item.label.trim()))) {
      toast.error('각 큰 항목에 점검 항목을 하나 이상 넣어주세요.')
      return
    }
    if (cleanedCount !== labeledCount) {
      toast.error('범위·선택 항목 설정을 확인해주세요. (수치: 기준/±허용, 선택: 2개 이상)')
      return
    }
    setSaving(true)
    try {
      const response = await fetch('/api/process-templates', {
        method: template ? 'PATCH' : 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: template?.id, floor, name: name.trim(), department: department.trim(), inspector: inspector.trim(), lineNo: lineNo ?? null, sections: cleaned }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '저장에 실패했습니다.')
      toast.success(template ? '점검 항목을 수정했습니다.' : '점검을 추가했습니다.')
      onDone(result.data?.id ?? template?.id)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '저장에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const removeTemplate = async () => {
    if (!template || !(await confirmModal({ title: '이 점검표를 삭제할까요?', description: '이미 저장된 기록은 목록에서 빠집니다.', confirmLabel: '삭제', destructive: true }))) return
    setSaving(true)
    try {
      const response = await fetch('/api/process-templates', {
        method: 'DELETE',
        headers: JSON_HEADERS,
        body: JSON.stringify({ id: template.id }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || '삭제에 실패했습니다.')
      toast.success('점검표를 삭제했습니다.')
      onDone()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '삭제에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-wide uppercase">{template ? '항목 수정' : '점검 추가'}</h2>
        <Button disabled={saving} onClick={() => void save()}>
          {saving ? '저장 중...' : template ? '항목 저장' : '점검 추가'}
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {floor}층 점검은 큰 항목으로 나누고, 그 안에 Yes/No, 단일 선택(예: POS/NEG/FUSE), 범위 수치를 넣습니다.
      </p>
      <label className="mt-4 block space-y-1.5 text-sm font-medium">
        점검 이름
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="예: 2층 니켈 라인" />
      </label>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 text-sm font-medium">
          <span>라인</span>
          <Select
            value={lineNo ? String(lineNo) : ORG_EMPTY}
            onValueChange={(value) => setLineNo(!value || value === ORG_EMPTY ? undefined : Number(value))}
          >
            <SelectTrigger aria-label="라인" className="h-10 w-full bg-background">
              {lineName(floor, lineNo) || '라인 선택'}
            </SelectTrigger>
            <SelectContent className="max-h-60">
              <SelectGroup>
                <SelectItem value={ORG_EMPTY} className="py-2 text-muted-foreground">라인 미지정</SelectItem>
                {linesOf(floor).map((line) => (
                  <SelectItem key={line.no} value={String(line.no)} className="py-2">
                    <span className="font-medium">{lineName(floor, line.no)}</span>
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 text-sm font-medium">
          <span>부서</span>
          <Select
            value={department || ORG_EMPTY}
            onValueChange={(value) => changeDepartment(!value || value === ORG_EMPTY ? '' : value)}
          >
            <SelectTrigger aria-label="부서" className="h-10 w-full bg-background">
              {department || '부서 선택'}
            </SelectTrigger>
            <SelectContent className="max-h-60">
              <SelectGroup>
                <SelectItem value={ORG_EMPTY} className="py-2 text-muted-foreground">부서 선택</SelectItem>
                {departmentOptions.map((option) => (
                  <SelectItem key={option} value={option} className="py-2">
                    <span className="font-medium">{option}</span>
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 text-sm font-medium">
          <span>점검자</span>
          <Select
            disabled={!department}
            value={inspector || ORG_EMPTY}
            onValueChange={(value) => setInspector(!value || value === ORG_EMPTY ? '' : value)}
          >
            <SelectTrigger aria-label="점검자" className="h-10 w-full bg-background disabled:opacity-60">
              {inspector ? <OrgPersonLabel label={inspector} /> : department ? '점검자 선택' : '부서를 먼저 선택'}
            </SelectTrigger>
            <SelectContent className="max-h-72 p-1">
              <SelectGroup>
                <SelectItem value={ORG_EMPTY} className="py-2.5 text-muted-foreground">
                  {department ? '점검자 선택' : '부서를 먼저 선택'}
                </SelectItem>
                {inspectorOptions.map((option) => (
                  <SelectItem key={option} value={option} className="py-2.5">
                    <OrgPersonLabel label={option} />
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-4">
        {sections.map((section, sectionIndex) => {
          const startNo = sections.slice(0, sectionIndex).reduce((count, item) => count + item.items.length, 0)
          return (
            <div key={section.id} className="overflow-hidden rounded-xl border">
              <div className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2">
                <span className="w-6 text-center text-sm font-semibold text-muted-foreground">{sectionIndex + 1}</span>
                <Input
                  value={section.title}
                  onChange={(event) => setSections((current) => current.map((row) => row.id === section.id ? { ...row, title: event.target.value } : row))}
                  placeholder="큰 항목. 예: 랙작업, 에칭, 징게이트"
                  className="bg-background"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={sections.length === 1}
                  onClick={() => setSections((current) => current.filter((row) => row.id !== section.id))}
                >
                  삭제
                </Button>
              </div>
              <div className="flex flex-col gap-2 p-3">
                {section.items.map((item, itemIndex) => (
                  <div key={item.id} className="rounded-xl border p-3">
                    <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)_9rem_auto] sm:items-center">
                      <span className="text-sm font-semibold text-muted-foreground">{startNo + itemIndex + 1}</span>
                      <Input value={item.label} onChange={(event) => updateItem(section.id, item.id, { label: event.target.value })} placeholder="항목 이름. 예: 온도, 전압, 수세 OverFlow" />
                      <select
                        value={item.type}
                        onChange={(event) => {
                          const next = event.target.value
                          const type =
                            next === 'number' ? 'number'
                              : next === 'choice' ? 'choice'
                                : 'yesno'
                          updateItem(section.id, item.id, {
                            type,
                            ...(type === 'choice' && item.choiceOptions.every((row) => !row.trim())
                              ? { choiceOptions: [''] }
                              : type === 'choice' && item.choiceOptions.length < 2
                                ? { choiceOptions: defaultChoiceOptions(item) }
                                : {}),
                          })
                        }}
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                      >
                        <option value="yesno">Yes / No</option>
                        <option value="choice">단일 선택</option>
                        <option value="number">범위 수치</option>
                      </select>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={section.items.length === 1}
                        onClick={() => setSections((current) => current.map((row) => row.id === section.id ? { ...row, items: row.items.filter((field) => field.id !== item.id) } : row))}
                      >
                        삭제
                      </Button>
                    </div>
                    {item.type === 'choice' && (
                      <>
                        <label className="mt-2 flex items-center gap-2 text-sm font-medium sm:pl-8">
                          <input
                            type="checkbox"
                            checked={item.multiple === true || item.label.trim() === '생산품목'}
                            onChange={(event) => updateItem(section.id, item.id, { multiple: event.target.checked })}
                          />
                          여러 개 선택
                        </label>
                        <ChoiceOptionsEditor
                          options={item.choiceOptions}
                          onChange={(choiceOptions) => updateItem(section.id, item.id, { choiceOptions })}
                        />
                      </>
                    )}
                    {item.type === 'number' && (
                      <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_6rem] sm:pl-8">
                        <label className="space-y-1 text-xs text-muted-foreground">기준
                          <Input value={item.center} onChange={(event) => updateItem(section.id, item.id, { center: event.target.value })} placeholder="50" inputMode="decimal" />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">− 허용
                          <Input value={item.minus} onChange={(event) => updateItem(section.id, item.id, { minus: event.target.value })} placeholder="0" inputMode="decimal" />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">+ 허용
                          <Input value={item.plus} onChange={(event) => updateItem(section.id, item.id, { plus: event.target.value })} placeholder="5" inputMode="decimal" />
                        </label>
                        <label className="space-y-1 text-xs text-muted-foreground">단위
                          <Input value={item.unit ?? ''} onChange={(event) => updateItem(section.id, item.id, { unit: event.target.value })} placeholder="℃" />
                        </label>
                      </div>
                    )}
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSections((current) => current.map((row) => row.id === section.id ? { ...row, items: [...row.items, emptyDraftItem()] } : row))}
                >
                  <Plus className="mr-2 h-4 w-4" /> 항목 추가
                </Button>
              </div>
            </div>
          )
        })}
      </div>
      <Button
        type="button"
        variant="outline"
        className="mt-3"
        onClick={() => setSections((current) => [...current, { id: crypto.randomUUID(), title: '', items: [emptyDraftItem()] }])}
      >
        <Plus className="mr-2 h-4 w-4" /> 큰 항목 추가
      </Button>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {template && (
          <Button type="button" variant="outline" className="text-destructive" disabled={saving} onClick={() => void removeTemplate()}>
            점검표 삭제
          </Button>
        )}
        <Button disabled={saving} onClick={() => void save()}>
          {saving ? '저장 중...' : template ? '항목 저장' : '점검 추가'}
        </Button>
      </div>
    </section>
  )
}
