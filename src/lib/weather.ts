// Hava durumu ve günün saati. "Otomatik" hava her 15 dakikada bir değişebilir;
// seçim zaman dilimine göre deterministik olduğundan iki sekme de aynı havayı görür.

export type WeatherKind = 'acik' | 'bulutlu' | 'yagmur' | 'firtina' | 'kar'
export type WeatherMode = 'oto' | WeatherKind
export type TimeOfDay = 'sabah' | 'gunduz' | 'aksam' | 'gece'
export type TimeMode = 'gercek' | TimeOfDay

export const WEATHER_OPTIONS: { id: WeatherMode; label: string; icon: string }[] = [
  { id: 'oto', label: 'Otomatik', icon: '🔄' },
  { id: 'acik', label: 'Açık', icon: '☀️' },
  { id: 'bulutlu', label: 'Bulutlu', icon: '☁️' },
  { id: 'yagmur', label: 'Yağmurlu', icon: '🌧️' },
  { id: 'firtina', label: 'Fırtınalı', icon: '⛈️' },
  { id: 'kar', label: 'Karlı', icon: '❄️' },
]

export const TIME_OPTIONS: { id: TimeMode; label: string }[] = [
  { id: 'gercek', label: 'Gerçek saat' },
  { id: 'sabah', label: 'Sabah' },
  { id: 'gunduz', label: 'Öğle' },
  { id: 'aksam', label: 'Akşam' },
  { id: 'gece', label: 'Gece' },
]

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  acik: 'açık',
  bulutlu: 'bulutlu',
  yagmur: 'yağmurlu',
  firtina: 'fırtınalı',
  kar: 'karlı',
}
export const TIME_LABEL: Record<TimeOfDay, string> = { sabah: 'sabah', gunduz: 'öğle', aksam: 'akşam', gece: 'gece' }

const SLOT_MS = 15 * 60_000

function hash(n: number) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

export function resolveWeather(mode: WeatherMode, now: number): WeatherKind {
  if (mode !== 'oto') return mode
  const month = new Date(now).getMonth()
  const winter = month === 11 || month <= 1
  const table: [WeatherKind, number][] = winter
    ? [['acik', 0.22], ['bulutlu', 0.26], ['yagmur', 0.2], ['firtina', 0.08], ['kar', 0.24]]
    : [['acik', 0.4], ['bulutlu', 0.25], ['yagmur', 0.25], ['firtina', 0.1]]
  let r = hash(Math.floor(now / SLOT_MS))
  for (const [k, w] of table) {
    if (r < w) return k
    r -= w
  }
  return 'acik'
}

export function resolveTime(mode: TimeMode, now: number): TimeOfDay {
  if (mode !== 'gercek') return mode
  const h = new Date(now).getHours() + new Date(now).getMinutes() / 60
  if (h >= 6 && h < 10) return 'sabah'
  if (h >= 10 && h < 17) return 'gunduz'
  if (h >= 17 && h < 20) return 'aksam'
  return 'gece'
}
