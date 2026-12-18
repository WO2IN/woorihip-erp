'use client'

import { Fragment, useState, useEffect, useCallback, useMemo } from 'react'
import { Folder, FolderOpen, ChevronRight, ChevronDown, Building2, Package, Layers, Tag, Calendar, LayoutGrid, List, SortAsc, SortDesc, FileText, CheckSquare, Download, Trash2, Search, X, RefreshCw, RotateCcw, PanelLeftClose, PanelLeftOpen, Upload } from 'lucide-react'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { BAND_BUTTON_PRIMARY, PAGE_SHELL, PageHeader } from '@/components/shared/page-header'
import { Input } from '@/components/ui/input'
import { MultiSelect } from '@/components/ui/multi-select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDeleteDialog } from '@/components/shared/confirm-delete-dialog'
import { DocumentMetadata } from '@/lib/types'
import { FileCard } from './file-card'
import { SHEET_DOCUMENT_TYPES, documentDownloadName, documentTypeLabel } from '@/lib/file-types'
import { FilePreviewDrawer } from './file-preview-drawer'
import { cn } from '@/lib/utils'
import { chosungSearch, getFirstChosung } from '@/lib/korean'
import { useDataChanged } from '@/lib/data-events'
import { useAuth } from '@/components/auth/auth-context'
import { toast } from 'sonner'
import { searchText } from '@/lib/product-name'
import { Level, docNavYear, SortField, SortDir, ListHeader } from '@/components/explorer/explorer-parts'

interface ExplorerViewProps {
  initialCompany?: string
  initialDocType?: string
}

/** 필터 종류별 색. 버튼은 글자색만, 아래 고른 값 태그는 연한 배경까지 쓴다. */
const FILTER_COLORS = {
  company: { text: 'text-blue-700 dark:text-blue-300', tag: 'bg-blue-100 dark:bg-blue-400/15' },
  product: { text: 'text-emerald-700 dark:text-emerald-300', tag: 'bg-emerald-100 dark:bg-emerald-400/15' },
  material: { text: 'text-violet-700 dark:text-violet-300', tag: 'bg-violet-100 dark:bg-violet-400/15' },
  spec: { text: 'text-amber-700 dark:text-amber-300', tag: 'bg-amber-100 dark:bg-amber-400/15' },
  date: { text: 'text-rose-700 dark:text-rose-300', tag: 'bg-rose-100 dark:bg-rose-400/15' },
}

export function ExplorerView({ initialCompany, initialDocType }: ExplorerViewProps = {}) {
  const { user } = useAuth()
  const canDelete = user?.role === 'editor' || user?.role === 'admin'
  const [allDocs, setAllDocs] = useState<DocumentMetadata[]>([])
  const [companies, setCompanies] = useState<string[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const [sidebarOpen, setSidebarOpen] = useState(true)

  // Sidebar state


  // Navigation — 세 상태를 하나의 객체로 관리하여 항상 원자적으로 업데이트
  const [nav, setNav] = useState<{
    company: string | null
    docType: string | null
    year: string | null
  }>({
    company: initialCompany ?? null,
    docType: initialDocType ?? null,
    year: null,
  })

  const selectedCompany = nav.company
  const selectedDocType = nav.docType
  const selectedYear = nav.year

  // View
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list')
  const [sortField, setSortField] = useState<SortField>('issueDate')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const handleListSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDir('asc')
    }
  }
  const [previewDoc, setPreviewDoc] = useState<DocumentMetadata | null>(null)

  // Search
  const [query, setQuery] = useState('')

  const [selectedCompanies, setSelectedCompanies] = useState<string[]>([])
  const [selectedDocTypes, setSelectedDocTypes] = useState<string[]>([])
  const [selectedProducts, setSelectedProducts] = useState<string[]>([])
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([])
  const [selectedSpecifications, setSelectedSpecifications] = useState<string[]>([])

  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  
  const [selectedDocs, setSelectedDocs] = useState<string[]>([])
  const [downloading, setDownloading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    const [docsRes, compRes] = await Promise.all([
      fetch('/api/documents', { cache: 'no-store' }).then(r => r.json()),
      fetch('/api/config?name=companies', { cache: 'no-store' }).then(r => r.json()),
    ])
    setAllDocs(docsRes.data || [])
    setCompanies(compRes.data || [])
    setLoading(false)
  }, [])

  const handleRefresh = async () => {
    setRefreshing(true)
  
    try {
      await loadData()
      toast.success('데이터를 새로고침했습니다.')
    } catch {
      toast.error('새로고침 실패')
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => { loadData() }, [loadData])

  useDataChanged(() => { loadData() }, [loadData])

  // 사이드바 트리(쿼리 파라미터)에서 업체/문서유형 선택 시 nav 동기화
  useEffect(() => {
    const company = initialCompany ?? null
    const docType = initialDocType ?? null
    setNav(prev => {
      if (prev.company === company && prev.docType === docType) return prev
      return { company, docType, year: null }
    })
  }, [initialCompany, initialDocType])

  // --- Sidebar: filtered companies ---
  // --- Content level ---
  const level: Level | null = selectedCompany
    ? selectedDocType
      ? selectedYear ? 'files' : 'year'
      : selectedYear === 'ALL' ? 'files' : 'docType'
    : null

  // 업체 변경 시 하위 상태를 동일 렌더 사이클에서 원자적으로 초기화
  const handleSelectCompany = (c: string) => {
    if (c === selectedCompany) return
  
    setSelectedDocs([])
  
    setNav({
      company: c,
      docType: null,
      year: null
    })
  }

  // useCallback → useMemo: 렌더마다 함수를 중복 호출하지 않고 결과값을 메모이제이션
  const docTypesForCompany = useMemo(() => {
    if (!selectedCompany) return []
    const docs = allDocs.filter(d => d.company === selectedCompany)
    // 수입검사성적서·이력카드·출하성적서 순서가 먼저이고, 그 뒤에 예전에 등록한 다른 유형이 온다.
    const types = [...new Set([...SHEET_DOCUMENT_TYPES, ...docs.map(d => d.documentType)])]
    return types
      .filter(dt => docs.some(d => d.documentType === dt))
      .map(dt => ({ name: dt, count: docs.filter(d => d.documentType === dt).length }))
  }, [allDocs, selectedCompany])

  const yearsForDocType = useMemo(() => {
    if (!selectedCompany || !selectedDocType) return []
    const docs = allDocs.filter(d => d.company === selectedCompany && d.documentType === selectedDocType)
    const years = [...new Set(docs.map(docNavYear))].sort((a, b) => Number(b) - Number(a))
    return years.map(y => ({ year: y, count: docs.filter(d => docNavYear(d) === y).length }))
  }, [allDocs, selectedCompany, selectedDocType])

  const matchedDocs = useMemo(() => {
    const keyword = query.trim().toLowerCase()
  
    const docs = allDocs.filter(d => {

      const issueDate = d.issueDate
        ? d.issueDate.replace(/[^0-9]/g, '')
        : ''

      const start = startDate.replace(/-/g, '')
      const end = endDate.replace(/-/g, '')
      return (
        // 트리 선택
        (!selectedCompany ||
          d.company === selectedCompany)
        &&
        (!selectedDocType ||
          d.documentType === selectedDocType)
        &&
        (!selectedYear ||
          selectedYear === 'ALL' ||
          docNavYear(d) === selectedYear)
        &&
        // 업체 필터
        (
          selectedCompanies.length === 0 ||
          selectedCompanies.includes(d.company)
        )
        &&
        // 문서유형 필터
        (
          selectedDocTypes.length === 0 ||
          selectedDocTypes.includes(d.documentType)
        )
        &&
        // 품목
        (
          selectedProducts.length === 0 ||
          selectedProducts.includes(d.product)
        )
        &&
        // 재질
        (
          selectedMaterials.length === 0 ||
          selectedMaterials.includes(d.material)
        )
        &&
        // 규격
        (
          selectedSpecifications.length === 0 ||
          selectedSpecifications.includes(d.specification ?? '')
        )
        &&
        // 시작일
        (
          !start ||
          issueDate >= start
        )
        &&
        // 종료일
        (
          !end ||
          issueDate <= end
        )
        &&
        // 통합 검색창
        (
          !keyword ||
          searchText(d.filename ?? '').includes(searchText(keyword)) ||
          searchText(d.originalName ?? '').includes(searchText(keyword)) ||
          d.company?.toLowerCase().includes(keyword) ||
          d.documentType?.toLowerCase().includes(keyword) ||
          documentTypeLabel(d.documentType).toLowerCase().includes(keyword) ||
          searchText(d.product ?? '').includes(searchText(keyword)) ||
          d.material?.toLowerCase().includes(keyword) ||
          d.specification?.toLowerCase().includes(keyword) ||
          d.lotStart?.toLowerCase().includes(keyword) ||
          d.lotEnd?.toLowerCase().includes(keyword) ||
          d.note?.toLowerCase().includes(keyword)
        )
      )
    })
  
    return docs.sort((a, b) => {
      let va: string | number = ''
      let vb: string | number = ''
    
      switch (sortField) {
        case 'filename':
          va = a.originalName || a.filename || ''
          vb = b.originalName || b.filename || ''
          break
    
        case 'documentType':
          va = a.documentType || ''
          vb = b.documentType || ''
          break
        
        case 'product':
          va = a.product || ''
          vb = b.product || ''
          break
        
        case 'lot':
          va = a.lotStart || ''
          vb = b.lotStart || ''
          break
    
        case 'issueDate':
          va = Number(String(a.issueDate || '').replace(/[^0-9]/g, '').slice(0, 8)) || 0
          vb = Number(String(b.issueDate || '').replace(/[^0-9]/g, '').slice(0, 8)) || 0
          break
    
        case 'quantity':
          va = a.quantity || 0
          vb = b.quantity || 0
          break
    
        case 'company':
          va = a.company || ''
          vb = b.company || ''
          break
      }
    
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va
      }
    
      return sortDir === 'asc'
        ? String(va).localeCompare(String(vb), 'ko-KR', { numeric: true })
        : String(vb).localeCompare(String(va), 'ko-KR', { numeric: true })
    })
  }, [
    allDocs,
   
    selectedCompany,
    selectedDocType,
    selectedYear,
   
    selectedCompanies,
    selectedDocTypes,
    selectedProducts,
    selectedMaterials,
    selectedSpecifications,
   
    startDate,
    endDate,
   
    sortField,
    sortDir,
   
    query
   ])

  // 같은 입고에서 나온 서류(이력카드 등)는 연도 폴더 안의 'LOT 범위' 폴더(예: 20261202-01 ~ 08)로 모은다.
  // 검색·필터를 쓰는 중이면 폴더 없이 걸린 문서를 그대로 보여 준다.
  const [lotGroup, setLotGroup] = useState<string | null>(null)
  useEffect(() => { setLotGroup(null) }, [selectedCompany, selectedDocType, selectedYear])
  const noFilters = !query.trim() && !startDate && !endDate
    && selectedCompanies.length === 0 && selectedDocTypes.length === 0 && selectedProducts.length === 0
    && selectedMaterials.length === 0 && selectedSpecifications.length === 0
  const groupingOn = !!selectedCompany && !!selectedDocType && !lotGroup && noFilters
  const lotGroups = useMemo(() => {
    if (!groupingOn) return []
    const map = new Map<string, number>()
    for (const doc of matchedDocs) if (doc.lotGroup) map.set(doc.lotGroup, (map.get(doc.lotGroup) ?? 0) + 1)
    return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.name.localeCompare(a.name, 'ko-KR', { numeric: true }))
  }, [matchedDocs, groupingOn])
  const filteredDocs = useMemo(
    () => lotGroup ? matchedDocs.filter(doc => doc.lotGroup === lotGroup) : groupingOn ? matchedDocs.filter(doc => !doc.lotGroup) : matchedDocs,
    [matchedDocs, lotGroup, groupingOn],
  )

  const cascadingOptions = useMemo(() => {
    const matches = (doc: DocumentMetadata, excluded: 'company' | 'documentType' | 'product' | 'material' | 'specification') => {
      if (excluded !== 'company' && selectedCompanies.length > 0 && !selectedCompanies.includes(doc.company)) return false
      if (excluded !== 'documentType' && selectedDocTypes.length > 0 && !selectedDocTypes.includes(doc.documentType)) return false
      if (excluded !== 'product' && selectedProducts.length > 0 && !selectedProducts.includes(doc.product)) return false
      if (excluded !== 'material' && selectedMaterials.length > 0 && !selectedMaterials.includes(doc.material)) return false
      if (excluded !== 'specification' && selectedSpecifications.length > 0 && !selectedSpecifications.includes(doc.specification ?? '')) return false
      return true
    }

    // 보고 있는 업체·유형·연도 안에 있는 값만 선택지로 보여 준다
    const inView = (doc: DocumentMetadata) =>
      (!selectedCompany || doc.company === selectedCompany)
      && (!selectedDocType || doc.documentType === selectedDocType)
      && (!selectedYear || selectedYear === 'ALL' || docNavYear(doc) === selectedYear)

    const values = (excluded: Parameters<typeof matches>[1], field: keyof DocumentMetadata) =>
      [...new Set(allDocs.filter(doc => inView(doc) && matches(doc, excluded)).map(doc => String(doc[field] ?? '')).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'ko-KR', { numeric: true }))

    return {
      companies: values('company', 'company'),
      docTypes: values('documentType', 'documentType'),
      products: values('product', 'product'),
      materials: values('material', 'material'),
      specifications: values('specification', 'specification'),
    }
  }, [allDocs, selectedCompany, selectedDocType, selectedYear, selectedCompanies, selectedDocTypes, selectedProducts, selectedMaterials, selectedSpecifications])

  // 다른 업체로 옮기면 전에 고른 필터는 맞지 않으므로 비운다
  useEffect(() => {
    setSelectedCompanies([])
    setSelectedProducts([])
    setSelectedMaterials([])
    setSelectedSpecifications([])
  }, [selectedCompany])

  const handleDeleteDoc = (id: string) => {

    setAllDocs(prev =>
      prev.filter(d => d.id !== id)
    )
   
    setSelectedDocs(prev =>
      prev.filter(v => v !== id)
   )
   
   }
  const handleUpdateDoc = (updated: DocumentMetadata) =>
    setAllDocs(prev => prev.map(d => d.id === updated.id ? updated : d))

  const downloadSingleDocument = (doc: DocumentMetadata) => {
    const downloadName = documentDownloadName(doc)
    const a = document.createElement('a')

    a.href =
      `/api/file?path=${encodeURIComponent(doc.storagePath)}&download=true&downloadName=${encodeURIComponent(downloadName)}`
    a.download = downloadName
    a.click()
  }
  
  
  const downloadDocuments = async (
    docs: DocumentMetadata[]
  ) => {
  
    if (docs.length === 0) return
  
  
    if (docs.length === 1) {
      downloadSingleDocument(docs[0])
      return
    }
  
  
    setDownloading(true)
  
    try {
  
      const res = await fetch('/api/download-zip', {
        method:'POST',
        headers:{
          'Content-Type':'application/json'
        },
        body:JSON.stringify({
          ids:docs.map(doc=>doc.id)
        })
      })
  
  
      if(!res.ok){
        toast.error('다운로드 실패')
        return
      }
  
  
      const blob = await res.blob()
  
      const url = window.URL.createObjectURL(blob)
  
      const a = document.createElement('a')
  
      a.href=url
      a.download='documents.zip'
  
      a.click()
  
      window.URL.revokeObjectURL(url)
  
  
    } catch {
  
      toast.error('다운로드 실패')
  
    } finally {
  
      setDownloading(false)
  
    }
  }

  const handleDeleteSelected = async () => {
    setDeleting(true)
  
    try {
      const ids = [...selectedDocs]

      const responses = await Promise.all(
        ids.map(id =>
          fetch(`/api/documents/${id}`, {
            method: 'DELETE',
          })
        )
      )
  
      const failedCount =
        responses.filter(res => !res.ok).length
  
      const successCount =
        ids.length - failedCount
  
  
      if (successCount === 0) {
        toast.error('삭제에 실패했습니다.')
        setDeleteOpen(false)
        return
      }
  
  
      setAllDocs(prev =>
        prev.filter(doc => !ids.includes(doc.id))
      )
  
      setSelectedDocs([])
  
  
      if (failedCount > 0) {
        toast.error(
          `${successCount}건 삭제, ${failedCount}건 실패`
        )
      } else {
        toast.success(
          `${successCount}건의 문서가 삭제되었습니다.`
        )
      }
  
  
    } catch {
      toast.error('삭제 실패')
    } finally {
      setDeleting(false)
      setDeleteOpen(false)
    }
  }

  const toggleSelectDoc = (id: string) => {
    setSelectedDocs(prev =>
      prev.includes(id)
        ? prev.filter(v => v !== id)
        : [...prev, id]
    )
  }
  
  
  const toggleSelectAll = () => {
    if (selectedDocs.length === filteredDocs.length) {
      setSelectedDocs([])
    } else {
      setSelectedDocs(filteredDocs.map(doc => doc.id))
    }
  }
  
  
  const selectedDocuments = filteredDocs.filter(doc =>
    selectedDocs.includes(doc.id)
  )
  const allSelected = filteredDocs.length > 0 && selectedDocs.length === filteredDocs.length

  const [companySearch, setCompanySearch] = useState('')

  const docCount = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const d of allDocs) {
      counts[d.company] = (counts[d.company] || 0) + 1
    }
    return counts
  }, [allDocs])

  const visibleCompanies = useMemo(() => {
    const keyword = companySearch.trim()
    const matched = !keyword ? companies : companies.filter(company =>
      company.toLowerCase().includes(keyword.toLowerCase()) || chosungSearch(company, keyword)
    )
    return [...matched].sort((a, b) => a.localeCompare(b, 'ko'))
  }, [companies, companySearch])

  const monthCount = useMemo(() => {
    const now = new Date()
    const prefix = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
    return allDocs.filter(doc => String(doc.issueDate || '').replace(/[^0-9]/g, '').startsWith(prefix)).length
  }, [allDocs])

  const docTypeCounts = useMemo(() => {
    const scoped = selectedCompany ? allDocs.filter(doc => doc.company === selectedCompany) : allDocs
    const counts = new Map<string, number>()
    for (const doc of scoped) counts.set(doc.documentType, (counts.get(doc.documentType) || 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1])
  }, [allDocs, selectedCompany])

  const filterChips = [
    ...selectedCompanies.map(value => ({ color: cn(FILTER_COLORS.company.tag, FILTER_COLORS.company.text), key: `company-${value}`, label: value, clear: () => setSelectedCompanies(prev => prev.filter(v => v !== value)) })),
    ...selectedProducts.map(value => ({ color: cn(FILTER_COLORS.product.tag, FILTER_COLORS.product.text), key: `product-${value}`, label: value, clear: () => setSelectedProducts(prev => prev.filter(v => v !== value)) })),
    ...selectedMaterials.map(value => ({ color: cn(FILTER_COLORS.material.tag, FILTER_COLORS.material.text), key: `material-${value}`, label: value, clear: () => setSelectedMaterials(prev => prev.filter(v => v !== value)) })),
    ...selectedSpecifications.map(value => ({ color: cn(FILTER_COLORS.spec.tag, FILTER_COLORS.spec.text), key: `spec-${value}`, label: value, clear: () => setSelectedSpecifications(prev => prev.filter(v => v !== value)) })),
    ...(startDate || endDate ? [{ color: cn(FILTER_COLORS.date.tag, FILTER_COLORS.date.text), key: 'date', label: `${startDate || '처음'} ~ ${endDate || '오늘'}`, clear: () => { setStartDate(''); setEndDate('') } }] : []),
  ]
  const activeFilterCount = filterChips.length

  const clearFilters = () => {
    setSelectedCompanies([])
    setSelectedDocTypes([])
    setSelectedProducts([])
    setSelectedMaterials([])
    setSelectedSpecifications([])
    setStartDate('')
    setEndDate('')
  }

  // 업체 안에서 유형 칩을 누르면 그 폴더로 바로 간다 (연도는 전체로 열어 문서가 바로 보이게 한다)
  const goNav = (next: { company: string | null; docType: string | null; year: string | null }) => {
    setSelectedDocs([])
    setNav(next)
  }

  const goHome = () => {
    setSelectedDocs([])
    setNav({ company: null, docType: null, year: null })
  }

  // Breadcrumb back navigation — setNav으로 원자적 업데이트
  const breadcrumbs = [
    selectedCompany ? {
      label: selectedCompany,
      action: selectedDocType || selectedYear ? () => setNav(n => ({ ...n, docType: null, year: null })) : undefined
    } : null,
    selectedDocType ? {
      label: documentTypeLabel(selectedDocType),
      action: selectedYear ? () => setNav(n => ({ ...n, year: null })) : undefined
    } : selectedYear ? { label: '전체 유형', action: undefined } : null,
    selectedDocType && selectedYear ? { label: selectedYear === 'ALL' ? '전체 연도' : `${selectedYear}년`, action: lotGroup ? () => setLotGroup(null) : undefined } : null,
    selectedDocType && selectedYear && lotGroup ? { label: lotGroup, action: undefined } : null,
  ].filter(Boolean) as { label: string; action: (() => void) | undefined }[]

  const showDocs = !selectedCompany || level === 'files'

  const docList = filteredDocs.length === 0 ? (
    <div className="flex h-56 flex-col items-center justify-center gap-3 text-muted-foreground">
      <FileText className="h-12 w-12 opacity-25" />
      <p className="text-sm">{query || activeFilterCount || selectedDocTypes.length ? '조건에 맞는 문서가 없습니다.' : '등록된 문서가 없습니다.'}</p>
      {(query || activeFilterCount > 0 || selectedDocTypes.length > 0) && (
        <Button variant="outline" size="sm" onClick={() => { setQuery(''); clearFilters() }}>
          검색 조건 지우기
        </Button>
      )}
    </div>
  ) : viewMode === 'grid' ? (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {filteredDocs.map(doc => (
        <FileCard
          key={doc.id}
          document={doc}
          onPreview={setPreviewDoc}
          onDelete={handleDeleteDoc}
          viewMode="grid"
          selected={selectedDocs.includes(doc.id)}
          onSelect={() => toggleSelectDoc(doc.id)}
        />
      ))}
    </div>
  ) : (
    <div className="min-w-[880px] space-y-2">
      <ListHeader
        handleListSort={handleListSort}
        sortField={sortField}
        sortDir={sortDir}
        allSelected={allSelected}
        onToggleAll={toggleSelectAll}
      />
      {filteredDocs.map(doc => (
        <FileCard
          key={doc.id}
          document={doc}
          onPreview={setPreviewDoc}
          onDelete={handleDeleteDoc}
          viewMode="list"
          selected={selectedDocs.includes(doc.id)}
          onSelect={() => toggleSelectDoc(doc.id)}
        />
      ))}
    </div>
  )

  return (
    <div className={cn(PAGE_SHELL, 'flex min-h-[28rem] flex-1 flex-col gap-4 overflow-hidden pb-4 sm:pb-4 -mb-8')}>
      <PageHeader
        className="shrink-0"
        tone="teal"
        icon={FileText}
        eyebrow="DOCUMENTS · 문서관리"
        title="문서관리"
        stat={{
          label: '전체 문서',
          value: allDocs.length.toLocaleString(),
          unit: '건',
          sub: `이번 달 ${monthCount.toLocaleString()}건 · 업체 ${companies.length}곳`,
        }}
        actions={canDelete && (
          <Link href="/upload" className={cn(buttonVariants(), BAND_BUTTON_PRIMARY, 'h-10 gap-2 px-4')}>
            <Upload className="h-4 w-4" /> 문서 등록
          </Link>
        )}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        {/* ──── 업체 목록 ──── */}
        <aside
          className={cn(
            'flex shrink-0 flex-col border-r border-border bg-muted/20 transition-all duration-300',
            sidebarOpen ? 'w-64' : 'w-12'
          )}
        >
          <div className={cn('flex items-center gap-2 h-[63px] shrink-0 border-b border-border px-3', !sidebarOpen && 'justify-center px-0')}>
            {sidebarOpen && (
              <p className="flex-1 text-sm font-bold text-foreground">
                업체 <span className="ml-1 font-medium text-muted-foreground">{visibleCompanies.length}</span>
              </p>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              title={sidebarOpen ? '업체 목록 접기' : '업체 목록 펼치기'}
              onClick={() => setSidebarOpen(prev => !prev)}
            >
              {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </Button>
          </div>

          {sidebarOpen && (
            <div className="border-b border-border px-3 py-2.5">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={companySearch}
                  onChange={e => setCompanySearch(e.target.value)}
                  placeholder="업체 검색 (초성 가능)"
                  className="h-8 pl-8 text-sm"
                />
              </div>
            </div>
          )}

          {sidebarOpen && (
            <div className="flex-1 overflow-y-auto p-1.5">
              <button
                type="button"
                onClick={goHome}
                className={cn(
                  'relative flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                  !selectedCompany ? 'bg-primary/10 font-bold text-primary before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-primary' : 'font-semibold text-foreground hover:bg-accent'
                )}
              >
                <span className="flex-1">전체 문서</span>
                <span className="text-xs tabular-nums text-muted-foreground">{allDocs.length}</span>
              </button>
              {loading ? (
                <div className="space-y-1 pt-1">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} className="h-8 w-full rounded-lg" />
                  ))}
                </div>
              ) : visibleCompanies.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-muted-foreground">검색 결과 없음</p>
              ) : (
                visibleCompanies.map((c, i) => {
                  const isSelected = c === selectedCompany
                  const count = docCount[c] || 0
                  // 가나다순 목록에서 첫 초성이 바뀌는 곳에 묶음 제목을 둔다 (겹자음은 홑자음에 합친다)
                  const head = (name: string) => {
                    const first = getFirstChosung(name).toUpperCase()
                    return ({ ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ' } as Record<string, string>)[first] ?? first
                  }
                  return (
                    <Fragment key={c}>
                      {(i === 0 || head(visibleCompanies[i - 1]) !== head(c)) && (
                        <p className="flex items-center gap-2 px-1.5 pb-1 pt-3 after:h-px after:flex-1 after:bg-border"><span className="flex size-6 items-center justify-center rounded-md bg-slate-600 text-[13px] font-bold text-white dark:bg-slate-300 dark:text-slate-900">{head(c)}</span></p>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSelectCompany(c)}
                        className={cn(
                          'relative flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition-colors',
                          isSelected ? 'bg-primary/10 font-bold text-primary before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-primary' : 'text-foreground hover:bg-accent'
                        )}
                      >
                        <span className="flex-1 truncate font-medium">{c}</span>
                        {count > 0 && <span className="text-xs tabular-nums text-muted-foreground">{count}</span>}
                      </button>
                    </Fragment>
                  )
                })
              )}
            </div>
          )}
        </aside>

        {/* ──── 본문 ──── */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-border">
            <div className="flex min-h-[63px] flex-wrap items-center gap-2 border-b border-border px-4 py-3">
              <nav className="flex min-w-0 shrink-0 items-center gap-1 whitespace-nowrap text-sm">
                <button
                  type="button"
                  onClick={goHome}
                  className={cn('rounded-md px-1.5 py-0.5', breadcrumbs.length ? 'text-primary hover:bg-primary/10' : 'font-bold text-foreground')}
                >
                  전체 문서
                </button>
                {breadcrumbs.map((item, i) => (
                  <div key={i} className="flex min-w-0 items-center gap-1">
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    {item.action ? (
                      <button type="button" onClick={item.action} className="max-w-[160px] truncate rounded-md px-1.5 py-0.5 text-primary hover:bg-primary/10">
                        {item.label}
                      </button>
                    ) : (
                      <span className="max-w-[160px] truncate px-1.5 font-bold text-foreground">{item.label}</span>
                    )}
                  </div>
                ))}
              </nav>

              <div className="ml-auto flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
                <div className="relative min-w-[200px] max-w-md flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="업체, 품목, LOT, 비고로 검색"
                    className="h-9 pl-9 pr-8"
                  />
                  {query && (
                    <button type="button" onClick={() => setQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2" aria-label="검색어 지우기">
                      <X className="h-4 w-4 text-muted-foreground" />
                    </button>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  title="데이터 새로고침"
                >
                  <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                </Button>
                <div className="flex overflow-hidden rounded-md border border-border">
                  <Button
                    variant={viewMode === 'list' ? 'default' : 'ghost'}
                    size="icon"
                    className="h-9 w-9 rounded-none"
                    title="목록 보기"
                    onClick={() => setViewMode('list')}
                  >
                    <List className="h-4 w-4" />
                  </Button>
                  <Button
                    variant={viewMode === 'grid' ? 'default' : 'ghost'}
                    size="icon"
                    className="h-9 w-9 rounded-none"
                    title="카드 보기"
                    onClick={() => setViewMode('grid')}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex min-h-[52px] flex-wrap items-center gap-1 px-2.5 py-2.5">
              {!selectedCompany && <MultiSelect label="업체" activeClassName={FILTER_COLORS.company.text} icon={<Building2 className="h-4 w-4 shrink-0" />} options={cascadingOptions.companies} value={selectedCompanies} onChange={setSelectedCompanies} />}
              <MultiSelect label="품목" activeClassName={FILTER_COLORS.product.text} icon={<Package className="h-4 w-4 shrink-0" />} options={cascadingOptions.products} value={selectedProducts} onChange={setSelectedProducts} />
              <MultiSelect label="재질" activeClassName={FILTER_COLORS.material.text} icon={<Layers className="h-4 w-4 shrink-0" />} options={cascadingOptions.materials} value={selectedMaterials} onChange={setSelectedMaterials} />
              <MultiSelect label="규격" activeClassName={FILTER_COLORS.spec.text} icon={<Tag className="h-4 w-4 shrink-0" />} options={cascadingOptions.specifications} value={selectedSpecifications} onChange={setSelectedSpecifications} />
              <Popover>
                <PopoverTrigger className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition-colors hover:bg-muted ${startDate || endDate ? FILTER_COLORS.date.text : 'text-muted-foreground hover:text-foreground'}`}>
                  <Calendar className="h-4 w-4" />발행일<ChevronDown className="h-4 w-4 opacity-50" />
                </PopoverTrigger>
                <PopoverContent align="start" className="w-auto p-3">
                  <div className="flex items-center gap-2">
                    <Input type="date" aria-label="발행일 시작" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-40" />
                    <span className="text-muted-foreground">~</span>
                    <Input type="date" aria-label="발행일 종료" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-40" />
                  </div>
                </PopoverContent>
              </Popover>
              {filterChips.length > 0 && (
                <Button variant="outline" size="sm" className="ml-auto h-8 gap-1.5" onClick={clearFilters}>
                  <RotateCcw className="h-3.5 w-3.5" /> 필터 지우기
                </Button>
              )}
            </div>

            {filterChips.length > 0 && (
              <div className="flex max-h-24 flex-wrap items-center gap-1.5 overflow-y-auto px-4 pb-2.5">
                {filterChips.map(chip => (
                  <span key={chip.key} className={cn('inline-flex h-7 items-center gap-1 rounded-full pl-3 pr-1.5 text-xs font-semibold', chip.color)}>
                    {chip.label}
                    <button type="button" onClick={chip.clear} className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/15" aria-label={`${chip.label} 지우기`}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {selectedCompany && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => goNav({ company: selectedCompany, docType: null, year: 'ALL' })}
                  className={cn(
                    'h-7 rounded-full border px-3 text-xs font-semibold transition-colors',
                    !selectedDocType
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground'
                  )}
                >
                  전체 유형
                </button>
                {docTypeCounts.map(([type, count]) => {
                  const active = selectedDocType === type
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => goNav({ company: selectedCompany, docType: type, year: 'ALL' })}
                      className={cn(
                        'h-7 rounded-full border px-3 text-xs font-semibold transition-colors',
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-foreground hover:border-primary/40'
                      )}
                    >
                      {documentTypeLabel(type)} <span className={cn('ml-0.5 tabular-nums', active ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{count}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {showDocs && selectedDocs.length > 0 && (
              <div className="mx-4 mb-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-1.5">
                <span className="text-sm font-bold text-primary">{selectedDocs.length}개 선택됨</span>
                <Button size="sm" className="h-8 gap-1.5" disabled={downloading} onClick={() => downloadDocuments(selectedDocuments)}>
                  <Download className="h-4 w-4" />
                  {downloading ? '압축 중...' : selectedDocs.length > 1 ? 'ZIP 다운로드' : '다운로드'}
                </Button>
                {canDelete && (
                  <Button size="sm" variant="outline" className="h-8 gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10" disabled={deleting} onClick={() => setDeleteOpen(true)}>
                    <Trash2 className="h-4 w-4" /> 삭제
                  </Button>
                )}
                <Button size="sm" variant="ghost" className="ml-auto h-8" onClick={() => setSelectedDocs([])}>
                  선택 해제
                </Button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-auto p-4">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
              </div>
            ) : showDocs ? (
              <>
                {viewMode === 'grid' && selectedDocs.length === 0 && (
                  <div className="mb-3 flex min-h-9 items-center gap-2">
                    <Button variant="ghost" size="sm" className="h-8 gap-1.5" onClick={toggleSelectAll} disabled={filteredDocs.length === 0}>
                      <CheckSquare className="h-4 w-4" /> 전체 선택
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto h-8 gap-1.5"
                      onClick={() => {
                        if (sortField === 'issueDate' && sortDir === 'desc') {
                          setSortDir('asc')
                        } else if (sortField === 'issueDate') {
                          setSortField('company')
                          setSortDir('asc')
                        } else {
                          setSortField('issueDate')
                          setSortDir('desc')
                        }
                      }}
                    >
                      {sortField === 'issueDate'
                        ? sortDir === 'desc'
                          ? <><SortDesc className="h-4 w-4" /> 최신순</>
                          : <><SortAsc className="h-4 w-4" /> 오래된순</>
                        : <><SortAsc className="h-4 w-4" /> 업체순</>}
                    </Button>
                  </div>
                )}
                {lotGroups.length > 0 && (
                  <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {lotGroups.map(group => (
                      <button
                        key={group.name}
                        type="button"
                        onClick={() => { setSelectedDocs([]); setLotGroup(group.name) }}
                        className="group flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 text-left transition-all hover:border-primary/40 hover:shadow-md"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/30">
                          <Folder className="h-5 w-5 text-amber-500" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-mono text-sm font-bold text-foreground">{group.name}</p>
                          <p className="text-xs text-muted-foreground">{group.count.toLocaleString()}장</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {lotGroups.length > 0 && filteredDocs.length === 0 ? null : docList}
              </>
            ) : level === 'docType' ? (
              docTypesForCompany.length === 0 ? (
                <div className="flex h-56 flex-col items-center justify-center gap-3 text-muted-foreground">
                  <FolderOpen className="h-12 w-12 opacity-25" />
                  <p className="text-sm">등록된 문서가 없습니다.</p>
                </div>
              ) : (
                <>
                  <p className="mb-3 text-sm text-muted-foreground">문서 유형을 고르세요.</p>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                    {docTypesForCompany.map(dt => (
                      <button
                        key={dt.name}
                        type="button"
                        onClick={() => {
                          setSelectedDocs([])
                          setNav(n => ({ ...n, docType: dt.name, year: null }))
                        }}
                        className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-left transition-all hover:border-primary/40 hover:shadow-md"
                      >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/30">
                          <FolderOpen className="h-5 w-5 text-blue-500" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-base font-bold text-foreground">{documentTypeLabel(dt.name)}</p>
                          <p className="text-sm text-muted-foreground">{dt.count.toLocaleString()}건</p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      </button>
                    ))}
                  </div>
                </>
              )
            ) : level === 'year' ? (
              <>
                <p className="mb-3 text-sm text-muted-foreground">연도를 고르세요.</p>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
                  {[
                    {
                      year: 'ALL',
                      label: '전체',
                      count: allDocs.filter(d => d.company === selectedCompany && d.documentType === selectedDocType).length,
                    },
                    ...yearsForDocType.map(item => ({ year: item.year, label: `${item.year}년`, count: item.count })),
                  ].map(item => (
                    <button
                      key={item.year}
                      type="button"
                      onClick={() => {
                        setSelectedDocs([])
                        setNav(n => ({ ...n, year: item.year }))
                      }}
                      className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-left transition-all hover:border-primary/40 hover:shadow-md"
                    >
                      <div className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                        item.year === 'ALL' ? 'bg-blue-50 dark:bg-blue-950/30' : 'bg-emerald-50 dark:bg-emerald-950/30'
                      )}>
                        {item.year === 'ALL'
                          ? <FolderOpen className="h-5 w-5 text-blue-500" />
                          : <Folder className="h-5 w-5 text-emerald-500" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-base font-bold text-foreground">{item.label}</p>
                        <p className="text-xs text-muted-foreground">{item.count.toLocaleString()}건</p>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <FilePreviewDrawer
        document={previewDoc}
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        onDelete={handleDeleteDoc}
        onUpdate={handleUpdateDoc}
      />

      <ConfirmDeleteDialog open={deleteOpen} onOpenChange={setDeleteOpen} title="문서 삭제" onConfirm={handleDeleteSelected}>
        선택한 {selectedDocs.length}개의 문서를 삭제하시겠습니까?
        <br />
        삭제 후에는 복구할 수 없습니다.
      </ConfirmDeleteDialog>
    </div>
  )
}
