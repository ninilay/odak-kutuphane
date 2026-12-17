import { useStore } from '../store'
import { resolveTime, resolveWeather, TIME_LABEL, TIME_OPTIONS, WEATHER_LABEL, WEATHER_OPTIONS } from '../lib/weather'

/** Hava ve günün saati seçimi: kurulum kartında ve üst bardaki açılır panelde kullanılır. */
export default function WeatherPicker() {
  const weatherMode = useStore(s => s.weatherMode)
  const timeMode = useStore(s => s.timeMode)
  const setWeatherMode = useStore(s => s.setWeatherMode)
  const setTimeMode = useStore(s => s.setTimeMode)
  // Otomatik seçimlerde şu anki sonucu göster (dakikada bir yeterli)
  const resolved = useStore(s => {
    const minute = Math.floor(s.now / 60_000) * 60_000
    return `${TIME_LABEL[resolveTime(s.timeMode, minute)]}, ${WEATHER_LABEL[resolveWeather(s.weatherMode, minute)]}`
  })

  return (
    <div className="weather-picker">
      <div className="wp-row" role="radiogroup" aria-label="Hava">
        {WEATHER_OPTIONS.map(o => (
          <button
            key={o.id}
            role="radio"
            aria-checked={weatherMode === o.id}
            className={weatherMode === o.id ? 'chip on' : 'chip'}
            onClick={() => setWeatherMode(o.id)}
            title={o.label}
          >
            <span aria-hidden="true">{o.icon}</span> {o.label}
          </button>
        ))}
      </div>
      <div className="wp-row" role="radiogroup" aria-label="Günün saati">
        {TIME_OPTIONS.map(o => (
          <button
            key={o.id}
            role="radio"
            aria-checked={timeMode === o.id}
            className={timeMode === o.id ? 'chip on' : 'chip'}
            onClick={() => setTimeMode(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {(weatherMode === 'oto' || timeMode === 'gercek') && <p className="muted small">Şu an: {resolved}</p>}
    </div>
  )
}
