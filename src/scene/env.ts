import * as THREE from 'three'
import type { TimeOfDay, WeatherKind } from '../lib/weather'

// Dışarının görünümü: günün saati + hava. Sahnedeki her parça (gökyüzü, ışık, yağış)
// bu canlı nesneyi okur; değerler hedefe doğru yumuşakça kayar, geçişler ani olmaz.

type Base = {
  skyTop: string
  skyBot: string
  sun: [number, number]
  sunColor: string
  sunSize: number
  moon: boolean
  stars: number
  light: string
  lightInt: number
  ambient: number
  skyline: string
  cityLights: number
}

const BASE: Record<TimeOfDay, Base> = {
  sabah: { skyTop: '#6d98d4', skyBot: '#f4c79c', sun: [-0.45, 0.02], sunColor: '#ffd9a6', sunSize: 0.11, moon: false, stars: 0, light: '#ffd2a0', lightInt: 1.3, ambient: 0.3, skyline: '#56607a', cityLights: 0.15 },
  gunduz: { skyTop: '#4a8ad8', skyBot: '#bcdaf4', sun: [0.62, 0.72], sunColor: '#fffbea', sunSize: 0.09, moon: false, stars: 0, light: '#fff3df', lightInt: 1.8, ambient: 0.5, skyline: '#6f7f95', cityLights: 0 },
  aksam: { skyTop: '#3a3c78', skyBot: '#f2874a', sun: [0.55, -0.22], sunColor: '#ffae66', sunSize: 0.15, moon: false, stars: 0.15, light: '#ff9a5c', lightInt: 1.0, ambient: 0.18, skyline: '#2c2638', cityLights: 0.7 },
  gece: { skyTop: '#0d1530', skyBot: '#2b3d6b', sun: [0.3, 0.42], sunColor: '#f6ecc8', sunSize: 0.1, moon: true, stars: 1, light: '#9fb4e8', lightInt: 0.35, ambient: 0, skyline: '#0c0f19', cityLights: 1 },
}

const COVER: Record<WeatherKind, number> = { acik: 0.15, bulutlu: 0.7, yagmur: 0.9, firtina: 1, kar: 0.85 }
const RAIN: Record<WeatherKind, number> = { acik: 0, bulutlu: 0, yagmur: 0.6, firtina: 1, kar: 0 }
const WIND: Record<WeatherKind, number> = { acik: 0, bulutlu: 0.15, yagmur: 0.15, firtina: 1, kar: 0.3 }

export type Env = {
  skyTop: THREE.Color
  skyBot: THREE.Color
  sun: THREE.Vector2
  sunColor: THREE.Color
  sunSize: number
  sunVis: number
  moonVis: number
  stars: number
  light: THREE.Color
  lightInt: number
  ambient: number
  skyline: THREE.Color
  cityLights: number
  cover: number
  cloud: THREE.Color
  rain: number
  snow: number
  wind: number
  storm: number
  /** Şimşek parlaması (0..1), Weather bileşeni yazar. */
  flash: number
}

const blank = (): Env => ({
  skyTop: new THREE.Color(),
  skyBot: new THREE.Color(),
  sun: new THREE.Vector2(),
  sunColor: new THREE.Color(),
  sunSize: 0.1,
  sunVis: 0,
  moonVis: 0,
  stars: 0,
  light: new THREE.Color(),
  lightInt: 0,
  ambient: 0,
  skyline: new THREE.Color(),
  cityLights: 0,
  cover: 0,
  cloud: new THREE.Color(),
  rain: 0,
  snow: 0,
  wind: 0,
  storm: 0,
  flash: 0,
})

const tmp = new THREE.Color()

export function targetEnv(tod: TimeOfDay, w: WeatherKind, out: Env = blank()): Env {
  const b = BASE[tod]
  const cover = COVER[w]
  const night = tod === 'gece' ? 1 : tod === 'aksam' ? 0.45 : 0
  const overcast = Math.max(0, cover - 0.2) / 0.8 // 0: açık .. 1: kapalı
  const dark = w === 'firtina' ? 0.55 : w === 'yagmur' ? 0.3 : 0

  // Kapalı havada gökyüzü griye döner; karda daha açık, fırtınada daha koyu gri
  const greyTop = tmp.set(w === 'kar' ? '#8e97a5' : '#7f8995').lerp(new THREE.Color('#1a1d24'), night).multiplyScalar(1 - dark)
  out.skyTop.set(b.skyTop).lerp(greyTop, overcast * 0.85)
  const greyBot = new THREE.Color(w === 'kar' ? '#b2b8c1' : '#a9b0b9').lerp(new THREE.Color('#262a33'), night).multiplyScalar(1 - dark * 0.8)
  out.skyBot.set(b.skyBot).lerp(greyBot, overcast * 0.85)

  out.sun.set(b.sun[0], b.sun[1])
  out.sunColor.set(b.sunColor)
  out.sunSize = b.sunSize
  out.sunVis = b.moon ? 0 : (1 - overcast) ** 2
  out.moonVis = b.moon ? (1 - overcast) ** 2 : 0
  out.stars = b.stars * (1 - overcast)

  out.light.set(b.light).lerp(new THREE.Color(night > 0.9 ? '#7f8aa6' : '#c3ccd8'), overcast * 0.7)
  out.lightInt = b.lightInt * (1 - 0.55 * overcast) * (1 - dark * 0.5)
  out.ambient = b.ambient * (1 - 0.45 * overcast)
  out.skyline.set(b.skyline).lerp(out.skyBot, 0.25 + overcast * 0.2).multiplyScalar(0.7)
  out.cityLights = b.cityLights

  out.cover = cover
  out.cloud.set('#ffffff').lerp(new THREE.Color('#8a919c'), overcast).lerp(new THREE.Color('#1c2029'), night * 0.85).multiplyScalar(1 - dark * 0.6)
  if (tod === 'aksam' && w === 'acik') out.cloud.lerp(new THREE.Color('#f0a080'), 0.5)
  if (tod === 'sabah' && w === 'acik') out.cloud.lerp(new THREE.Color('#ffe0c8'), 0.4)

  out.rain = RAIN[w]
  out.snow = w === 'kar' ? 1 : 0
  out.wind = WIND[w]
  out.storm = w === 'firtina' ? 1 : 0
  return out
}

/** Sahnenin şu anki (yumuşatılmış) dış ortamı. */
export const env: Env = targetEnv('gece', 'acik')
const target = blank()
let initialised = false

export function stepEnv(tod: TimeOfDay, w: WeatherKind, dt: number) {
  targetEnv(tod, w, target)
  // İlk karede doğrudan hedefe otur; sonra ~4 sn'lik geçişlerle kay
  const k = initialised ? 1 - Math.exp(-0.8 * dt) : 1
  initialised = true
  for (const key of Object.keys(target) as (keyof Env)[]) {
    if (key === 'flash') continue
    const a = env[key]
    const b = target[key]
    if (a instanceof THREE.Color) a.lerp(b as THREE.Color, k)
    else if (a instanceof THREE.Vector2) a.lerp(b as THREE.Vector2, k)
    else (env[key] as number) = (a as number) + ((b as number) - (a as number)) * k
  }
}
