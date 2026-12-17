import { useState } from 'react'
import { useStore } from '../store'
import WeatherPicker from './WeatherPicker'
import VolumeSlider from './VolumeSlider'
import { currentPhase, formatClock, phaseElapsedMs, phaseLimitMs, totalWorkMs } from '../lib/session'

export default function TopBar() {
  const s = useStore(st => st.session)!
  const now = useStore(st => st.now)
  const pause = useStore(st => st.pause)
  const resume = useStore(st => st.resume)
  const finish = useStore(st => st.finish)
  const soundOn = useStore(st => st.soundOn)
  const toggleSound = useStore(st => st.toggleSound)
  const [weatherOpen, setWeatherOpen] = useState(false)

  const phase = currentPhase(s)
  const limit = phaseLimitMs(s)
  const waiting = s.status === 'paused' ? s.awaiting : null
  // Onay beklerken sayaç, başlayacak aşamanın tam süresini gösterir
  const display = waiting
    ? (waiting === 'break' ? s.breakMin! : s.workMin!) * 60_000
    : limit === null
      ? totalWorkMs(s, now)
      : limit - phaseElapsedMs(s, now)
  const label =
    waiting === 'break' ? 'Mola zamanı' : waiting === 'work' ? 'Mola bitti' : s.status === 'paused' ? 'Duraklatıldı' : phase === 'break' ? 'Mola' : s.mode === 'period' ? `Periyot ${s.completedPeriods + 1}` : 'Çalışıyor'

  return (
    <header className="topbar">
      <div className="time" aria-live="off">
        <span className={`dot ${waiting ? 'waiting' : s.status}`} />
        <span className="clock">{formatClock(display)}</span>
        <span className="label">{label}</span>
      </div>
      <div className="actions">
        <button
          className="icon"
          onClick={() => setWeatherOpen(o => !o)}
          aria-label="Hava ve saat"
          title="Hava ve saat"
          aria-expanded={weatherOpen}
          aria-pressed={weatherOpen}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 17z" />
            <path d="M9 20.5l-.6 1.2M13 20.5l-.6 1.2M17 20.5l-.6 1.2" />
          </svg>
        </button>
        <button
          className="icon"
          onClick={toggleSound}
          aria-label={soundOn ? 'Ortam sesini kapat' : 'Ortam sesini aç'}
          title={soundOn ? 'Ortam sesini kapat' : 'Ortam sesini aç'}
          aria-pressed={soundOn}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
            {soundOn ? (
              <>
                <path d="M16 9.5a3.5 3.5 0 0 1 0 5" />
                <path d="M18.5 7a7 7 0 0 1 0 10" />
              </>
            ) : (
              <path d="M16 9l5 6M21 9l-5 6" />
            )}
          </svg>
        </button>
        <VolumeSlider compact />
        {waiting ? (
          <button className="primary" onClick={resume}>
            {waiting === 'break' ? 'Molaya başla' : 'Çalışmaya dön'}
          </button>
        ) : s.status === 'paused' ? (
          <button onClick={resume}>Devam</button>
        ) : (
          <button onClick={pause}>Duraklat</button>
        )}
        <button className="ghost" onClick={finish}>
          Bitir
        </button>
      </div>
      {weatherOpen && (
        <div className="weather-pop">
          <WeatherPicker />
        </div>
      )}
    </header>
  )
}
