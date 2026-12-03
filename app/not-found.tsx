import Link from 'next/link'
import { SearchX } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'

/** 없는 주소로 들어왔을 때 */
export default function NotFound() {
  return (
    <main className="flex min-h-[60vh] flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
        <SearchX className="size-7" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-bold">찾는 화면이 없습니다</h1>
        <p className="text-sm text-muted-foreground">주소가 바뀌었거나 없어진 화면일 수 있습니다.</p>
      </div>
      <Link href="/" className={buttonVariants()}>대시보드로</Link>
    </main>
  )
}
