'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { DraftingCompass, FileUp, Pencil, Upload, X } from 'lucide-react'
import { current, platingOf, nextRev, FileBadge, Field, type Target, type PlatingRow } from '@/components/development/drawing/shared'
import { toast } from 'sonner'
import { useAuth } from '@/components/auth/auth-context'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { loadOptions, loadProductsByCompany, normName, productsOf } from '@/lib/company-products'
import { localIsoDate } from '@/lib/date-nav'
import { DRAWING_ACCEPT, DRAWING_MAX_BYTES } from '@/lib/drawings'
import { fileExtension } from '@/lib/file-types'
import { personNames } from '@/lib/organization'
import { cn } from '@/lib/utils'

export function DrawingDialog({ target, saving, onClose, onSave }: { target: Target | null; saving: boolean; onClose: () => void; onSave: (form: FormData) => void }) {
  const { user } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  // 업체·품명은 입고 등록과 같은 목록에서 고른다. 업체를 고르면 그 업체가 했던 품명만 보인다.
  const [company, setCompany] = useState('')
  const [product, setProduct] = useState('')
  const [companies, setCompanies] = useState<string[]>([])
  const [products, setProducts] = useState<string[]>([])
  const [productsByCompany, setProductsByCompany] = useState<Record<string, string[]>>({})
  const [material, setMaterial] = useState('')
  const [materials, setMaterials] = useState<string[]>([])
  const [platingSpec, setPlatingSpec] = useState('')
  // 담당자는 조직도에서 고른다. 새로 등록할 때는 로그인한 사람이 먼저 들어간다.
  const [owner, setOwner] = useState('')
  const [owners, setOwners] = useState<string[]>([])
  const [specs, setSpecs] = useState<string[]>([])
  const [platingRows, setPlatingRows] = useState<PlatingRow[]>([])
  // 창이 닫히는 동안에도 마지막 내용을 유지한다 (입력칸 기본값이 바뀌지 않게).
  const [held, setHeld] = useState(target)
  if (target && target !== held) setHeld(target)
  const mode = held?.mode ?? 'new'
  const isNew = mode === 'new'
  const base = held && held.mode !== 'new' ? held.drawing : null
  const now = base ? current(base) : null
  const fixing = held?.mode === 'fix' ? held.revision : held?.mode === 'info' ? current(held.drawing) : null
  const askInfo = isNew || mode === 'info'
  const title = { new: '새 도면 등록', revise: '개정 도면 등록', info: '도면 수정', fix: `Rev.${fixing?.rev ?? ''} 수정` }[mode]
  const guide = {
    new: '처음 받은 도면을 등록합니다. 이후 바뀌면 ‘개정 등록’으로 올립니다.',
    revise: '새 도면을 올리면 이전 도면은 이력에 그대로 남습니다.',
    info: '도면 정보와 현재 도면의 내용을 고칩니다. 파일은 바꿀 때만 넣어 주세요.',
    fix: '잘못 적은 내용을 고칩니다. 파일은 바꿀 때만 넣어 주세요.',
  }[mode]

  useEffect(() => {
    setFile(null)
    setCompany(target?.mode === 'info' ? target.drawing.company : '')
    setProduct(target?.mode === 'info' ? target.drawing.product : '')
    // 개정 등록은 현재 도면의 재질을, 수정은 그 개정의 재질을 채워 둔다.
    setMaterial((target?.mode === 'fix' ? target.revision.material : target && target.mode !== 'new' ? current(target.drawing).material : '') ?? '')
    setPlatingSpec((target?.mode === 'fix' ? target.revision.platingSpec : target && target.mode !== 'new' ? current(target.drawing).platingSpec : '') ?? '')
    setOwner((target?.mode === 'fix' ? target.revision.owner : target?.mode === 'info' ? current(target.drawing).owner : '') || user?.displayName || '')
    if (target) {
      void fetch('/api/organization', { cache: 'no-store' })
        .then((response) => response.json())
        .then((body) => setOwners(personNames(body?.data)))
        .catch(() => undefined)
    }
    if (target) void loadOptions('materials').then(setMaterials)
    if (target) void loadOptions('specifications').then(setSpecs)
    if (target) {
      void fetch('/api/plating-info', { cache: 'no-store' })
        .then((response) => response.json())
        .then((body) => setPlatingRows(Array.isArray(body?.rows) ? body.rows : []))
        .catch(() => undefined)
    }
    if (target?.mode !== 'new' && target?.mode !== 'info') return
    void loadOptions('companies').then(setCompanies)
    void loadOptions('products').then(setProducts)
    void loadProductsByCompany().then(setProductsByCompany)
  }, [target, user?.displayName])
  const companyProducts = productsOf(productsByCompany, company)

  // 이미 있는 도면을 열었을 때 비어 있는 재질·도금스펙은 도금 정보로 채운다.
  useEffect(() => {
    if (!target || target.mode === 'new') return
    const found = platingOf(platingRows, target.drawing.company, target.drawing.product)
    setMaterial((value) => value || found.material)
    setPlatingSpec((value) => value || found.platingSpec)
  }, [target, platingRows])

  /** 업체·품명을 고르면 도금 정보의 재질·도금스펙이 자동으로 들어간다 (직접 바꿀 수 있다). */
  function fillFromPlating(nextCompany: string, nextProduct: string) {
    const found = platingOf(platingRows, nextCompany, nextProduct)
    setMaterial(found.material)
    setPlatingSpec(found.platingSpec)
  }

  function changeProduct(next: string) {
    setProduct(next)
    fillFromPlating(company, next)
  }

  function changeCompany(next: string) {
    setCompany(next)
    const list = productsOf(productsByCompany, next)
    const keep = product && list.length > 0 && !list.includes(product) ? '' : product
    if (keep !== product) setProduct(keep)
    fillFromPlating(next, keep)
  }

  function pick(next: File | null | undefined) {
    if (!next) return
    if (!DRAWING_ACCEPT.split(',').includes(`.${fileExtension(next.name)}`)) { toast.error('PDF, 이미지, DWG, DXF 파일만 올릴 수 있습니다.'); return }
    if (next.size > DRAWING_MAX_BYTES) { toast.error('파일은 30MB까지 올릴 수 있습니다.'); return }
    setFile(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (askInfo && (!company.trim() || !product.trim())) { toast.error('업체명과 품명을 골라 주세요.'); return }
    if (!file && (mode === 'new' || mode === 'revise')) { toast.error('도면 파일을 넣어 주세요.'); return }
    const form = new FormData(event.currentTarget)
    if (file) form.set('file', file)
    onSave(form)
  }

  return (
    <Dialog open={target != null} onOpenChange={(next) => { if (!next && !saving) onClose() }}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-[520px]">
        <DialogHeader className="border-b bg-muted/40 px-6 py-5 text-left">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-teal-600 text-white">{isNew ? <DraftingCompass className="size-5" /> : mode === 'revise' ? <Upload className="size-5" /> : <Pencil className="size-5" />}</span>
            <div>
              <DialogTitle className="text-lg font-extrabold">{title}</DialogTitle>
              <DialogDescription className="mt-0.5">{guide}</DialogDescription>
            </div>
          </div>
          {mode === 'revise' && base && now && (
            <div className="mt-4 flex items-center gap-3 rounded-xl border bg-card px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate"><b>{base.product}</b> <span className="text-muted-foreground">{base.company}</span></span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-bold dark:bg-white/10">Rev.{now.rev}</span>
              <span className="text-muted-foreground">→</span>
              <span className="rounded-md bg-teal-600 px-2 py-0.5 font-mono font-bold text-white">새 개정</span>
            </div>
          )}
        </DialogHeader>
        <form onSubmit={submit} autoComplete="off" className="space-y-4 px-6 py-5">
          {askInfo && (
            <div className="grid grid-cols-2 gap-3">
              <input type="hidden" name="company" value={company} />
              <input type="hidden" name="product" value={product} />
              <Field label="업체명" required>
                <SearchableCombobox configName="companies" options={companies} listAll value={company} onChange={changeCompany} onOptionsChange={setCompanies} placeholder="업체 검색 또는 입력..." className="h-9" />
              </Field>
              <Field label="품명" required>
                <SearchableCombobox
                  configName="products"
                  options={companyProducts.length > 0 ? companyProducts : products}
                  listAll={companyProducts.length > 0}
                  value={product}
                  onChange={changeProduct}
                  onOptionsChange={setProducts}
                  placeholder={companyProducts.length > 0 ? `${normName(company)} 품명 검색...` : '품명 검색 또는 입력...'}
                  listCaption={companyProducts.length > 0 ? `${normName(company)} 품명 ${companyProducts.length}개` : undefined}
                  className="h-9"
                />
              </Field>
              <div className="col-span-2"><Field label="도면번호"><Input name="drawingNo" defaultValue={base?.drawingNo ?? ''} placeholder="고객 도면번호 (없으면 비워 둠)" /></Field></div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="개정번호" required>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-muted-foreground">Rev.</span>
                <Input key={fixing?.id ?? base?.id ?? 'new'} name="rev" required defaultValue={fixing ? fixing.rev : isNew ? '0' : now ? nextRev(now.rev) : ''} className="pl-12 font-mono font-bold" />
              </div>
            </Field>
            <Field label="개정일자"><Input name="changeDate" type="date" defaultValue={fixing ? fixing.changeDate : localIsoDate()} /></Field>
          </div>
          <input type="hidden" name="material" value={material} />
          <input type="hidden" name="platingSpec" value={platingSpec} />
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <Field label="재질">
              <SearchableCombobox configName="materials" options={materials} listAll value={material} onChange={setMaterial} onOptionsChange={setMaterials} placeholder="재질 검색 또는 입력..." className="h-9" />
            </Field>
            <Field label="도금스펙">
              <SearchableCombobox configName="specifications" options={specs} listAll value={platingSpec} onChange={setPlatingSpec} onOptionsChange={setSpecs} placeholder="도금스펙 검색 또는 입력..." className="h-9" />
            </Field>
          </div>
          <input type="hidden" name="owner" value={owner} />
          <Field label="담당자">
            <SearchableCombobox configName="owners" options={owners} listAll creatable={false} value={owner} onChange={setOwner} onOptionsChange={setOwners} placeholder={owners.length ? '담당자 선택' : '조직도에 담당자가 없습니다'} listCaption={`담당자 ${owners.length}명`} className="h-9" />
          </Field>
          <Field label="개정사항" required={mode === 'revise'}>
            <textarea
              name="note"
              required={mode === 'revise'}
              defaultValue={fixing?.note ?? ''}
              rows={2}
              placeholder={isNew ? '최초 등록 내용 등 (선택)' : '예) 도금폭 12.0 → 12.5, 간격 공차 변경'}
              className="w-full resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          </Field>
          <Field label="특이사항">
            <textarea
              name="remark"
              defaultValue={fixing?.remark ?? ''}
              key={fixing?.id ?? base?.id ?? 'new'}
              rows={2}
              placeholder="주의할 점, 고객 요청 등 (선택)"
              className="w-full resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          </Field>
          <Field label={fixing ? `도면 파일 (현재: ${fixing.fileName})` : '도면 파일'} required={!fixing}>
            <input ref={fileRef} type="file" accept={DRAWING_ACCEPT} className="hidden" onChange={(event) => pick(event.target.files?.[0])} />
            {file ? (
              <div className="flex items-center gap-3 rounded-xl border bg-muted/40 px-3 py-3">
                <FileBadge name={file.name} className="h-6 px-2 text-[11px]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{file.name}</span>
                  <span className="text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                </span>
                <button type="button" aria-label="파일 빼기" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = '' }} className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"><X className="size-4" /></button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => { event.preventDefault(); setDragging(false); pick(event.dataTransfer.files?.[0]) }}
                className={cn('flex w-full flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors', dragging ? 'border-teal-500 bg-teal-50 dark:bg-teal-500/10' : 'border-slate-200 hover:border-teal-400 hover:bg-muted/40 dark:border-white/15')}
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-teal-50 text-teal-600 dark:bg-teal-500/10 dark:text-teal-300"><FileUp className="size-5" /></span>
                <span className="text-sm font-semibold">파일을 끌어다 놓거나 눌러서 고르세요</span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {['도면.pdf', '도면.dwg', '도면.dxf', '도면.png'].map((name) => <FileBadge key={name} name={name} className="h-4" />)}
                  <span className="ml-1">30MB까지</span>
                </span>
              </button>
            )}
          </Field>
          <DialogFooter className="-mx-6 -mb-5 border-t bg-muted/30 px-6 py-3">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>취소</Button>
            <Button type="submit" disabled={saving} className="bg-teal-600 text-white hover:bg-teal-700">{saving ? '저장 중…' : isNew ? '등록' : mode === 'revise' ? '개정 등록' : '저장'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
