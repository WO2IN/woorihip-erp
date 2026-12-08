'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { AlertTriangle, Bell, BellOff, CheckCircle2, ChevronRight, PlayCircle, RotateCcw, Settings, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useAuth } from '@/components/auth/auth-context'
import { JSON_HEADERS } from '@/lib/auth-client'
import type { AppNotification } from '@/lib/notifications'
import { cn } from '@/lib/utils'

const POLL_MS = 10_000
/** 음소거 여부 (이 브라우저에만 기억) */
const MUTE_KEY = 'woorihip:notifications-muted'

/** 고를 수 있는 알림음. 소리 파일 없이 브라우저에서 만든다. [주파수(Hz), 시작(초), 길이(초)] 음들을 차례로 낸다. */
const SOUNDS = {
  dingdong: { label: '띵동', wave: 'sine', notes: [[880, 0, 0.5], [660, 0.22, 0.6]] },
  chime: { label: '차임', wave: 'sine', notes: [[523, 0, 0.45], [659, 0.15, 0.45], [784, 0.3, 0.7]] },
  marimba: { label: '마림바', wave: 'triangle', notes: [[784, 0, 0.25], [988, 0.12, 0.25], [1175, 0.24, 0.4]] },
  bell: { label: '종소리', wave: 'sine', notes: [[1320, 0, 1.2], [1980, 0, 0.8]] },
  beep: { label: '삐삐', wave: 'square', notes: [[1000, 0, 0.12], [1000, 0.2, 0.12]] },
} as const satisfies Record<string, { label: string; wave: OscillatorType; notes: readonly (readonly [number, number, number])[] }>
type SoundKey = keyof typeof SOUNDS
const SOUND_KEY = 'woorihip:notifications-sound'

function savedSound(): SoundKey {
  const value = window.localStorage.getItem(SOUND_KEY)
  return value && value in SOUNDS ? (value as SoundKey) : 'dingdong'
}

/** 소리 크기 0~100 (기본 70) */
const VOLUME_KEY = 'woorihip:notifications-volume'
function savedVolume() {
  const value = Number(window.localStorage.getItem(VOLUME_KEY) ?? 70)
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 70
}

/** 알림이 떠 있는 시간(초). 0 = 직접 닫을 때까지 */
const DURATIONS = [5, 10, 15, 30, 0] as const
const DURATION_KEY = 'woorihip:notifications-duration'
function savedDuration(): number {
  const value = Number(window.localStorage.getItem(DURATION_KEY) ?? 15)
  return (DURATIONS as readonly number[]).includes(value) ? value : 15
}

/**
 * 소리 장치는 하나만 만들어 계속 쓴다.
 * 폰 브라우저는 사람이 화면을 누른 순간에 만든(깨운) 소리 장치만 나중에 소리를 낼 수 있게 한다.
 * 그래서 첫 터치 때 깨워 두고(unlockAudio), 알림이 오면 그 장치로 소리를 낸다.
 */
let sharedAudio: AudioContext | null = null
function audioContext() {
  if (!sharedAudio) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    sharedAudio = new AudioCtx()
  }
  return sharedAudio
}

export function unlockAudio() {
  try {
    const ctx = audioContext()
    if (ctx.state !== 'running') void ctx.resume()
    // 아이폰은 실제로 무언가를 한 번 재생해야 풀린다: 들리지 않는 아주 짧은 소리
    const buffer = ctx.createBuffer(1, 1, 22050)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start(0)
  } catch {
    // 무시
  }
}

const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)

/**
 * 시스템 알림(폰 알림창에 뜨는 것). 폰에서는 브라우저 소리가 자주 막혀서, 폰의 알림음·진동이 나는 이 방식을 늘 같이 쓴다.
 * PC는 다른 창을 보고 있을 때만 띄운다. 폰은 서비스 워커로 띄워야 한다 (new Notification 은 안드로이드에서 막혀 있음).
 */
async function showSystemNotification(item: AppNotification) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const phone = isPhone()
  if (!phone && !document.hidden) return
  const muted = window.localStorage.getItem(MUTE_KEY) === '1'
  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    if (registration) {
      await registration.showNotification(item.title, { body: item.body, tag: item.id, icon: '/pwa/icon-192.png', badge: '/pwa/icon-192.png', silent: muted })
    } else if (!phone) {
      new Notification(item.title, { body: item.body, tag: item.id })
    }
  } catch {
    // 알림을 못 띄워도 화면 알림은 이미 떴다.
  }
}

function playChime(key: SoundKey = savedSound(), volume = savedVolume()) {
  try {
    const ctx = audioContext()
    if (ctx.state !== 'running') void ctx.resume()
    const sound = SOUNDS[key]
    // 네모파(삐삐)는 소리가 커서 줄인다.
    const peak = Math.max(0.0002, (sound.wave === 'square' ? 0.17 : 0.57) * (volume / 100))
    for (const [freq, delay, length] of sound.notes) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = sound.wave
      osc.frequency.value = freq
      const start = ctx.currentTime + delay
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start)
      osc.stop(start + length + 0.05)
    }
  } catch {
    // 소리를 못 내도 알림은 띄운다.
  }
}

/** 결재 대기 건수 (예전 '결재 현황' 버튼의 숫자). 알림창 아래에 보여 준다. */
function useApprovalCount() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    const load = () =>
      fetch('/api/approvals?summary=1', { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => setCount(Number(data?.pendingCount) || 0))
        .catch(() => undefined)
    load()
    const timer = window.setInterval(load, 30_000)
    window.addEventListener('focus', load)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [])
  return count
}

function timeText(iso: string) {
  const date = new Date(iso)
  const diff = (Date.now() - date.getTime()) / 60_000
  if (diff < 1) return '방금'
  if (diff < 60) return `${Math.floor(diff)}분 전`
  if (diff < 24 * 60) return `${Math.floor(diff / 60)}시간 전`
  return date.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** 알림 종류별 모양: 시작(파랑), 완료(초록), 취소(회색), 불량(빨강), 규격 이탈(주황) */
function kindOf(title: string) {
  if (title.startsWith('규격 이탈')) return { label: '규격 이탈', Icon: AlertTriangle, accent: 'bg-orange-500', icon: 'bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300' }
  if (title.startsWith('불량 체크')) return { label: '불량 체크', Icon: AlertTriangle, accent: 'bg-red-500', icon: 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300' }
  if (title.startsWith('작업 완료')) return { label: '작업 완료', Icon: CheckCircle2, accent: 'bg-emerald-500', icon: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' }
  if (title.startsWith('작업 취소')) return { label: '작업 취소', Icon: RotateCcw, accent: 'bg-slate-400', icon: 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300' }
  return { label: '작업 시작', Icon: PlayCircle, accent: 'bg-sky-500', icon: 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300' }
}

/** 화면에 떠 있는 알림 팝업 id (오래된 것 → 최신). 여러 개면 맨 위 카드에 '모두 지우기'를 보여 준다. */
type ToastId = string | number
let openToasts: ToastId[] = []
const toastListeners = new Set<() => void>()
function setOpenToasts(next: ToastId[]) {
  openToasts = next
  toastListeners.forEach((listener) => listener())
}
function subscribeToasts(listener: () => void) {
  toastListeners.add(listener)
  return () => { toastListeners.delete(listener) }
}
const forgetToast = (id: ToastId) => setOpenToasts(openToasts.filter((open) => open !== id))
function dismissAllToasts() {
  const ids = openToasts
  setOpenToasts([])
  ids.forEach((id) => toast.dismiss(id))
}

/** 새 알림 팝업 카드. 제목 'OO · 이름' 과 본문 두 줄(업체·품목 / 층·라인·LOT)을 나눠서 보여 준다. */
function NotificationToast({ id, item, onClose }: { id: ToastId; item: AppNotification; onClose: () => void }) {
  const open = useSyncExternalStore(subscribeToasts, () => openToasts, () => openToasts)
  const showClearAll = open.length > 1 && open[open.length - 1] === id
  const kind = kindOf(item.title)
  const who = item.title.split(' · ').slice(1).join(' · ')
  const [product, meta = ''] = item.body.split('\n')
  return (
    <div className="relative flex w-[var(--width)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.28)] dark:border-white/10 dark:bg-slate-900">
      <span className={cn('w-1.5 shrink-0', kind.accent)} />
      <div className="flex min-w-0 flex-1 gap-3 p-3.5 pr-9">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', kind.icon)}>
          <kind.Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-bold text-slate-900 dark:text-white">{kind.label}</span>
            {who && <span className="truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">{who}</span>}
            <span className="ml-auto shrink-0 text-[11px] text-slate-400">방금</span>
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{product}</p>
          {meta && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {meta.split(' · ').map((part) => (
                <span key={part} className="rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">{part}</span>
              ))}
            </div>
          )}
          {showClearAll && (
            <button
              type="button"
              onClick={dismissAllToasts}
              className="mt-2 inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-700 dark:bg-white/15 dark:hover:bg-white/25"
            >
              <Trash2 className="h-3 w-3" /> 모두 지우기 ({open.length})
            </button>
          )}
        </div>
      </div>
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute right-2 top-2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

/**
 * 머리글 종 아이콘: 내 알림을 10초마다 확인해서 새 알림이 오면 소리 + 화면 알림(+ 다른 창을 볼 땐 Windows 알림)을 띄우고,
 * 누르면 최근 알림 목록을 보여 준다. 안 읽은 개수는 이 브라우저에서 마지막으로 연 시각 기준.
 */
export function NotificationBell({ triggerClassName }: { triggerClassName?: string } = {}) {
  const { user } = useAuth()
  const seenKey = `woorihip:notifications-seen:${user?.id ?? ''}`
  const [items, setItems] = useState<AppNotification[]>([])
  const [seenAt, setSeenAt] = useState('')
  const [open, setOpen] = useState(false)
  const since = useRef('')
  const approvals = useApprovalCount()

  useEffect(() => {
    setSeenAt(window.localStorage.getItem(seenKey) ?? '')
  }, [seenKey])

  useEffect(() => {
    let stop = false
    since.current = ''
    const askPermission = () => {
      if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
    }
    window.addEventListener('pointerdown', askPermission, { once: true })
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    // 폰: 화면을 누를 때마다 소리 장치를 깨워 둔다 (잠금 화면·다른 앱에 갔다 오면 다시 잠들기 때문).
    window.addEventListener('touchend', unlockAudio)
    window.addEventListener('pointerdown', unlockAudio)

    const check = async () => {
      try {
        const first = !since.current
        const response = await fetch(first ? '/api/notifications' : `/api/notifications?since=${encodeURIComponent(since.current)}`, { cache: 'no-store' })
        if (!response.ok || stop) return
        const body = (await response.json()) as { data?: AppNotification[]; now?: string }
        const data = body.data ?? []
        if (first) {
          setItems(data)
          since.current = body.now ?? new Date().toISOString()
          return
        }
        if (data.length === 0) {
          if (body.now) since.current = body.now
          return
        }
        since.current = data[data.length - 1].at
        setItems((current) => [...[...data].reverse(), ...current].slice(0, 30))
        if (window.localStorage.getItem(MUTE_KEY) !== '1') {
          playChime()
          // 안드로이드: 진동도 같이 (소리가 막혀도 알 수 있게)
          if (isPhone() && 'vibrate' in navigator) navigator.vibrate([200, 100, 200])
        }
        for (const item of data) {
          const id = toast.custom((id) => <NotificationToast id={id} item={item} onClose={() => { forgetToast(id); toast.dismiss(id) }} />, {
            duration: savedDuration() ? savedDuration() * 1000 : Infinity,
            onDismiss: (closed) => forgetToast(closed.id),
            onAutoClose: (closed) => forgetToast(closed.id),
          })
          setOpenToasts([...openToasts, id])
          void showSystemNotification(item)
        }
      } catch {
        // 네트워크 오류는 다음 확인 때 다시 시도
      }
    }

    void check()
    const timer = window.setInterval(check, POLL_MS)
    return () => {
      stop = true
      window.clearInterval(timer)
      window.removeEventListener('pointerdown', askPermission)
      window.removeEventListener('touchend', unlockAudio)
      window.removeEventListener('pointerdown', unlockAudio)
    }
  }, [user?.id])

  const unread = items.filter((item) => item.at > seenAt).length

  const [muted, setMuted] = useState(false)
  useEffect(() => setMuted(window.localStorage.getItem(MUTE_KEY) === '1'), [])
  const [sound, setSound] = useState<SoundKey>('dingdong')
  useEffect(() => setSound(savedSound()), [])
  const pickSound = (key: SoundKey) => {
    window.localStorage.setItem(SOUND_KEY, key)
    setSound(key)
    playChime(key)
  }
  const [volume, setVolume] = useState(70)
  const [duration, setDuration] = useState(15)
  const [settingsOpen, setSettingsOpen] = useState(false)
  useEffect(() => {
    setVolume(savedVolume())
    setDuration(savedDuration())
  }, [])
  const changeVolume = (value: number) => {
    window.localStorage.setItem(VOLUME_KEY, String(value))
    setVolume(value)
  }
  const pickDuration = (value: number) => {
    window.localStorage.setItem(DURATION_KEY, String(value))
    setDuration(value)
  }
  const toggleMute = () => {
    const next = !muted
    window.localStorage.setItem(MUTE_KEY, next ? '1' : '0')
    setMuted(next)
    if (!next) playChime()
  }

  const remove = async (id?: string) => {
    const response = await fetch('/api/notifications', { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify(id ? { id } : { all: true }) })
    if (!response.ok) {
      toast.error('알림을 지우지 못했습니다.')
      return
    }
    setItems((current) => (id ? current.filter((item) => item.id !== id) : []))
  }

  const markSeen = useCallback(() => {
    const latest = items[0]?.at
    if (!latest) return
    window.localStorage.setItem(seenKey, latest)
    setSeenAt(latest)
  }, [items, seenKey])

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) markSeen()
      }}
    >
      <PopoverTrigger
        aria-label={unread > 0 ? `알림, 새 알림 ${unread}건` : '알림'}
        className={cn('relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground', triggerClassName)}
      >
        {muted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
        {(unread > 0 || approvals > 0) && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white tabular-nums">
            {unread + approvals > 9 ? '9+' : unread + approvals}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 p-0">
        <div className="flex items-center gap-2 border-b px-4 py-2.5">
          <span className="text-sm font-bold">알림</span>
          {unread > 0 && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">새 알림 {unread}</span>}
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSettingsOpen((value) => !value)}
              aria-expanded={settingsOpen}
              aria-label="알림 설정"
              title="알림 설정"
              className={cn('inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors', settingsOpen ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
            >
              <Settings className={cn('h-3.5 w-3.5 transition-transform duration-300', settingsOpen && 'rotate-90')} />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={muted}
              title={muted ? '소리 켜기' : '소리 끄기 (알림은 계속 뜹니다)'}
              className={cn('inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors', muted ? 'bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {muted ? '음소거 중' : '소리'}
            </button>
            {items.length > 0 && (
              <button type="button" onClick={() => void remove()} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                <Trash2 className="h-3.5 w-3.5" />
                모두 지우기
              </button>
            )}
          </div>
        </div>
        {settingsOpen && (
          <div className="space-y-3 border-b bg-muted/30 px-4 py-3">
            <div className={cn('space-y-1.5', muted && 'opacity-50')}>
              <p className="text-[11px] font-semibold text-muted-foreground">알림음 <span className="font-normal">· 누르면 미리 들어봅니다</span></p>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(SOUNDS) as SoundKey[]).map((key) => (
                  <button key={key} type="button" onClick={() => pickSound(key)} aria-pressed={sound === key} className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors', sound === key ? 'border-sky-600 bg-sky-600 text-white' : 'border-border bg-background text-muted-foreground hover:text-foreground')}>
                    {SOUNDS[key].label}
                  </button>
                ))}
              </div>
            </div>
            <div className={cn('space-y-1.5', muted && 'opacity-50')}>
              <p className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                소리 크기
                <span className="tabular-nums text-foreground">{volume}%</span>
              </p>
              <div className="flex items-center gap-2">
                <VolumeX className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={volume}
                  onChange={(event) => changeVolume(Number(event.target.value))}
                  onPointerUp={() => playChime(sound, volume)}
                  onKeyUp={() => playChime(sound, volume)}
                  aria-label="소리 크기"
                  className="h-1.5 flex-1 cursor-pointer accent-sky-600"
                />
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-muted-foreground">알림 떠 있는 시간</p>
              <div className="flex flex-wrap gap-1">
                {DURATIONS.map((value) => (
                  <button key={value} type="button" onClick={() => pickDuration(value)} aria-pressed={duration === value} className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors', duration === value ? 'border-sky-600 bg-sky-600 text-white' : 'border-border bg-background text-muted-foreground hover:text-foreground')}>
                    {value ? `${value}초` : '닫을 때까지'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="max-h-[60vh] overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">최근 7일 동안 온 알림이 없습니다.</p>
          ) : (
            items.map((item) => (
              <div key={item.id} className={cn('group relative flex gap-3 border-b px-4 py-3 last:border-b-0', item.at > seenAt && 'bg-sky-50/70 dark:bg-sky-500/10')}>
                {(() => {
                  const kind = kindOf(item.title)
                  return (
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', kind.icon)}>
                      <kind.Icon className="h-4 w-4" />
                    </span>
                  )
                })()}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{item.title}</p>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{timeText(item.at)}</span>
                  </div>
                  <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">{item.body}</p>
                </div>
                <button
                  type="button"
                  aria-label="이 알림 지우기"
                  onClick={() => void remove(item.id)}
                  className="absolute bottom-2.5 right-3 rounded-md p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-rose-50 hover:text-rose-600 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
        <Link
          href="/approvals"
          onClick={() => setOpen(false)}
          className="flex items-center justify-between border-t px-4 py-3 text-sm font-semibold hover:bg-muted"
        >
          <span>결재 현황</span>
          <span className="flex items-center gap-1.5">
            <span className={cn('rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', approvals > 0 ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300')}>{approvals}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </span>
        </Link>
      </PopoverContent>
    </Popover>
  )
}
