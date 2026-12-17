import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useStore } from '../store'
import { resolveTime, resolveWeather } from '../lib/weather'
import { thunder } from '../lib/sound'
import { env, stepEnv } from './env'

// Pencerenin dışı: gökyüzü, güneş/ay, yıldızlar, bulutlar, uzaktaki şehir silüeti,
// yağmur, kar, şimşek ve camdaki damlalar. Hepsi canlı `env` nesnesinden beslenir.

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function radialTexture(stops: [number, string][], size = 64) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [o, col] of stops) grad.addColorStop(o, col)
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function cloudTexture(seed: number) {
  const W = 256
  const H = 128
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const rnd = mulberry32(seed)
  for (let i = 0; i < 22; i++) {
    const x = W * (0.18 + rnd() * 0.64)
    const y = H * (0.45 + rnd() * 0.25)
    const r = H * (0.16 + rnd() * 0.22) * (1 - Math.abs(x / W - 0.5))
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, 'rgba(255,255,255,0.55)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, W, H)
  }
  // Alt kısım hafif gölgeli: bulut hacimli dursun
  const shade = g.createLinearGradient(0, 0, 0, H)
  shade.addColorStop(0.4, 'rgba(0,0,0,0)')
  shade.addColorStop(1, 'rgba(0,0,0,0.35)')
  g.globalCompositeOperation = 'source-atop'
  g.fillStyle = shade
  g.fillRect(0, 0, W, H)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const SKY_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const SKY_FRAG = /* glsl */ `
uniform vec3 top; uniform vec3 bot; uniform float flash;
varying vec2 vUv;
void main() {
  float k = smoothstep(0.22, 0.78, vUv.y);
  vec3 c = mix(bot, top, k);
  c = mix(c, vec3(0.78, 0.82, 1.0), flash);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** Gökyüzü, güneş/ay, yıldızlar ve bulutlar (pencerenin arkasında). */
function Sky() {
  const uniforms = useMemo(() => ({ top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, flash: { value: 0 } }), [])
  const disk = useRef<THREE.Mesh>(null)
  const diskMat = useRef<THREE.MeshBasicMaterial>(null)
  const glow = useRef<THREE.Mesh>(null)
  const glowMat = useRef<THREE.MeshBasicMaterial>(null)
  const starsMat = useRef<THREE.PointsMaterial>(null)
  const glowTex = useMemo(() => radialTexture([[0, 'rgba(255,255,255,0.9)'], [0.25, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]), [])

  const starGeo = useMemo(() => {
    const rnd = mulberry32(5)
    const pts: number[] = []
    for (let i = 0; i < 60; i++) pts.push(-1.8 + rnd() * 3.8, -0.3 + rnd() * 1.6, 0.005)
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  }, [])

  const clouds = useMemo(() => {
    const rnd = mulberry32(11)
    return Array.from({ length: 9 }, (_, i) => ({
      tex: cloudTexture(100 + i),
      x0: -2 + rnd() * 4.3,
      y: 0.15 + rnd() * 0.95,
      w: 0.9 + rnd() * 0.9,
      z: 0.02 + i * 0.008,
      speed: 0.6 + rnd() * 0.8,
    }))
  }, [])
  const cloudRefs = useRef<(THREE.Mesh | null)[]>([])
  const drift = useRef(0)

  useFrame((_, dt) => {
    uniforms.top.value.copy(env.skyTop)
    uniforms.bot.value.copy(env.skyBot)
    uniforms.flash.value = env.flash * 0.85
    if (disk.current && diskMat.current && glow.current && glowMat.current) {
      disk.current.position.set(env.sun.x, env.sun.y, 0.01)
      disk.current.scale.setScalar(env.sunSize)
      diskMat.current.color.copy(env.sunColor)
      diskMat.current.opacity = Math.min(1, env.sunVis + env.moonVis)
      glow.current.position.set(env.sun.x, env.sun.y, 0.008)
      glow.current.scale.setScalar(env.sunSize * (env.moonVis > 0.5 ? 4 : 9))
      glowMat.current.color.copy(env.sunColor)
      glowMat.current.opacity = env.sunVis * 0.75 + env.moonVis * 0.25
    }
    if (starsMat.current) starsMat.current.opacity = env.stars
    drift.current += dt * (0.012 + env.wind * 0.05)
    clouds.forEach((c, i) => {
      const m = cloudRefs.current[i]
      if (!m) return
      const span = 4.6
      m.position.x = ((((c.x0 + drift.current * c.speed + 2.3) % span) + span) % span) - 2.3
      const mat = m.material as THREE.MeshBasicMaterial
      mat.opacity = THREE.MathUtils.clamp(env.cover * 1.35 - i / clouds.length, 0, 1) * 0.95
      mat.color.copy(env.cloud).lerp(new THREE.Color('#ffffff'), env.flash * 0.6)
    })
  })

  return (
    <group position={[0, 1.75, -3.0]}>
      <mesh>
        <planeGeometry args={[7, 4.6]} />
        <shaderMaterial vertexShader={SKY_VERT} fragmentShader={SKY_FRAG} uniforms={uniforms} fog={false} />
      </mesh>
      <points geometry={starGeo}>
        <pointsMaterial ref={starsMat} color="#eef2ff" size={2} sizeAttenuation={false} transparent depthWrite={false} fog={false} />
      </points>
      <mesh ref={glow}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={glowMat} map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </mesh>
      <mesh ref={disk}>
        <circleGeometry args={[1, 28]} />
        <meshBasicMaterial ref={diskMat} transparent depthWrite={false} fog={false} />
      </mesh>
      {clouds.map((c, i) => (
        <mesh key={i} ref={el => void (cloudRefs.current[i] = el)} position={[c.x0, c.y, c.z]}>
          <planeGeometry args={[c.w, c.w * 0.5]} />
          <meshBasicMaterial map={c.tex} transparent depthWrite={false} fog={false} opacity={0} />
        </mesh>
      ))}
    </group>
  )
}

/** Uzaktaki çatılar, bir kubbe ve minare; akşam ve gece pencereleri yanar. */
function Skyline() {
  const { body, windows } = useMemo(() => {
    const rnd = mulberry32(3)
    const base = 0.45
    const shape = new THREE.Shape()
    shape.moveTo(-2.6, base)
    const wins: THREE.BufferGeometry[] = []
    let x = -2.6
    while (x < 2.8) {
      const w = 0.16 + rnd() * 0.3
      const top = 1.02 + rnd() * 0.36
      shape.lineTo(x, top)
      if (rnd() < 0.35) {
        shape.lineTo(x + w / 2, top + 0.08 + rnd() * 0.06) // kırma çatı
        shape.lineTo(x + w, top)
      } else {
        if (rnd() < 0.5) {
          // baca
          const cx = x + w * (0.2 + rnd() * 0.5)
          shape.lineTo(cx, top)
          shape.lineTo(cx, top + 0.05)
          shape.lineTo(cx + 0.03, top + 0.05)
          shape.lineTo(cx + 0.03, top)
        }
        shape.lineTo(x + w, top)
      }
      for (let wy = top - 0.07; wy > 0.95; wy -= 0.07)
        for (let wx = x + 0.03; wx < x + w - 0.03; wx += 0.055)
          if (rnd() < 0.35) {
            const p = new THREE.PlaneGeometry(0.022, 0.03)
            p.translate(wx + 0.011, wy, 0.002)
            wins.push(p)
          }
      x += w
    }
    shape.lineTo(2.8, base)
    shape.lineTo(-2.6, base)
    const parts: THREE.BufferGeometry[] = [new THREE.ShapeGeometry(shape)]
    // Kubbe ve minare
    const dome = new THREE.CircleGeometry(0.16, 20, 0, Math.PI)
    dome.translate(0.3, 1.28, -0.01)
    const drum = new THREE.PlaneGeometry(0.34, 0.12)
    drum.translate(0.3, 1.22, -0.01)
    const finial = new THREE.PlaneGeometry(0.008, 0.06)
    finial.translate(0.3, 1.47, -0.01)
    const shaft = new THREE.PlaneGeometry(0.035, 0.55)
    shaft.translate(0.62, 1.42, -0.01)
    const balcony = new THREE.PlaneGeometry(0.06, 0.018)
    balcony.translate(0.62, 1.55, -0.01)
    const cone = new THREE.ConeGeometry(0.02, 0.12, 4)
    cone.translate(0.62, 1.755, -0.01)
    parts.push(dome, drum, finial, shaft, balcony, cone)
    const merged = mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)).map(p => {
      p.deleteAttribute('normal')
      p.deleteAttribute('uv')
      return p
    }))!
    return { body: merged, windows: mergeGeometries(wins)! }
  }, [])
  const bodyMat = useRef<THREE.MeshBasicMaterial>(null)
  const winMat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    bodyMat.current?.color.copy(env.skyline).lerp(new THREE.Color('#9aa3c0'), env.flash * 0.5)
    if (winMat.current) winMat.current.opacity = env.cityLights * 0.85
  })
  return (
    <group position={[0, 0, -2.86]}>
      <mesh geometry={body}>
        <meshBasicMaterial ref={bodyMat} fog={false} />
      </mesh>
      <mesh geometry={windows}>
        <meshBasicMaterial ref={winMat} color="#ffcf7e" transparent depthWrite={false} fog={false} />
      </mesh>
    </group>
  )
}

// Yağış alanı: pencerenin arkası (dünya koordinatları)
const AREA = { x0: -0.9, x1: 1.3, y0: 0.75, y1: 2.8, z0: -2.42, z1: -2.84 }

function Rain() {
  const N = 700
  const { geo, drops } = useMemo(() => {
    const rnd = mulberry32(9)
    const drops = Array.from({ length: N }, () => ({
      x: AREA.x0 + rnd() * (AREA.x1 - AREA.x0),
      y: AREA.y0 + rnd() * (AREA.y1 - AREA.y0),
      z: AREA.z1 + rnd() * (AREA.z0 - AREA.z1),
      v: 5.5 + rnd() * 2.5,
    }))
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3))
    return { geo, drops }
  }, [])
  const mat = useRef<THREE.LineBasicMaterial>(null)
  const lines = useRef<THREE.LineSegments>(null)
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const count = Math.floor(N * env.rain)
    if (lines.current) lines.current.visible = count > 0
    if (count === 0) return
    const pos = geo.attributes.position.array as Float32Array
    const len = 0.07 + env.storm * 0.05
    const slant = -0.25 - env.wind * 0.35
    for (let i = 0; i < count; i++) {
      const d = drops[i]
      d.y -= d.v * dt
      d.x += slant * d.v * dt * 0.3
      if (d.y < AREA.y0) {
        d.y += AREA.y1 - AREA.y0
        d.x = AREA.x0 + Math.random() * (AREA.x1 - AREA.x0)
      }
      const o = i * 6
      pos[o] = d.x
      pos[o + 1] = d.y
      pos[o + 2] = d.z
      pos[o + 3] = d.x - slant * len * 0.3
      pos[o + 4] = d.y + len
      pos[o + 5] = d.z
    }
    geo.attributes.position.needsUpdate = true
    geo.setDrawRange(0, count * 2)
    if (mat.current) {
      mat.current.color.copy(env.skyBot).lerp(new THREE.Color('#ffffff'), 0.35 + env.flash * 0.5)
      mat.current.opacity = 0.3 + env.storm * 0.12
    }
  })
  return (
    <lineSegments ref={lines} geometry={geo} frustumCulled={false}>
      <lineBasicMaterial ref={mat} transparent depthWrite={false} fog={false} />
    </lineSegments>
  )
}

function Snow() {
  const N = 420
  const { geo, flakes } = useMemo(() => {
    const rnd = mulberry32(17)
    const flakes = Array.from({ length: N }, () => ({
      x: AREA.x0 + rnd() * (AREA.x1 - AREA.x0),
      y: AREA.y0 + rnd() * (AREA.y1 - AREA.y0),
      z: AREA.z1 + rnd() * (AREA.z0 - AREA.z1), // yalnızca duvarın dışında
      v: 0.18 + rnd() * 0.22,
      ph: rnd() * Math.PI * 2,
    }))
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    return { geo, flakes }
  }, [])
  const tex = useMemo(() => radialTexture([[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']], 32), [])
  const mat = useRef<THREE.PointsMaterial>(null)
  const pts = useRef<THREE.Points>(null)
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    if (pts.current) pts.current.visible = env.snow > 0.01
    if (env.snow <= 0.01) return
    const pos = geo.attributes.position.array as Float32Array
    for (let i = 0; i < N; i++) {
      const f = flakes[i]
      f.y -= f.v * dt
      f.x += (Math.sin(t * 0.9 + f.ph) * 0.06 - env.wind * 0.12) * dt
      if (f.y < AREA.y0) {
        f.y = AREA.y1
        f.x = AREA.x0 + Math.random() * (AREA.x1 - AREA.x0 + 0.4)
      }
      if (f.x < AREA.x0 - 0.2) f.x = AREA.x1
      pos[i * 3] = f.x
      pos[i * 3 + 1] = f.y
      pos[i * 3 + 2] = f.z
    }
    geo.attributes.position.needsUpdate = true
    if (mat.current) {
      mat.current.opacity = env.snow * 0.95
      mat.current.color.set('#ffffff').lerp(env.skyBot, 0.1)
    }
  })
  return (
    <points ref={pts} geometry={geo} frustumCulled={false}>
      <pointsMaterial ref={mat} map={tex} size={0.04} transparent depthWrite={false} fog={false} />
    </points>
  )
}

/** Kar yağdıkça dış pervazda biriken, durunca yavaşça eriyen kar. */
let snowAccum = 0
let frost = 0
function LedgeSnow() {
  const m = useRef<THREE.Mesh>(null)
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    snowAccum = THREE.MathUtils.clamp(snowAccum + (env.snow > 0.5 ? dt / 90 : -dt / 240), 0, 1)
    frost = THREE.MathUtils.clamp(frost + (env.snow > 0.5 ? dt / 60 : -dt / 120), 0, 1)
    if (!m.current) return
    m.current.visible = snowAccum > 0.02
    const h = 0.045 * snowAccum
    m.current.scale.set(1, Math.max(h, 0.001), 1)
    m.current.position.y = 1.06 + h / 2
  })
  return (
    <mesh ref={m} position={[0.2, 1.06, -2.34]} visible={false}>
      <boxGeometry args={[1.28, 1, 0.27]} />
      <meshStandardMaterial color="#f4f7fb" roughness={1} />
    </mesh>
  )
}

/** Fırtınada şimşek: gökyüzü iki kez çakar, birkaç saniye sonra gök gürler. */
function EnvDriver() {
  const st = useRef({ next: 0, at: -100 })
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    const { weatherMode, timeMode } = useStore.getState()
    const now = Date.now()
    stepEnv(resolveTime(timeMode, now), resolveWeather(weatherMode, now), dt)
    const s = st.current
    if (env.storm > 0.6) {
      if (s.next === 0) s.next = t + 2 + Math.random() * 4
      if (t >= s.next) {
        s.at = t
        s.next = t + 7 + Math.random() * 14
        const near = Math.random()
        thunder(0.4 + (1 - near) * 2.6, 0.45 + near * 0.55)
      }
    } else s.next = 0
    const u = t - s.at
    env.flash = u < 0 || u > 1.2 ? 0 : Math.min(1, Math.exp(-u * 16) + (u > 0.17 ? 0.85 * Math.exp(-(u - 0.17) * 9) : 0))
  })
  return null
}

/* ------------------------------------------------------------------ */
/* Camdaki damlalar: küçük bir 2D simülasyon, cam düzlemine doku olarak */

const GW = 256
const GH = 296

function dropSprite() {
  const S = 48
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const r = S / 2 - 2
  // gövde
  g.fillStyle = 'rgba(205,220,240,0.28)'
  g.beginPath()
  g.arc(S / 2, S / 2, r, 0, Math.PI * 2)
  g.fill()
  // üstte koyu kenar (damla arkasındaki karanlığı kırar)
  const rim = g.createLinearGradient(0, 0, 0, S)
  rim.addColorStop(0, 'rgba(8,12,20,0.55)')
  rim.addColorStop(0.5, 'rgba(8,12,20,0)')
  g.strokeStyle = rim
  g.lineWidth = 3
  g.beginPath()
  g.arc(S / 2, S / 2, r - 1.5, 0, Math.PI * 2)
  g.stroke()
  // altta kırılan ışık
  const low = g.createRadialGradient(S / 2, S * 0.72, 0, S / 2, S * 0.72, r * 0.8)
  low.addColorStop(0, 'rgba(255,255,255,0.45)')
  low.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = low
  g.beginPath()
  g.arc(S / 2, S / 2, r, 0, Math.PI * 2)
  g.fill()
  // parlama
  g.fillStyle = 'rgba(255,255,255,0.9)'
  g.beginPath()
  g.ellipse(S * 0.38, S * 0.33, r * 0.18, r * 0.12, -0.6, 0, Math.PI * 2)
  g.fill()
  return c
}

function frostCanvas() {
  const c = document.createElement('canvas')
  c.width = GW
  c.height = GH
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(GW / 2, GH / 2, GH * 0.25, GW / 2, GH / 2, GH * 0.75)
  grad.addColorStop(0, 'rgba(235,242,250,0)')
  grad.addColorStop(1, 'rgba(235,242,250,0.75)')
  g.fillStyle = grad
  g.fillRect(0, 0, GW, GH)
  // buz kristali benekleri
  const rnd = mulberry32(23)
  for (let i = 0; i < 900; i++) {
    const x = rnd() * GW
    const y = rnd() * GH
    const d = Math.hypot((x - GW / 2) / GW, (y - GH / 2) / GH)
    if (rnd() > d * 1.6) continue
    g.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.35})`
    g.fillRect(x, y, 1 + rnd() * 1.5, 1 + rnd() * 1.5)
  }
  return c
}

type Drop = { x: number; y: number; r: number; vy: number; slide: boolean; trail: number; wob: number }

export function GlassDrops() {
  const { ctx, tex, sprite, frostImg } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = GW
    canvas.height = GH
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return { canvas, ctx: canvas.getContext('2d')!, tex, sprite: dropSprite(), frostImg: frostCanvas() }
  }, [])
  const drops = useRef<Drop[]>([])
  const acc = useRef({ spawn: 0, draw: 0, empty: true, primed: false })
  const mesh = useRef<THREE.Mesh>(null)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const list = drops.current
    const a = acc.current
    // Yeni damlalar (sahne yağmurla açılırsa cam baştan ıslak olsun)
    if (!a.primed) {
      a.primed = true
      if (env.rain > 0.3) a.spawn = 260
    }
    a.spawn += dt * env.rain * (env.storm > 0.5 ? 70 : 38)
    while (a.spawn >= 1) {
      a.spawn -= 1
      const r = Math.random() < 0.85 ? 0.8 + Math.random() * 1.6 : 2.2 + Math.random() * 2.2
      const x = Math.random() * GW
      const y = Math.random() * GH
      // Var olan bir damlaya düşerse birleşir
      const hit = list.find(d => !d.slide && Math.abs(d.x - x) < d.r + r && Math.abs(d.y - y) < d.r + r)
      if (hit) hit.r = Math.min(5.5, Math.sqrt(hit.r * hit.r + r * r))
      else list.push({ x, y, r, vy: 0, slide: false, trail: 0, wob: Math.random() * 6 })
    }
    // Hareket, birleşme, buharlaşma
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i]
      if (!d.slide && d.r > 3.2 && Math.random() < dt * 0.5) {
        d.slide = true
        d.vy = 25 + Math.random() * 45
      }
      if (d.slide) {
        const step = d.vy * dt * (0.6 + d.r / 6) * (0.7 + 0.3 * Math.sin(d.y * 0.2 + d.wob))
        d.y += step
        d.x += Math.sin(d.y * 0.12 + d.wob) * 0.35
        d.trail += step
        if (d.trail > 6) {
          d.trail = 0
          if (Math.random() < 0.6) list.push({ x: d.x + (Math.random() - 0.5), y: d.y - d.r * 1.2, r: 0.6 + Math.random() * 0.7, vy: 0, slide: false, trail: 0, wob: 0 })
          d.r -= 0.06
        }
        for (let j = list.length - 1; j >= 0; j--) {
          const o = list[j]
          if (o === d || o.slide) continue
          if (Math.abs(o.x - d.x) < d.r + o.r * 0.6 && o.y > d.y - d.r && o.y - d.y < d.r + o.r) {
            d.r = Math.min(6, Math.sqrt(d.r * d.r + o.r * o.r))
            list.splice(j, 1)
            if (j < i) i--
          }
        }
        if (d.y > GH + 10 || d.r < 1) list.splice(i, 1)
      } else if (env.rain < 0.05) {
        d.r -= dt * (0.05 + Math.random() * 0.12)
        if (d.r < 0.4) list.splice(i, 1)
      }
    }
    if (list.length > 520) list.splice(0, list.length - 520)

    // ~30 fps çizim
    a.draw += dt
    if (a.draw < 1 / 30) return
    a.draw = 0
    const visible = list.length > 0 || frost > 0.01
    if (mesh.current) mesh.current.visible = visible
    if (!visible) {
      if (!a.empty) {
        ctx.clearRect(0, 0, GW, GH)
        tex.needsUpdate = true
        a.empty = true
      }
      return
    }
    a.empty = false
    ctx.clearRect(0, 0, GW, GH)
    if (frost > 0.01) {
      ctx.globalAlpha = frost
      ctx.drawImage(frostImg, 0, 0)
      ctx.globalAlpha = 1
    }
    for (const d of list) {
      const w = d.r * 2.2
      const h = d.slide ? d.r * 2.7 : d.r * 2.2
      ctx.drawImage(sprite, d.x - w / 2, d.y - h / 2, w, h)
    }
    tex.needsUpdate = true
  })

  return (
    <mesh ref={mesh} position={[0, 0, 0.012]} visible={false}>
      <planeGeometry args={[1.3, 1.5]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/** Pencerenin dışındaki her şey. */
export default function Outside() {
  return (
    <>
      <EnvDriver />
      <Sky />
      <Skyline />
      <Rain />
      <Snow />
      <LedgeSnow />
    </>
  )
}
