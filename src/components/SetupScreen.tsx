import { useState } from 'react'
import { useStore } from '../store'
import DayTotal from './DayTotal'
import WeatherPicker from './WeatherPicker'
import VolumeSlider from './VolumeSlider'
import { askNotifyPermission, notifyPermission, testNotification } from '../lib/notify'

const PRESETS = [
  { id: '25-5', work: 25, brk: 5 },
  { id: '50-10', work: 50, brk: 10 },
] as const

export default function SetupScreen() {
  const start = useStore(s => s.start)
  const soundOn = useStore(s => s.soundOn)
  const toggleSound = useStore(s => s.toggleSound)
  const notifyOn = useStore(s => s.notifyOn)
  const setNotifyOn = useStore(s => s.setNotifyOn)
  // Telefon ve tabletlerde sayfa bildirimi ya hiç yok (iOS Safari) ya da yalnızca service worker ile (Android Chrome);
  // seçenek orada gösterilmez. Onay kartı ve sekme başlığı yine çalışır.
  const [permission, setPermission] = useState(() =>
    typeof matchMedia !== 'undefined' && matchMedia('(hover: none) and (pointer: coarse)').matches ? 'unsupported' : notifyPermission(),
  )
  const autoContinue = useStore(s => s.autoContinue)
  const setAutoContinue = useStore(s => s.setAutoContinue)

  const [mode, setMode] = useState<'free' | 'period'>('period')
  const [preset, setPreset] = useState<string>('25-5')
  const [customWork, setCustomWork] = useState(40)
  const [customBreak, setCustomBreak] = useState(8)

  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n) || lo))

  const onStart = () => {
    if (mode === 'free') return start({ mode: 'free' })
    // İzin penceresi yalnızca bu tıklamanın içinden açılabilir; oturum cevabı beklemeden başlar
    if (notifyOn && permission === 'default') void askNotifyPermission().then(setPermission)
    const p = PRESETS.find(x => x.id === preset)
    start({
      mode: 'period',
      workMin: p ? p.work : clamp(customWork, 1, 180),
      breakMin: p ? p.brk : clamp(customBreak, 1, 60),
    })
  }

  return (
    <div className="overlay setup">
      <div className="card">
        <h1>Odak Kütüphanesi</h1>
        <p className="muted">Bir yer seç, otur, birlikte çalışalım.</p>

        <div className="seg" role="radiogroup" aria-label="Zamanlayıcı türü">
          <button className={mode === 'period' ? 'on' : ''} onClick={() => setMode('period')}>
            Periyot
          </button>
          <button className={mode === 'free' ? 'on' : ''} onClick={() => setMode('free')}>
            Serbest
          </button>
        </div>

        {mode === 'period' ? (
          <div className="presets">
            {PRESETS.map(p => (
              <button key={p.id} className={preset === p.id ? 'chip on' : 'chip'} onClick={() => setPreset(p.id)}>
                {p.work} / {p.brk}
              </button>
            ))}
            <button className={preset === 'custom' ? 'chip on' : 'chip'} onClick={() => setPreset('custom')}>
              Özel
            </button>
            {preset === 'custom' && (
              <div className="custom">
                <label>
                  Çalışma
                  <input type="number" min={1} max={180} value={customWork} onChange={e => setCustomWork(+e.target.value)} />
                  dk
                </label>
                <label>
                  Mola
                  <input type="number" min={1} max={60} value={customBreak} onChange={e => setCustomBreak(+e.target.value)} />
                  dk
                </label>
              </div>
            )}
          </div>
        ) : null}

        {mode === 'period' && (
          <div className="notify-row">
            <label className="toggle">
              <input type="checkbox" checked={!autoContinue} onChange={e => setAutoContinue(!e.target.checked)} />
              Mola ve dönüşü ben başlatayım
            </label>
            <p className="muted small">
              {autoContinue
                ? 'Süre dolunca sonraki aşama kendiliğinden başlar.'
                : 'Süre dolunca sayaç durur, sen onaylayınca devam eder.'}
            </p>
          </div>
        )}

        {mode === 'period' && permission !== 'unsupported' && (
          <div className="notify-row">
            <div className="notify-line">
              <label className="toggle">
                <input type="checkbox" checked={notifyOn} onChange={e => setNotifyOn(e.target.checked)} />
                Başka sekmedeyken bildir
              </label>
              {notifyOn && permission !== 'denied' && (
                <button type="button" className="link" onClick={() => void testNotification().then(setPermission)}>
                  Dene
                </button>
              )}
            </div>
            {notifyOn && permission === 'denied' && (
              <p className="muted small">
                Tarayıcı bildirimleri engelliyor. Adres çubuğundaki simgeden bu site için izin verebilirsin.
              </p>
            )}
          </div>
        )}

        {mode === 'free' && (
          <p className="muted small">Süre yukarı sayar, istediğin zaman bitirirsin.</p>
        )}

        <div className="field">
          <span className="field-label">Pencerenin dışı</span>
          <WeatherPicker />
        </div>

        <div className="sound-row">
          <label className="toggle">
            <input type="checkbox" checked={soundOn} onChange={toggleSound} />
            Ortam sesi
          </label>
          <VolumeSlider />
        </div>

        <button className="primary" onClick={onStart}>
          Çalışmaya başla
        </button>

        <DayTotal />
      </div>
    </div>
  )
}
