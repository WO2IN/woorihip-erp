'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { docHTML, WORD_CSS } from '@/lib/iatf/forms'
import { getP, isCar, nextCarNo, setP, syncFind, type Audit, type DocKey } from '@/lib/iatf/model'
import { useIatf } from './store'

/**
 * 서식(A4) 한 종류를 그린다. 서식 HTML 은 lib/iatf/forms.ts 가 만들고,
 * 노란 칸 입력 · □/■ 누르기 · 사진 첨부는 여기서 받아 심사 데이터에 바로 넣는다.
 * 입력할 때마다 서식을 다시 그리면 커서가 튀므로, 서식은 종류·심사가 바뀌거나 사진을 넣을 때만 다시 그린다.
 */
export function FormDoc({ audit, kind, carIdx = null, docRef }: { audit: Audit; kind: DocKey; carIdx?: number | null; docRef?: React.RefObject<HTMLDivElement | null> }) {
  const { S, touch, commit } = useIatf()
  const innerRef = useRef<HTMLDivElement>(null)
  const ref = docRef ?? innerRef
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (ref.current) ref.current.innerHTML = docHTML(S, audit, kind, carIdx)
    // 입력 중에는 다시 그리지 않는다 (위 설명).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audit.id, kind, carIdx, nonce])

  function onInput(event: React.FormEvent<HTMLDivElement>) {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-b]')
    if (!target) return
    const path = target.dataset.b as string
    setP(audit, path, target.innerText.replace(/\n$/, ''))
    let match = path.match(/^finds\.(\d+)\.txt$/)
    if (match) audit.finds[+match[1]].txtEd = 1
    match = path.match(/^checks\.(\d+)\.items\.(\d+)\.res$/)
    if (match) {
      const item = audit.checks[+match[1]].items[+match[2]]
      if (item.ev === 'NO' || item.ev === '#') syncFind(audit, +match[1], +match[2])
    }
    touch()
  }

  function onClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    const img = target.closest<HTMLElement>('[data-img]')
    if (img) {
      pickImage((dataUrl) => {
        setP(audit, img.dataset.img as string, dataUrl)
        commit(undefined, true)
        setNonce((value) => value + 1)
        toast.success('사진을 첨부했습니다')
      })
      return
    }
    const box = target.closest<HTMLElement>('.ck')
    if (!box) return
    if (box.dataset.k) {
      const next = !getP(audit, box.dataset.k)
      setP(audit, box.dataset.k, next ? 1 : 0)
      box.textContent = (next ? '■' : '□') + (box.textContent ?? '').slice(1)
      // 심사유형 등은 다른 화면에도 보이므로 다시 그린다 (서식은 그대로).
      commit()
      return
    }
    const path = box.dataset.r as string
    const value = getP(audit, path) === box.dataset.v ? '' : box.dataset.v
    setP(audit, path, value)
    // CAR 등급을 바꿔 CAR 번호가 없으면 새로 붙인다.
    const grade = path.match(/^finds\.(\d+)\.grade$/)
    if (grade) {
      const find = audit.finds[+grade[1]]
      if (isCar(find) && !find.carNo) find.carNo = nextCarNo(audit)
    }
    ref.current?.querySelectorAll<HTMLElement>(`.ck[data-r="${path}"]`).forEach((item) => {
      item.textContent = (item.dataset.v === value ? '■' : '□') + (item.textContent ?? '').slice(1)
    })
    commit()
  }

  function onPaste(event: React.ClipboardEvent<HTMLDivElement>) {
    if (!(event.target as HTMLElement).closest('[contenteditable]')) return
    event.preventDefault()
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'))
  }

  return (
    <div className="overflow-x-auto pb-5">
      <div ref={ref} className="iatf-doc" onInput={onInput} onClick={onClick} onPaste={onPaste} />
    </div>
  )
}

/** 사진을 골라 긴 변 900px JPEG 로 줄여 돌려준다 (데이터에 그대로 저장되므로 작게). */
function pickImage(done: (dataUrl: string) => void) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = () => {
    const file = input.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const image = new Image()
      image.onload = () => {
        const k = Math.min(1, 900 / Math.max(image.width, image.height))
        const canvas = document.createElement('canvas')
        canvas.width = image.width * k
        canvas.height = image.height * k
        canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
        done(canvas.toDataURL('image/jpeg', 0.75))
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }
  input.click()
}

/** 서식만 A4 로 인쇄한다 (노란 칸 색은 빼고). */
export function printDoc(node: HTMLElement | null) {
  if (!node) return
  let area = document.getElementById('iatf-print-area')
  if (!area) {
    area = document.createElement('div')
    area.id = 'iatf-print-area'
    document.body.appendChild(area)
  }
  area.innerHTML = `<div class="iatf-doc">${node.innerHTML}</div>`
  area.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'))
  document.body.classList.add('iatf-printing')
  const done = () => {
    document.body.classList.remove('iatf-printing')
    if (area) area.innerHTML = ''
    window.removeEventListener('afterprint', done)
  }
  window.addEventListener('afterprint', done)
  window.setTimeout(() => window.print(), 50)
}

/** 서식을 Word(.doc)로 내려받는다. */
export function wordDoc(node: HTMLElement | null, name: string) {
  if (!node) return
  const html = node.innerHTML
    .replace(/<img[^>]*alt="WOORI"[^>]*>/g, '<b style="color:#16357a;font-size:16pt">WOORI</b>')
    .replace(/ contenteditable="true"/g, '')
  const doc = `﻿<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>@page{size:21cm 29.7cm;margin:1.2cm}body{font-family:"맑은 고딕";font-size:9.5pt}${WORD_CSS}.page .ce{background:none}.page{box-shadow:none;width:auto;min-height:0;padding:0}</style></head><body>${html}</body></html>`
  const url = URL.createObjectURL(new Blob([doc], { type: 'application/msword' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}.doc`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 500)
  toast.success('Word 파일을 저장했습니다')
}
