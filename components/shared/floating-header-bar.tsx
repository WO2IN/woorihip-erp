'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * 스크롤을 내려 페이지 머리글이 가려지면, 뒤로가기 버튼(left)과 날짜 선택(right)을 화면 위에 띄운다.
 * 머리글(PageHeader) 바로 다음 형제로 놓는다. 자리를 차지하지 않는다(-mt-5 h-0, 부모 gap-5 기준).
 */
export function FloatingHeaderBar({ left, right }: { left: ReactNode; right?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const header = ref.current?.previousElementSibling
    if (!header) return
    const observer = new IntersectionObserver(([entry]) => setHidden(!entry.isIntersecting))
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className="no-print pointer-events-none sticky top-3 z-30 -mt-5 flex h-0 items-start justify-between" inert={!hidden}>
      {[left, right].map((node, index) => (
        <div
          key={index}
          className={cn(
            'h-fit rounded-xl transition-all duration-200 [&_a]:shadow-lg [&_div.border]:shadow-lg',
            hidden ? 'pointer-events-auto translate-y-0 opacity-100' : '-translate-y-2 opacity-0',
          )}
        >
          {node}
        </div>
      ))}
    </div>
  )
}
