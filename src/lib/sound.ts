// Tüm sesler dosya indirmeden Web Audio ile üretilir.
// - Oda: yumuşak kahverengi gürültü (kütüphane uğultusu)
// - Hava: yağmur, cama vuran damlalar, rüzgâr, gök gürültüsü, kuş cıvıltısı, cırcır böceği
// - Periyot geçişinde kısa bir çan

import type { TimeOfDay, WeatherKind } from './weather'

let ctx: AudioContext | null = null
let out: GainNode | null = null // ana ses düzeyi: her şey buradan geçer
let volume = 0.8
let room: GainNode | null = null
let wx: GainNode | null = null // hava sesleri ana kanalı (ses kapatılınca 0)
let rainGain: GainNode, windGain: GainNode, windFilter: BiquadFilterNode, fxBus: GainNode
let brownBuf: AudioBuffer, whiteBuf: AudioBuffer
let wxLevel = 0

const target = { rain: 0, wind: 0, birds: 0, crickets: 0, storm: 0 }

function noise(c: AudioContext, kind: 'white' | 'brown' | 'pink', seconds: number) {
  const len = Math.floor(c.sampleRate * seconds)
  const buf = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let last = 0
    let b0 = 0, b1 = 0, b2 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      if (kind === 'white') d[i] = w
      else if (kind === 'brown') {
        last = (last + 0.02 * w) / 1.02
        d[i] = last * 3.2
      } else {
        b0 = 0.99765 * b0 + w * 0.099046
        b1 = 0.963 * b1 + w * 0.2965164
        b2 = 0.57 * b2 + w * 1.0526913
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18
      }
    }
  }
  return buf
}

function loop(c: AudioContext, buf: AudioBuffer) {
  const s = c.createBufferSource()
  s.buffer = buf
  s.loop = true
  s.loopStart = Math.random() * (buf.duration - 1)
  s.start(0, s.loopStart)
  return s
}

function ensure() {
  if (ctx) return ctx
  const c = (ctx = new AudioContext())
  out = c.createGain()
  out.gain.value = volume * volume // kulak logaritmik duyar: kaydırıcının ortası gerçekten yarı ses gibi gelsin
  out.connect(c.destination)
  brownBuf = noise(c, 'brown', 4)
  whiteBuf = noise(c, 'white', 2)
  const pinkBuf = noise(c, 'pink', 5)

  // Oda uğultusu
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 900
  room = c.createGain()
  room.gain.value = 0
  loop(c, brownBuf).connect(lp).connect(room).connect(out)

  wx = c.createGain()
  wx.gain.value = 0
  wx.connect(out)

  // Yağmur: geniş bantlı hışırtı + çatıdaki alçak gürültü
  rainGain = c.createGain()
  rainGain.gain.value = 0
  rainGain.connect(wx)
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 450
  const rlp = c.createBiquadFilter()
  rlp.type = 'lowpass'
  rlp.frequency.value = 7000
  loop(c, pinkBuf).connect(hp).connect(rlp).connect(rainGain)
  const roof = c.createBiquadFilter()
  roof.type = 'lowpass'
  roof.frequency.value = 350
  const roofGain = c.createGain()
  roofGain.gain.value = 0.6
  loop(c, brownBuf).connect(roof).connect(roofGain).connect(rainGain)

  // Rüzgâr: bant geçiren filtrenin frekansı ve şiddeti yavaşça dolaşır (uğultu, esinti)
  windGain = c.createGain()
  windGain.gain.value = 0
  windFilter = c.createBiquadFilter()
  windFilter.type = 'bandpass'
  windFilter.frequency.value = 500
  windFilter.Q.value = 0.9
  loop(c, pinkBuf).connect(windFilter).connect(windGain).connect(wx)

  // Tek seferlik sesler (damla tıkırtısı, kuş, böcek, gök gürültüsü)
  fxBus = c.createGain()
  fxBus.connect(wx)

  setInterval(schedule, 100)
  return c
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function pan(c: AudioContext, value: number) {
  const p = c.createStereoPanner()
  p.pan.value = value
  p.connect(fxBus)
  return p
}

/** Cama vuran tek bir damlanın kısa tıkırtısı. */
function tick(c: AudioContext, t: number, loud: number) {
  const s = c.createBufferSource()
  s.buffer = whiteBuf
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = rnd(2200, 6000)
  bp.Q.value = rnd(4, 10)
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(loud * rnd(0.15, 0.5), t + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, t + rnd(0.02, 0.06))
  s.connect(bp).connect(g).connect(pan(c, rnd(-0.6, 0.6)))
  s.start(t, Math.random() * 1.5)
  s.stop(t + 0.08)
}

/** Kısa bir kuş cıvıltısı: hızlı frekans kaymalı birkaç nota. */
function chirp(c: AudioContext, t: number, loud: number) {
  const p = pan(c, rnd(-0.8, 0.8))
  const notes = 2 + Math.floor(Math.random() * 5)
  const base = rnd(2600, 4600)
  const up = Math.random() < 0.5
  for (let i = 0; i < notes; i++) {
    const o = c.createOscillator()
    const g = c.createGain()
    const d = rnd(0.05, 0.13)
    const f0 = base * rnd(0.85, 1.15)
    o.type = 'sine'
    o.frequency.setValueAtTime(up ? f0 * 0.75 : f0 * 1.25, t)
    o.frequency.exponentialRampToValueAtTime(up ? f0 * 1.3 : f0 * 0.7, t + d)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(loud * 0.05, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(g).connect(p)
    o.start(t)
    o.stop(t + d + 0.02)
    t += d + rnd(0.03, 0.12)
  }
}

/** Cırcır böceği: 4-5 kHz civarında üç hızlı vuruş. */
function cricket(c: AudioContext, t: number, loud: number, f: number, side: number) {
  const p = pan(c, side)
  for (let i = 0; i < 3; i++) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = 'sine'
    o.frequency.value = f
    const s = t + i * 0.055
    g.gain.setValueAtTime(0, s)
    g.gain.linearRampToValueAtTime(loud * 0.018, s + 0.008)
    g.gain.linearRampToValueAtTime(0, s + 0.035)
    o.connect(g).connect(p)
    o.start(s)
    o.stop(s + 0.04)
  }
}

let nextGust = 0
let nextBird = 0
let nextCricket = 0
const crickets = [
  { f: 4400, side: -0.5, phase: 0 },
  { f: 4750, side: 0.6, phase: 0.37 },
]

function schedule() {
  const c = ctx
  if (!c || c.state !== 'running' || wxLevel < 0.001) return
  const now = c.currentTime

  // Rüzgâr esintileri
  if (now >= nextGust) {
    nextGust = now + rnd(1.2, 3.5)
    windFilter.frequency.setTargetAtTime(rnd(250, 900), now, 1.2)
    windGain.gain.setTargetAtTime(target.wind * rnd(0.55, 1.35) * 0.55, now, 1.5)
  }

  // Cama vuran damlalar
  const n = target.rain * (target.storm ? 14 : 8) * 0.1
  for (let k = Math.floor(n + Math.random()); k > 0; k--) tick(c, now + Math.random() * 0.1, target.rain)

  // Kuşlar
  if (target.birds > 0 && now >= nextBird) {
    nextBird = now + rnd(2.5, 9) / target.birds
    chirp(c, now + 0.05, target.birds)
    if (Math.random() < 0.4) chirp(c, now + rnd(0.6, 1.4), target.birds * 0.6)
  }

  // Cırcır böcekleri
  if (target.crickets > 0 && now >= nextCricket) {
    nextCricket = now + 0.9
    for (const cr of crickets) if (Math.random() < 0.85) cricket(c, now + cr.phase, target.crickets, cr.f, cr.side)
  }
}

/** Kullanıcının ses düzeyi (0..1). */
export function setVolume(v: number) {
  volume = Math.min(1, Math.max(0, v))
  if (ctx && out) out.gain.setTargetAtTime(volume * volume, ctx.currentTime, 0.05)
}

/** level: 0 = sessiz, 1 = tam */
export function setAmbient(level: number) {
  if (level <= 0 && !ctx) return
  const c = ensure()
  if (c.state === 'suspended') void c.resume()
  wxLevel = level
  room!.gain.setTargetAtTime(level * 0.22, c.currentTime, 0.8)
  wx!.gain.setTargetAtTime(level, c.currentTime, 0.8)
}

/** Havaya ve günün saatine göre katmanların hedef seviyeleri. */
export function setWeatherSound(w: WeatherKind, tod: TimeOfDay) {
  target.rain = w === 'firtina' ? 0.9 : w === 'yagmur' ? 0.6 : 0
  target.wind = w === 'firtina' ? 1 : w === 'kar' ? 0.45 : w === 'bulutlu' ? 0.18 : w === 'yagmur' ? 0.15 : 0.05
  target.storm = w === 'firtina' ? 1 : 0
  const calm = w === 'acik' ? 1 : w === 'bulutlu' ? 0.55 : 0
  target.birds = calm * (tod === 'sabah' ? 1 : tod === 'gunduz' ? 0.55 : tod === 'aksam' ? 0.25 : 0)
  target.crickets = calm * (tod === 'gece' ? 1 : tod === 'aksam' ? 0.35 : 0)
  if (!ctx) return
  rainGain.gain.setTargetAtTime(target.rain * 0.55, ctx.currentTime, 2.5)
  windGain.gain.setTargetAtTime(target.wind * 0.55, ctx.currentTime, 2.5)
}

/** Gök gürültüsü: önce (yakınsa) çatırtı, sonra derinden yuvarlanan gürültü. */
export function thunder(delay: number, power: number) {
  const c = ctx
  if (!c || c.state !== 'running' || wxLevel < 0.001) return
  const t = c.currentTime + delay
  const dur = 4 + power * 3

  const s = c.createBufferSource()
  s.buffer = brownBuf
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(300 + power * 900, t)
  lp.frequency.exponentialRampToValueAtTime(90, t + dur * 0.6)
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.5 + power * 0.7, t + rnd(0.08, 0.3))
  // Yuvarlanma: birkaç kabarma ve sönüm
  let at = t + 0.4
  for (let i = 0; i < 3; i++) {
    g.gain.linearRampToValueAtTime((0.25 + Math.random() * 0.45) * (1 - i * 0.25) * (0.6 + power * 0.6), at + rnd(0.3, 0.7))
    at += rnd(0.6, 1.1)
  }
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(lp).connect(g).connect(fxBus)
  s.start(t, Math.random() * 2)
  s.stop(t + dur + 0.1)

  if (power > 0.7) {
    const k = c.createBufferSource()
    k.buffer = whiteBuf
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 900
    const kg = c.createGain()
    kg.gain.setValueAtTime(0, t)
    kg.gain.linearRampToValueAtTime(0.25 * power, t + 0.01)
    kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
    k.connect(hp).connect(kg).connect(fxBus)
    k.start(t)
    k.stop(t + 0.4)
  }
}

export function chime() {
  const c = ensure()
  if (c.state === 'suspended') void c.resume()
  const t = c.currentTime
  for (const [freq, delay] of [[880, 0], [1320, 0.18]] as const) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = 'sine'
    o.frequency.value = freq
    g.gain.setValueAtTime(0, t + delay)
    g.gain.linearRampToValueAtTime(0.18, t + delay + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.6)
    o.connect(g).connect(out!)
    o.start(t + delay)
    o.stop(t + delay + 1.7)
  }
}
