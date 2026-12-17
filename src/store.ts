import { create } from 'zustand'
import { loadActiveSession, recentSessions, saveSession } from './lib/db'
import { chime } from './lib/sound'
import { notifyPhase } from './lib/notify'
import {
  advancePhases,
  createSession,
  currentPhase,
  excludeGap,
  finishSession,
  pauseSession,
  phaseElapsedMs,
  resumeSession,
  workMsOnDay,
  type Session,
  type SessionStatus,
} from './lib/session'
import { TIME_OPTIONS, WEATHER_OPTIONS, type TimeMode, type WeatherMode } from './lib/weather'

/** Arayüz ve 3D sahne yalnızca bu değeri okur; birbirlerini tanımazlar. */
export type AppStatus = 'ready' | SessionStatus

export type Prompt =
  | { kind: 'gap'; from: number; to: number }
  | { kind: 'still'; askedAt: number }

const GAP_MS = 3 * 60_000 // bu kadar tik gelmezse bilgisayar uyudu / sayfa kapalıydı say
const STILL_MS = 3 * 3_600_000 // serbest modda 3 saat kesintisiz çalışınca sor
const HEARTBEAT_MS = 15_000

type State = {
  hydrated: boolean
  session: Session | null
  now: number
  prompt: Prompt | null
  todayMs: number
  soundOn: boolean
  hydrate: () => Promise<void>
  start: (opts: { mode: 'free' } | { mode: 'period'; workMin: number; breakMin: number }) => void
  pause: () => void
  resume: () => void
  finish: () => void
  newSession: () => void
  tick: () => void
  resolvePrompt: (answer: 'count' | 'skip' | 'yes' | 'no') => void
  toggleSound: () => void
  refreshToday: () => Promise<void>
  /** Günün toplamını sıfırlar; oturum kayıtları silinmez, yalnızca sayım bu andan başlar. */
  dayResetAt: number
  resetDay: () => void
  weatherMode: WeatherMode
  /** Ses düzeyi 0..1 */
  volume: number
  setVolume: (v: number) => void
  timeMode: TimeMode
  setWeatherMode: (m: WeatherMode) => void
  setTimeMode: (m: TimeMode) => void
  /** Periyot bitince sekme arka plandaysa masaüstü bildirimi göster */
  notifyOn: boolean
  setNotifyOn: (on: boolean) => void
  /** Periyot modunda mola ve çalışma onay beklemeden kendiliğinden başlasın mı */
  autoContinue: boolean
  setAutoContinue: (on: boolean) => void
}

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('odak-kutuphane') : null
const readPref = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const writePref = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* depolama kapalı */
  }
}
const DAY_RESET_KEY = 'odak-day-reset'
/** Elle değiştirilmiş ya da eski sürümden kalmış bir tercih sahneyi bozmasın: yalnızca bilinen değerler kabul edilir. */
const readChoice = <T extends string>(key: string, allowed: readonly { id: T }[], fallback: T): T => {
  const v = readPref(key)
  return allowed.some(o => o.id === v) ? (v as T) : fallback
}
let lastTick = Date.now()
let lastSaved = 0

export const statusOf = (s: Session | null): AppStatus => s?.status ?? 'ready'

export const useStore = create<State>((set, get) => {
  /** Kaydet, diğer sekmelere duyur ve state'i güncelle. */
  const commit = (session: Session | null, extra: Partial<State> = {}) => {
    if (session) {
      session = { ...session, lastSeenAt: Date.now() }
      lastSaved = Date.now()
      void saveSession(session).then(() => get().refreshToday())
    }
    set({ session, now: Date.now(), ...extra })
    channel?.postMessage({ session })
  }

  channel?.addEventListener('message', (e: MessageEvent<{ session: Session | null }>) => {
    lastTick = Date.now()
    const incoming = e.data.session
    const mine = get().session
    // Bu sekmede bitmiş bir oturumun özeti gösteriliyorsa, başka sekmenin "yeni oturum"u onu silmesin
    if (!incoming && mine?.status === 'finished') return
    set({ session: incoming, prompt: null, now: Date.now() })
    void get().refreshToday()
  })

  if (typeof window !== 'undefined')
    window.addEventListener('storage', e => {
      if (e.key !== DAY_RESET_KEY) return
      set({ dayResetAt: Number(e.newValue) || 0 })
      void get().refreshToday()
    })

  return {
    hydrated: false,
    session: null,
    now: Date.now(),
    prompt: null,
    todayMs: 0,
    soundOn: readPref('odak-sound') !== 'off',
    dayResetAt: Math.min(Number(readPref(DAY_RESET_KEY)) || 0, Date.now()),
    weatherMode: readChoice<WeatherMode>('odak-hava', WEATHER_OPTIONS, 'oto'),
    volume: (() => {
      const raw = readPref('odak-ses-duzeyi')
      const v = Number(raw)
      return raw !== null && raw !== '' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.8
    })(),
    setVolume: volume => {
      writePref('odak-ses-duzeyi', String(volume))
      // Kaydırıcı yukarı çekilince ses kapalıysa aç
      set(volume > 0 && !get().soundOn ? { volume, soundOn: true } : { volume })
      if (volume > 0 && get().soundOn) writePref('odak-sound', 'on')
    },
    timeMode: readChoice<TimeMode>('odak-saat', TIME_OPTIONS, 'gercek'),
    notifyOn: readPref('odak-bildirim') !== 'off',
    autoContinue: readPref('odak-oto-gecis') === 'on',
    setAutoContinue: autoContinue => {
      writePref('odak-oto-gecis', autoContinue ? 'on' : 'off')
      set({ autoContinue })
    },
    setNotifyOn: notifyOn => {
      writePref('odak-bildirim', notifyOn ? 'on' : 'off')
      set({ notifyOn })
    },

    setWeatherMode: weatherMode => {
      writePref('odak-hava', weatherMode)
      set({ weatherMode })
    },
    setTimeMode: timeMode => {
      writePref('odak-saat', timeMode)
      set({ timeMode })
    },

    hydrate: async () => {
      const session = await loadActiveSession()
      lastTick = session?.lastSeenAt ?? Date.now()
      set({ session, hydrated: true })
      await get().refreshToday()
      get().tick()
    },

    refreshToday: async () => {
      // Bellekteki oturum veritabanındakinden tazedir (kayıt 15 sn'de bir); 2 günlük pencerenin dışında kalsa bile sayılsın
      const mine = get().session
      const list = (await recentSessions()).filter(x => x.id !== mine?.id)
      if (mine) list.push(mine)
      set({ todayMs: workMsOnDay(list, new Date(), Date.now(), get().dayResetAt) })
    },

    start: opts => {
      if (get().session && get().session!.status !== 'finished') return // başka sekmede aktif oturum var
      lastTick = Date.now()
      commit(createSession(opts.mode === 'period' ? { ...opts, autoContinue: get().autoContinue } : opts), { prompt: null })
    },

    pause: () => {
      const s = get().session
      if (s) commit(pauseSession(s))
    },

    resume: () => {
      const s = get().session
      lastTick = Date.now()
      if (s) commit(resumeSession(s))
    },

    finish: () => {
      const s = get().session
      if (s) commit(finishSession(s), { prompt: null })
    },

    newSession: () => commit(null, { prompt: null }),

    tick: () => {
      const now = Date.now()
      const { session: s, prompt } = get()
      if (!s || s.status === 'finished' || prompt) {
        if (!prompt) lastTick = now
        set({ now })
        return
      }
      const active = s.status === 'running' || s.status === 'break'

      if (active && now - lastTick > GAP_MS) {
        set({ now, prompt: { kind: 'gap', from: lastTick, to: now } })
        lastTick = now
        return
      }
      lastTick = now

      const { session: advanced, transitions } = advancePhases(s, now)
      if (transitions > 0) {
        if (get().soundOn) chime()
        if (get().notifyOn) {
          const phase = advanced.awaiting ?? currentPhase(advanced)
          notifyPhase(phase, (phase === 'break' ? advanced.breakMin : advanced.workMin) ?? 0, !!advanced.awaiting)
        }
        commit(advanced)
        return
      }

      if (
        s.mode === 'free' &&
        s.status === 'running' &&
        !s.askedStillAt &&
        phaseElapsedMs(s, now) > STILL_MS
      ) {
        commit({ ...s, askedStillAt: now }, { prompt: { kind: 'still', askedAt: now } })
        return
      }

      if (now - lastSaved > HEARTBEAT_MS) {
        lastSaved = now
        void saveSession({ ...s, lastSeenAt: now })
      }
      set({ now })
    },

    resolvePrompt: answer => {
      const { session: s, prompt } = get()
      if (!s || !prompt) return set({ prompt: null })
      lastTick = Date.now()
      if (prompt.kind === 'gap') {
        const next = answer === 'skip' ? excludeGap(s, prompt.from, prompt.to) : s
        commit(next, { prompt: null })
        get().tick() // periyot geçişlerini telafi et
      } else {
        // "Hayır" denirse soru sorulduğu andan sonrası sayılmaz
        commit(answer === 'no' ? finishSession(s, prompt.askedAt) : s, { prompt: null })
      }
    },

    resetDay: () => {
      const dayResetAt = Date.now()
      writePref(DAY_RESET_KEY, String(dayResetAt))
      set({ dayResetAt })
      void get().refreshToday()
    },

    toggleSound: () => {
      const soundOn = !get().soundOn
      writePref('odak-sound', soundOn ? 'on' : 'off')
      set({ soundOn })
    },
  }
})
