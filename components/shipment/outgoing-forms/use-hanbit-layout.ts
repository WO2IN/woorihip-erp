'use client'

import { useEffect, useMemo, useState } from 'react'
import type { HanbitLayout } from '@/lib/hanbit-layout'

type Loaded = { layout: HanbitLayout | null; error: string }

/** 품명별로 한 번만 받아 서식 그리기와 측정값 입력 창이 같이 쓴다. */
const cache = new Map<string, Promise<Loaded>>()

function load(product: string) {
  let pending = cache.get(product)
  if (!pending) {
    pending = fetch(`/api/outgoing-reports/hanbit-layout?product=${encodeURIComponent(product)}`, { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        return response.ok ? { layout: body.data as HanbitLayout, error: '' } : { layout: null, error: body.error || '양식을 불러오지 못했습니다.' }
      })
      .catch(() => ({ layout: null, error: '양식을 불러오지 못했습니다.' }))
    // 실패한 것은 다음에 다시 받는다.
    pending.then((loaded) => { if (!loaded.layout) cache.delete(product) })
    cache.set(product, pending)
  }
  return pending
}

const listeners = new Set<() => void>()

/** 도면을 새로 넣은 뒤 다시 받게 한다 (열려 있는 서식·입력 창이 모두 다시 그린다). */
export function reloadHanbitLayout(product: string) {
  cache.delete(product)
  listeners.forEach((listener) => listener())
}

/** 품명(mm 규격)에 맞는 한빛 엑셀 양식 시트 모양. text(주소)로 양식 칸 글자를 읽는다. */
export function useHanbitLayout(product: string) {
  const [state, setState] = useState<Loaded & { product: string }>({ product: '', layout: null, error: '' })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const listener = () => setVersion((value) => value + 1)
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, [])
  useEffect(() => {
    let stop = false
    void load(product).then((loaded) => { if (!stop) setState({ product, ...loaded }) })
    return () => { stop = true }
  }, [product, version])

  const current = state.product === product ? state : { product, layout: null, error: '' }
  const text = useMemo(() => {
    const cells = new Map((current.layout?.cells ?? []).map((cell) => [cell.address, cell.text]))
    return (address: string) => cells.get(address) ?? ''
  }, [current.layout])
  return { layout: current.layout, error: current.error, text }
}
