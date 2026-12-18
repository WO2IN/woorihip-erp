'use client'

import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { SearchableCombobox } from '@/components/ui/searchable-combobox'
import { DocumentMetadata } from '@/lib/types'
import { SHEET_DOCUMENT_TYPES, documentTypeLabel, normalizeSheetDocumentType } from '@/lib/file-types'
import { toast } from 'sonner'
import { notifyDataChanged } from '@/lib/data-events'
import { JSON_HEADERS } from '@/lib/auth-client'
import { FilterSelect } from '@/components/shared/list-filters'

interface EditDocumentDialogProps {
  document: DocumentMetadata
  open: boolean
  onClose: () => void
  onUpdate: (doc: DocumentMetadata) => void
}

export function EditDocumentDialog({ document, open, onClose, onUpdate }: EditDocumentDialogProps) {
  const [form, setForm] = useState({
    company: document.company,
    documentType: document.documentType,
    lotStart: document.lotStart,
    lotEnd: document.lotEnd || '',
    product: document.product,
    material: document.material,
    specification: document.specification || '',
    shipmentCategory: document.shipmentCategory || '',
    floor: document.floor ? `${document.floor}층` : '',
    quantity: document.quantity?.toString() || '',
    quantityUnit: document.quantityUnit || 'Kg',
    issueDate: document.issueDate,
    note: document.note || '',
  })

  const [companies, setCompanies] = useState<string[]>([])
  const [materials, setMaterials] = useState<string[]>([])
  const [specifications, setSpecifications] = useState<string[]>([])
  const [products, setProducts] = useState<string[]>([])
  const [shipmentCategories, setShipmentCategories] = useState<string[]>([])
  const [recentCompanies, setRecentCompanies] = useState<string[]>([])
  const [recentMaterials, setRecentMaterials] = useState<string[]>([])
  const [recentSpecifications, setRecentSpecifications] = useState<string[]>([])
  const [recentProducts, setRecentProducts] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  // 문서유형은 고정 3종. 예전에 다른 유형으로 등록한 문서는 그 값도 보여 준다.
  const docTypeLabels = [...new Set([...SHEET_DOCUMENT_TYPES, document.documentType].map(documentTypeLabel))]
  
  useEffect(() => {
    if (!open) return

    setForm({
      company: document.company,
      documentType: document.documentType,
      lotStart: document.lotStart,
      lotEnd: document.lotEnd || '',
      product: document.product,
      material: document.material,
      specification: document.specification || '',
      shipmentCategory: document.shipmentCategory || '',
      floor: document.floor ? `${document.floor}층` : '',
      quantity: document.quantity?.toString() || '',
      quantityUnit: document.quantityUnit || 'Kg',
      issueDate: document.issueDate,
      note: document.note || '',
    })

    Promise.all([
      fetch('/api/config?name=companies').then(r => r.json()),
      fetch('/api/config?name=materials').then(r => r.json()),
      fetch('/api/config?name=specifications').then(r => r.json()),
      fetch('/api/config?name=products').then(r => r.json()),
      fetch('/api/config?name=shipment-categories').then(r => r.json()),
    ]).then(([c, m, s, p, sc]) => {
      setCompanies(c.data || [])
      setMaterials(m.data || [])
      setSpecifications(s.data || [])
      setProducts(p.data || [])
      const savedCategories = Array.isArray(sc.data) ? sc.data : []
      setShipmentCategories(form.shipmentCategory && !savedCategories.includes(form.shipmentCategory)
        ? [form.shipmentCategory, ...savedCategories]
        : savedCategories)
    
      // 최근 사용 5개
      setRecentCompanies((c.data || []).slice(0, 5))
      setRecentMaterials((m.data || []).slice(0, 5))
      setRecentSpecifications((s.data || []).slice(0, 5))
      setRecentProducts((p.data || []).slice(0, 5))
    })
  }, [open])

  const set = (key: keyof typeof form) => (val: string) =>
    setForm(prev => ({ ...prev, [key]: val }))

  const handleSave = async () => {
    if (!form.company || !form.documentType) {
      toast.error('업체명과 문서유형은 필수입니다.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/documents', {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          id: document.id,
          ...form,
          quantity: form.quantity ? Number(form.quantity) : undefined,
          quantityUnit: form.quantityUnit,
          lotEnd: form.lotEnd,
          specification: form.specification,
          shipmentCategory: form.shipmentCategory || undefined,
          floor: form.floor ? Number(form.floor.replace('층', '')) : undefined,
          note: form.note,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success('문서 정보가 수정되었습니다.')
      onUpdate({
        ...document,
        ...form,
        shipmentCategory: form.shipmentCategory as DocumentMetadata['shipmentCategory'],
        floor: form.floor ? Number(form.floor.replace('층', '')) as DocumentMetadata['floor'] : undefined,
        quantity: form.quantity ? Number(form.quantity) : undefined,
        quantityUnit: form.quantityUnit as DocumentMetadata['quantityUnit'],
      })
      notifyDataChanged('documents')
      onClose()
    } catch {
      toast.error('수정에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 gap-0.5 border-b border-border py-4 pl-5 pr-12">
          <DialogTitle className="text-lg font-extrabold">문서 정보 수정</DialogTitle>
          <p className="truncate text-xs text-muted-foreground" title={document.filename}>{document.filename}</p>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4">
          <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <h3 className="mb-3 text-sm font-bold">기본 정보</h3>
            <div className="grid grid-cols-2 gap-x-3 gap-y-3">
              <div className="space-y-1.5">
                <Label className="text-sm">업체명 <span className="text-destructive">*</span></Label>
                <SearchableCombobox
                  configName="companies"
                  options={companies}
                  recentOptions={recentCompanies}
                  value={form.company}
                  onChange={set('company')}
                  onOptionsChange={setCompanies}
                  placeholder="업체 선택..."
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm">문서유형 <span className="text-destructive">*</span></Label>
                <FilterSelect
                  compact
                  label="문서유형"
                  value={documentTypeLabel(form.documentType)}
                  options={docTypeLabels}
                  // 화면에는 '출하성적서'로 보이지만 저장값은 예전 이름('성적서') 그대로 둔다.
                  onChange={(value) => set('documentType')(normalizeSheetDocumentType(value) ?? value)}
                  className="h-10 w-full rounded-md"
                />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label className="text-sm">품목</Label>
                <SearchableCombobox
                  configName="products"
                  options={products}
                  recentOptions={recentProducts}
                  value={form.product}
                  onChange={set('product')}
                  onOptionsChange={setProducts}
                  placeholder="품목 선택..."
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <h3 className="mb-3 text-sm font-bold">LOT · 수량</h3>
            <div className="grid grid-cols-2 gap-x-3 gap-y-3">
              <div className="space-y-1.5">
                <Label className="text-sm">LOT 시작번호</Label>
                <Input className="h-10" value={form.lotStart} onChange={e => set('lotStart')(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm">LOT 종료번호</Label>
                <Input className="h-10" value={form.lotEnd} onChange={e => set('lotEnd')(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm">수량</Label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    value={form.quantity}
                    onChange={e => set('quantity')(e.target.value)}
                    className="h-10 min-w-0 flex-1"
                  />
                  <div className="w-24 shrink-0">
                    <FilterSelect compact label="수량 단위" className="h-10 w-full rounded-md" value={form.quantityUnit} options={['Kg', 'EA', 'R']} onChange={set('quantityUnit')} />
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm">발행일</Label>
                <Input className="h-10" value={form.issueDate} onChange={e => set('issueDate')(e.target.value)} placeholder="예: 2025-07-07 또는 25.07.07" />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <h3 className="mb-3 text-sm font-bold">도금 정보</h3>
            <div className="grid grid-cols-2 gap-x-3 gap-y-3">
              <div className="space-y-1.5">
                <Label className="text-sm">재질</Label>
                <SearchableCombobox
                  configName="materials"
                  options={materials}
                  recentOptions={recentMaterials}
                  value={form.material}
                  onChange={set('material')}
                  onOptionsChange={setMaterials}
                  placeholder="재질 선택..."
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm">도금 종류</Label>
                <SearchableCombobox
                  configName="shipment-categories"
                  options={shipmentCategories}
                  recentOptions={shipmentCategories.slice(0, 5)}
                  onOptionsChange={setShipmentCategories}
                  value={form.shipmentCategory}
                  onChange={set('shipmentCategory')}
                  placeholder="도금 종류 선택..."
                />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label className="text-sm">도금사양</Label>
                <SearchableCombobox
                  configName="specifications"
                  options={specifications}
                  recentOptions={recentSpecifications}
                  value={form.specification}
                  onChange={set('specification')}
                  onOptionsChange={setSpecifications}
                  placeholder="사양 선택..."
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm">층</Label>
                <SearchableCombobox
                  configName="shipment-floor"
                  options={['1층', '2층', '3층']}
                  recentOptions={['1층', '2층', '3층']}
                  value={form.floor}
                  onChange={set('floor')}
                  placeholder="층 선택..."
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <h3 className="mb-3 text-sm font-bold">비고</h3>
            <div className="grid grid-cols-2 gap-x-3 gap-y-3">
              <div className="col-span-2 space-y-1.5">
                <Label className="sr-only">비고</Label>
                <Textarea value={form.note} onChange={e => set('note')(e.target.value)} rows={2} />
              </div>
            </div>
          </section>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="outline" className="h-10 px-5" onClick={onClose}>취소</Button>
          <Button className="h-10 px-8" onClick={handleSave} disabled={saving}>
            {saving ? '저장 중...' : '저장'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
