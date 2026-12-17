// Süre asla bir sayaçla tutulmaz: her şey zaman damgalarından hesaplanır.
// Böylece arka plan sekmesi, yenileme veya uyku sonrası süre doğru kalır.

export type SegmentType = 'work' | 'break' | 'pause'

export type Segment = {
  type: SegmentType
  startedAt: number // epoch ms
  endedAt: number | null // null = devam ediyor
}

export type SessionStatus = 'running' | 'paused' | 'break' | 'finished'

export type Session = {
  id: string
  mode: 'free' | 'period'
  workMin?: number
  breakMin?: number
  status: SessionStatus
  segments: Segment[]
  completedPeriods: number
  createdAt: number
  lastSeenAt: number
  /** "Hala çalışıyor musun?" sorusunun sorulduğu an (varsa) */
  askedStillAt?: number | null
  /**
   * Periyot modunda aşama bitince sonraki aşama kendiliğinden başlasın mı?
   * false ise süre dolunca oturum durur ve kullanıcı onaylayana kadar bekler.
   * Eski kayıtlarda alan yoksa eski davranış (kendiliğinden) geçerlidir.
   */
  autoContinue?: boolean
  /** Onay bekleniyorsa, onaylanınca başlayacak aşama */
  awaiting?: 'work' | 'break' | null
}

export const segMs = (s: Segment, now: number) => (s.endedAt ?? now) - s.startedAt

export const totalMs = (s: Session, type: SegmentType, now = Date.now()) =>
  s.segments.filter(x => x.type === type).reduce((t, x) => t + segMs(x, now), 0)

export const totalWorkMs = (s: Session, now = Date.now()) => totalMs(s, 'work', now)

/** Duraklatmaları atlayarak, şu anki aşamanın (çalışma ya da mola) türü. */
export function currentPhase(s: Session): 'work' | 'break' {
  for (let i = s.segments.length - 1; i >= 0; i--) {
    const t = s.segments[i].type
    if (t !== 'pause') return t
  }
  return 'work'
}

/** Şu anki aşamada geçen süre: geriye doğru, araya giren duraklatmaları atlayarak toplanır. */
export function phaseElapsedMs(s: Session, now: number) {
  const phase = currentPhase(s)
  let ms = 0
  for (let i = s.segments.length - 1; i >= 0; i--) {
    const seg = s.segments[i]
    if (seg.type === 'pause') continue
    if (seg.type !== phase) break
    ms += segMs(seg, now)
  }
  return ms
}

export function phaseLimitMs(s: Session): number | null {
  if (s.mode !== 'period') return null
  return (currentPhase(s) === 'work' ? s.workMin! : s.breakMin!) * 60_000
}

const openSeg = (s: Session) => {
  const last = s.segments[s.segments.length - 1]
  return last && last.endedAt === null ? last : null
}

/** crypto.randomUUID yalnızca güvenli bağlamda (https, localhost) var; yerel ağdan http ile açılınca da çalışsın. */
const newId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

const clone = (s: Session): Session => ({ ...s, segments: s.segments.map(x => ({ ...x })) })

export function createSession(
  opts: { mode: 'free' } | { mode: 'period'; workMin: number; breakMin: number; autoContinue?: boolean },
  now = Date.now(),
): Session {
  return {
    id: newId(),
    ...opts,
    status: 'running',
    segments: [{ type: 'work', startedAt: now, endedAt: null }],
    completedPeriods: 0,
    createdAt: now,
    lastSeenAt: now,
    askedStillAt: null,
  }
}

export function pauseSession(s0: Session, now = Date.now()): Session {
  if (s0.status !== 'running' && s0.status !== 'break') return s0
  const s = clone(s0)
  const o = openSeg(s)
  if (o) o.endedAt = now
  s.segments.push({ type: 'pause', startedAt: now, endedAt: null })
  s.status = 'paused'
  return s
}

export function resumeSession(s0: Session, now = Date.now()): Session {
  if (s0.status !== 'paused') return s0
  const s = clone(s0)
  const o = openSeg(s)
  if (o) o.endedAt = now
  // Onay bekleyen bir geçiş varsa sıradaki aşama başlar; yoksa kalınan aşama sürer
  const phase = s.awaiting ?? currentPhase(s)
  s.awaiting = null
  s.segments.push({ type: phase, startedAt: now, endedAt: null })
  s.status = phase === 'work' ? 'running' : 'break'
  return s
}

export function finishSession(s0: Session, at = Date.now()): Session {
  const s = clone(s0)
  const o = openSeg(s)
  if (o) o.endedAt = Math.max(o.startedAt, at)
  // "Bitir" anından sonra kalan segmentler (ör. geriye dönük bitirme) atılır
  s.segments = s.segments.filter(x => x.startedAt < at || x === o)
  s.status = 'finished'
  return s
}

/**
 * Periyot modunda aşama geçişlerini yapar. Geçiş, sınırın aşıldığı tam anda
 * kaydedilir; uzun bir aradan sonra birden fazla geçiş de telafi edilir.
 * Kaç geçiş yapıldığını döndürür.
 */
export function advancePhases(s0: Session, now = Date.now()): { session: Session; transitions: number } {
  if (s0.mode !== 'period' || (s0.status !== 'running' && s0.status !== 'break')) {
    return { session: s0, transitions: 0 }
  }
  let s = s0
  let transitions = 0
  for (let guard = 0; guard < 500; guard++) {
    const limit = phaseLimitMs(s)!
    const elapsed = phaseElapsedMs(s, now)
    if (elapsed < limit) break
    if (s === s0) s = clone(s0)
    const boundary = now - (elapsed - limit)
    const o = openSeg(s)!
    o.endedAt = boundary
    if (s.autoContinue === false) {
      // Kendiliğinden geçme: sınırda dur, kullanıcının onayını bekle. Bekleme süresi hiçbir yere sayılmaz.
      if (o.type === 'work') s.completedPeriods += 1
      s.segments.push({ type: 'pause', startedAt: boundary, endedAt: null })
      s.awaiting = o.type === 'work' ? 'break' : 'work'
      s.status = 'paused'
      transitions++
      break
    }
    if (o.type === 'work') {
      s.completedPeriods += 1
      s.segments.push({ type: 'break', startedAt: boundary, endedAt: null })
      s.status = 'break'
    } else {
      s.segments.push({ type: 'work', startedAt: boundary, endedAt: null })
      s.status = 'running'
    }
    transitions++
  }
  return { session: s, transitions }
}

/** Uyku/kapalı kalma aralığını saymamak için: [from, to] arası duraklatma olarak işlenir. */
export function excludeGap(s0: Session, from: number, to: number): Session {
  const s = clone(s0)
  const o = openSeg(s)
  if (!o || o.type === 'pause') return s
  o.endedAt = Math.max(o.startedAt, from)
  s.segments.push({ type: 'pause', startedAt: o.endedAt, endedAt: to })
  s.segments.push({ type: o.type, startedAt: to, endedAt: null })
  return s
}

/** Bugün (yerel saat) yapılan çalışma süresi; gece yarısını geçen segmentler kırpılır. */
/** `since`: kullanıcı günü sıfırladıysa o andan önceki çalışma bugüne sayılmaz. */
export function workMsOnDay(sessions: Session[], day = new Date(), now = Date.now(), since = 0) {
  const start = Math.max(new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime(), since)
  const end = start + 86_400_000
  let ms = 0
  for (const s of sessions)
    for (const seg of s.segments) {
      if (seg.type !== 'work') continue
      const a = Math.max(seg.startedAt, start)
      const b = Math.min(seg.endedAt ?? now, end)
      if (b > a) ms += b - a
    }
  return ms
}

export function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = total % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`
}

export function formatDuration(ms: number) {
  if (ms > 0 && ms < 60_000) return `${Math.floor(ms / 1000)} sn`
  const totalMin = Math.round(ms / 60_000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m} dk`
  return m === 0 ? `${h} sa` : `${h} sa ${m} dk`
}
