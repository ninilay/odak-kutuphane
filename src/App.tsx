import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { statusOf, useStore } from './store'
import { setAmbient, setVolume, setWeatherSound } from './lib/sound'
import { startTicker } from './lib/notify'
import { currentPhase, formatClock, phaseElapsedMs, phaseLimitMs, totalWorkMs, type Session } from './lib/session'
import { resolveTime, resolveWeather, type TimeOfDay, type WeatherKind } from './lib/weather'
import SetupScreen from './components/SetupScreen'
import TopBar from './components/TopBar'
import SummaryScreen from './components/SummaryScreen'
import PromptDialog from './components/PromptDialog'
import PhaseGate from './components/PhaseGate'
import Fallback2D from './components/Fallback2D'

const LibraryScene = lazy(() => import('./scene/LibraryScene'))

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <Fallback2D /> : this.props.children
  }
}

// Başlangıç ekranında da hava sesi duyulur (tarayıcı ilk tıklamadan sonra çalmaya izin verir)
const AMBIENT_LEVEL = { ready: 0.5, running: 1, paused: 0.35, break: 0.6, finished: 0.3 } as const

const APP_TITLE = 'Odak Kütüphanesi'

/** Sekme başlığı: arka plandayken de kalan süre ve aşama sekmenin üzerinde görünür. */
function titleOf(s: Session | null, now: number) {
  if (!s || s.status === 'finished') return APP_TITLE
  if (s.status === 'paused' && s.awaiting) {
    // Onay bekliyor: başlık yanıp sönerek başka sekmedeyken de dikkat çeker
    const msg = s.awaiting === 'break' ? '☕ Mola zamanı!' : '📚 Mola bitti!'
    return Math.floor(now / 1000) % 2 ? msg : `⏳ Onay bekliyor · ${APP_TITLE}`
  }
  if (s.status === 'paused') return `⏸ Duraklatıldı · ${APP_TITLE}`
  const limit = phaseLimitMs(s)
  const clock = formatClock(limit === null ? totalWorkMs(s, now) : limit - phaseElapsedMs(s, now))
  return currentPhase(s) === 'break' ? `☕ ${clock} Mola · ${APP_TITLE}` : `📚 ${clock} · ${APP_TITLE}`
}

export default function App() {
  const hydrated = useStore(s => s.hydrated)
  const status = useStore(s => statusOf(s.session))
  const soundOn = useStore(s => s.soundOn)
  const volume = useStore(s => s.volume)
  const outside = useStore(s => `${resolveWeather(s.weatherMode, s.now)}|${resolveTime(s.timeMode, s.now)}`)
  const [webgl] = useState(hasWebGL)
  const title = useStore(s => titleOf(s.session, s.now))

  useEffect(() => {
    document.title = title
  }, [title])

  useEffect(() => {
    void useStore.getState().hydrate()
    // Görünür sekmede 4 kez/sn; arka planda tarayıcı yavaşlatsa da süre damgalardan hesaplandığı için kaymaz
    // Tik bir Web Worker'dan gelir: arka plan sekmesinde de periyot sonu (ve bildirimi) zamanında yakalanır
    const stop = startTicker(() => useStore.getState().tick(), 250)
    const onVisible = () => useStore.getState().tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    setAmbient(soundOn ? AMBIENT_LEVEL[status] : 0)
    const [w, tod] = outside.split('|') as [WeatherKind, TimeOfDay]
    setWeatherSound(w, tod)
  }, [status, soundOn, outside])

  useEffect(() => setVolume(volume), [volume])

  // Tarayıcı sesi ilk kullanıcı etkileşimine kadar bekletir; ilk tıklamada başlat
  useEffect(() => {
    const kick = () => {
      const st = useStore.getState()
      setAmbient(st.soundOn ? AMBIENT_LEVEL[statusOf(st.session)] : 0)
    }
    window.addEventListener('pointerdown', kick, { once: true })
    return () => window.removeEventListener('pointerdown', kick)
  }, [])

  return (
    <div className={`app status-${status}`}>
      <div className="scene">
        {webgl ? (
          <SceneBoundary>
            <Suspense fallback={<div className="scene-loading">Kütüphane hazırlanıyor…</div>}>
              <LibraryScene />
            </Suspense>
          </SceneBoundary>
        ) : (
          <Fallback2D />
        )}
      </div>

      {hydrated && status === 'ready' && <SetupScreen />}
      {hydrated && (status === 'running' || status === 'paused' || status === 'break') && <TopBar />}
      {hydrated && status === 'finished' && <SummaryScreen />}
      {hydrated && <PhaseGate />}
      <PromptDialog />
    </div>
  )
}
