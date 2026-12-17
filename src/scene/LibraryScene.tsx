import { Canvas, useFrame, useThree, type ThreeElements } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { statusOf, useStore, type AppStatus } from '../store'
import Character from './Character'
import Desk, { deskWood } from './Desk'
import FlowerPot from './FlowerPot'
import Bird from './Bird'
import Outside, { GlassDrops } from './Weather'
import { env } from './env'
import { getBookMaterials, makeKilimTexture } from './textures'

// Tüm sahne, dosya indirmeden low-poly primitiflerle kurulur (toplam asset: 0 MB).

const damp = THREE.MathUtils.damp

const LIGHT: Record<AppStatus, { lamp: number; ambient: number }> = {
  ready: { lamp: 0, ambient: 0.9 },
  running: { lamp: 5, ambient: 0.55 },
  paused: { lamp: 1.4, ambient: 0.4 },
  break: { lamp: 2.2, ambient: 0.85 },
  finished: { lamp: 1.2, ambient: 0.9 },
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}


const WOOD = {
  frame: new THREE.MeshStandardMaterial({ color: '#4e3422', roughness: 0.6 }),
  trim: new THREE.MeshStandardMaterial({ color: '#5e402a', roughness: 0.55 }),
  back: new THREE.MeshStandardMaterial({ color: '#24180f', roughness: 0.9 }),
}

type Item =
  | { kind: 'book'; x: number; y: number; z: number; w: number; h: number; d: number; mat: number; tilt: number }
  | { kind: 'vase'; x: number; y: number; z: number; color: string }

const SHELF_Y0 = 0.12 // ilk rafın üst yüzü
const SHELF_STEP = 0.46
const CLEAR = 0.42 // raf arası boşluk
const FRONT = 0.165 // rafın ön kenarı (z)

function buildShelf(seed: number, matCount: number): Item[] {
  const rnd = mulberry32(seed)
  const items: Item[] = []
  for (let row = 0; row < 5; row++) {
    const base = SHELF_Y0 + row * SHELF_STEP
    let x = -0.74
    while (x < 0.7) {
      const room = 0.74 - x
      const r = rnd()

      if (r < 0.08 && room > 0.32) {
        // Yatay kitap yığını
        const n = 3 + Math.floor(rnd() * 3)
        const len = 0.22 + rnd() * 0.06
        let y = base
        for (let i = 0; i < n; i++) {
          const t = 0.03 + rnd() * 0.025
          items.push({ kind: 'book', x: x + len / 2 + (rnd() - 0.5) * 0.015, y: y + t / 2, z: FRONT - 0.13, w: t, h: len, d: 0.2 + rnd() * 0.04, mat: Math.floor(rnd() * matCount), tilt: Math.PI / 2 })
          y += t
        }
        x += len + 0.02
        continue
      }

      if (r < 0.11 && row > 0 && room > 0.15) {
        // Küçük süs eşyası
        items.push({ kind: 'vase', x: x + 0.06, y: base, z: FRONT - 0.12, color: rnd() < 0.5 ? '#2f6f6a' : '#b5653a' })
        x += 0.13
        continue
      }

      if (r < 0.2 && room > 0.2 && x > -0.6) {
        // Boşluk + bir önceki sıraya yaslanmış yatık kitap
        const w = 0.035 + rnd() * 0.03
        const h = 0.28 + rnd() * 0.1
        const tilt = 0.2 + rnd() * 0.15
        const px = x + h * Math.sin(tilt) + 0.004
        items.push({ kind: 'book', x: px, y: base, z: FRONT - 0.015 - 0.11, w, h, d: 0.22, mat: Math.floor(rnd() * matCount), tilt })
        x = px + w * Math.cos(tilt) + 0.006
        continue
      }

      // Seri: aynı cilt ve boyda yan yana birkaç kitap
      const runLen = 1 + Math.floor(rnd() * (rnd() < 0.3 ? 7 : 3))
      const mat = Math.floor(rnd() * matCount)
      const h = Math.min(CLEAR - 0.02, 0.24 + rnd() * 0.16)
      const w = 0.03 + rnd() * 0.04
      const d = 0.18 + rnd() * 0.08
      for (let i = 0; i < runLen && x + w < 0.74; i++) {
        const hh = runLen > 1 ? h : h - rnd() * 0.03
        items.push({ kind: 'book', x: x + w / 2, y: base + hh / 2, z: FRONT - 0.012 - d / 2 + (rnd() - 0.5) * 0.008, w, h: hh, d, mat, tilt: 0 })
        x += w + 0.002
      }
      x += 0.002
    }
  }
  return items
}

function Bookshelf({ seed, ...props }: { seed: number } & ThreeElements['group']) {
  const mats = useMemo(getBookMaterials, [])
  const items = useMemo(() => buildShelf(seed, mats.length), [seed, mats.length])

  return (
    <group {...props}>
      {/* Gövde: arka panel, yanlar, taç ve süpürgelik */}
      <mesh position={[0, 1.24, -0.17]} material={WOOD.back}>
        <boxGeometry args={[1.56, 2.4, 0.02]} />
      </mesh>
      {[-0.8, 0.8].map(x => (
        <mesh key={x} position={[x, 1.24, 0]} material={WOOD.frame}>
          <boxGeometry args={[0.06, 2.48, 0.36]} />
        </mesh>
      ))}
      <mesh position={[0, 2.5, 0.01]} material={WOOD.trim}>
        <boxGeometry args={[1.76, 0.06, 0.42]} />
      </mesh>
      <mesh position={[0, 2.55, 0.02]} material={WOOD.frame}>
        <boxGeometry args={[1.84, 0.04, 0.46]} />
      </mesh>
      <mesh position={[0, 0.05, 0.01]} material={WOOD.trim}>
        <boxGeometry args={[1.7, 0.1, 0.38]} />
      </mesh>
      {/* Raflar ve ön pervazları */}
      {[0, 1, 2, 3, 4, 5].map(i => (
        <group key={i} position={[0, SHELF_Y0 - 0.015 + i * SHELF_STEP, 0]}>
          <mesh material={WOOD.frame}>
            <boxGeometry args={[1.56, 0.03, 0.34]} />
          </mesh>
          <mesh position={[0, -0.005, 0.172]} material={WOOD.trim}>
            <boxGeometry args={[1.56, 0.045, 0.012]} />
          </mesh>
        </group>
      ))}
      {items.map((it, i) =>
        it.kind === 'vase' ? (
          <group key={i} position={[it.x, it.y, it.z]}>
            <mesh position={[0, 0.07, 0]}>
              <cylinderGeometry args={[0.03, 0.045, 0.14, 10]} />
              <meshStandardMaterial color={it.color} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.155, 0]}>
              <cylinderGeometry args={[0.022, 0.02, 0.03, 10]} />
              <meshStandardMaterial color={it.color} roughness={0.35} />
            </mesh>
          </group>
        ) : it.tilt === 0 || it.tilt === Math.PI / 2 ? (
          <mesh key={i} position={[it.x, it.y, it.z]} rotation={[0, 0, it.tilt]} material={mats[it.mat]}>
            <boxGeometry args={[it.w, it.h, it.d]} />
          </mesh>
        ) : (
          // Yatık kitap: sol alt köşesi üzerinde döner
          <group key={i} position={[it.x, it.y, it.z]} rotation={[0, 0, it.tilt]}>
            <mesh position={[it.w / 2, it.h / 2, 0]} material={mats[it.mat]}>
              <boxGeometry args={[it.w, it.h, it.d]} />
            </mesh>
          </group>
        ),
      )}
    </group>
  )
}

function Lamp() {
  const status = useStore(s => statusOf(s.session))
  const light = useRef<THREE.PointLight>(null)
  const bulb = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((_, dt) => {
    const target = LIGHT[status].lamp
    if (light.current) light.current.intensity = damp(light.current.intensity, target, 3, dt)
    if (bulb.current) bulb.current.emissiveIntensity = damp(bulb.current.emissiveIntensity, target > 0 ? 2 : 0, 3, dt)
  })
  return (
    <group position={[-0.58, 0.79, -0.4]}>
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.09, 0.11, 0.03, 8]} />
        <meshStandardMaterial color="#2b2b2b" flatShading />
      </mesh>
      <mesh position={[0, 0.2, 0]} rotation={[0, 0, -0.25]}>
        <cylinderGeometry args={[0.012, 0.012, 0.4, 5]} />
        <meshStandardMaterial color="#2b2b2b" />
      </mesh>
      <group position={[0.12, 0.42, 0.02]} rotation={[0, 0, 0.9]}>
        <mesh>
          <coneGeometry args={[0.1, 0.14, 8, 1, true]} />
          <meshStandardMaterial color="#c9862e" flatShading side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, -0.04, 0]}>
          <sphereGeometry args={[0.035, 6, 4]} />
          <meshStandardMaterial ref={bulb} color="#fff3d6" emissive="#ffcf7a" emissiveIntensity={0} />
        </mesh>
      </group>
      <pointLight ref={light} position={[0.2, 0.36, 0.1]} color="#ffbe6b" intensity={0} distance={4} decay={1.6} />
    </group>
  )
}

function Chair() {
  const wood = deskWood()
  return (
    <group position={[0, 0, 0.58]}>
      <mesh position={[0, 0.44, 0]} material={wood.top}>
        <boxGeometry args={[0.46, 0.04, 0.44]} />
      </mesh>
      {/* Sırtlık: iki dikme, üst kayıt ve üç çubuk */}
      {[-0.2, 0.2].map(x => (
        <mesh key={x} position={[x, 0.7, 0.2]} material={wood.dark}>
          <boxGeometry args={[0.04, 0.52, 0.035]} />
        </mesh>
      ))}
      <mesh position={[0, 0.93, 0.2]} material={wood.top}>
        <boxGeometry args={[0.46, 0.07, 0.035]} />
      </mesh>
      {[-0.09, 0, 0.09].map(x => (
        <mesh key={x} position={[x, 0.68, 0.2]} material={wood.dark}>
          <boxGeometry args={[0.025, 0.42, 0.02]} />
        </mesh>
      ))}
      {[[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.21, z]} material={wood.dark}>
          <boxGeometry args={[0.035, 0.42, 0.035]} />
        </mesh>
      ))}
    </group>
  )
}

/** Kilim desenli, püsküllü halı (uzun kenarı masa-sandalye doğrultusunda). */
function Kilim() {
  const tex = useMemo(makeKilimTexture, [])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.05, 0.006, 0.1]}>
      <planeGeometry args={[1.9, 1.9 * (800 / 512)]} />
      <meshStandardMaterial map={tex} roughness={1} alphaTest={0.5} />
    </mesh>
  )
}

/** Camın hafif, çapraz yansıması: dışarısı camın ardında hissedilsin. */
function GlassSheen() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 128
    const g = c.getContext('2d')!
    g.fillStyle = 'rgba(160,185,230,0.35)'
    g.fillRect(0, 0, 128, 128)
    for (const [x, w] of [[30, 18], [62, 6], [90, 10]]) {
      const grad = g.createLinearGradient(x, 0, x + w, 0)
      grad.addColorStop(0, 'rgba(255,255,255,0)')
      grad.addColorStop(0.5, 'rgba(255,255,255,0.9)')
      grad.addColorStop(1, 'rgba(255,255,255,0)')
      g.save()
      g.translate(64, 64)
      g.rotate(-0.6)
      g.translate(-64, -64)
      g.fillStyle = grad
      g.fillRect(x - 40, -40, w, 220)
      g.restore()
    }
    return new THREE.CanvasTexture(c)
  }, [])
  return (
    <mesh position={[0, 0, 0.01]}>
      <planeGeometry args={[1.3, 1.5]} />
      <meshBasicMaterial map={tex} transparent opacity={0.12} depthWrite={false} />
    </mesh>
  )
}

function Room() {
  return (
    <group>
      {/* Zemin ve halı */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[9, 9]} />
        <meshStandardMaterial color="#4a3222" roughness={0.9} />
      </mesh>
      <Kilim />
      {/* Arka duvar: ortasında pencere açıklığı (x -0.45..0.85, y 1.0..2.5) bırakan dört parça */}
      {[
        [-2.475, 2, 4.05, 4],
        [2.675, 2, 3.65, 4],
        [0.2, 0.5, 1.3, 1],
        [0.2, 3.25, 1.3, 1.5],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, -2.2]}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial color="#5e4a3a" />
        </mesh>
      ))}
      <mesh position={[-2.6, 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[9, 4]} />
        <meshStandardMaterial color="#544233" />
      </mesh>

      {/* Duvar kalınlığı (dış söve) ve dışarıdaki taş pervaz: kuşlar buraya konar */}
      {[-0.46, 0.86].map(x => (
        <mesh key={x} position={[x, 1.75, -2.33]}>
          <boxGeometry args={[0.02, 1.5, 0.26]} />
          <meshStandardMaterial color="#4a3a2e" />
        </mesh>
      ))}
      <mesh position={[0.2, 2.51, -2.33]}>
        <boxGeometry args={[1.34, 0.02, 0.26]} />
        <meshStandardMaterial color="#4a3a2e" />
      </mesh>
      <mesh position={[0.2, 1.03, -2.34]}>
        <boxGeometry args={[1.3, 0.06, 0.28]} />
        <meshStandardMaterial color="#77716a" roughness={0.95} />
      </mesh>

      {/* Pencerenin dışı: gökyüzü, şehir, yağış (hava ve saate göre) */}
      <Outside />
      <Bird />

      {/* Pencere: cam yansıması, çerçeve, iç pervaz ve çiçek */}
      <group position={[0.2, 1.75, -2.18]}>
        <GlassSheen />
        <GlassDrops />
        {/* Çerçeve */}
        {[[0, 0.77, 1.42, 0.06], [0, -0.77, 1.42, 0.06], [-0.68, 0, 0.06, 1.6], [0.68, 0, 0.06, 1.6], [0, 0, 0.04, 1.5], [0, 0, 1.3, 0.04]].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x, y, 0.02]}>
            <boxGeometry args={[w, h, 0.06]} />
            <meshStandardMaterial color="#3b2a1d" flatShading />
          </mesh>
        ))}
        <mesh position={[0, -0.82, 0.08]}>
          <boxGeometry args={[1.5, 0.05, 0.2]} />
          <meshStandardMaterial color="#5a3e2a" flatShading />
        </mesh>
        {/* Saksıda sardunya */}
        <FlowerPot position={[-0.42, -0.795, 0.1]} scale={1.5} />
      </group>
      {/* Raflar */}
      <Bookshelf seed={7} position={[-1.6, 0, -2.0]} />
      <Bookshelf seed={21} position={[2.0, 0, -2.0]} />
      <Bookshelf seed={42} position={[-2.4, 0, -0.6]} rotation={[0, Math.PI / 2, 0]} />
      <Bookshelf seed={99} position={[-2.4, 0, 1.1]} rotation={[0, Math.PI / 2, 0]} />
    </group>
  )
}

function Lights() {
  const status = useStore(s => statusOf(s.session))
  const amb = useRef<THREE.HemisphereLight>(null)
  const win = useRef<THREE.DirectionalLight>(null)
  const base = useRef(LIGHT[status].ambient)
  useFrame((_, dt) => {
    base.current = damp(base.current, LIGHT[status].ambient, 2, dt)
    if (amb.current) amb.current.intensity = base.current + env.ambient + env.flash * 0.7
    if (win.current) {
      win.current.intensity = env.lightInt + env.flash * 4
      win.current.color.copy(env.light).lerp(new THREE.Color('#dfe6ff'), env.flash)
    }
  })
  return (
    <>
      <hemisphereLight ref={amb} args={['#ffe2c0', '#3a2a1e', 0.9]} />
      {/* Pencereden gelen ışık: gündüz güneş, akşam turuncu, gece soğuk ay ışığı; şimşekte çakar */}
      <directionalLight ref={win} position={[0.5, 3, -3]} intensity={0.35} color="#9fb4e8" />
      {/* Kamera tarafından yumuşak dolgu: karakter lambaya karşı siluet kalmasın */}
      <directionalLight position={[2.5, 2.2, 3]} intensity={0.55} color="#ffd9b0" />
    </>
  )
}

/** Kamera karakterin çapraz arkasından bakar ve hafifçe süzülür. */
function CameraRig() {
  const { camera, size } = useThree()
  const narrow = size.width < size.height
  const mode = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('kamera') : null
  const front = mode === 'on'
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (mode === 'kus') {
      // Önizleme: pencere pervazına yakından bak
      camera.position.set(0.85, 1.32, -1.55)
      camera.lookAt(0.45, 1.18, -2.32)
      return
    }
    if (mode === 'pencere') {
      // Önizleme: pencerenin tamamı
      camera.position.set(0.35, 1.6, -0.55)
      camera.lookAt(0.2, 1.72, -2.3)
      return
    }
    if (front) {
      // Önizleme: karakteri karşıdan, yakından göster
      camera.position.set(0.25, 1.25, -0.75)
      camera.lookAt(0, 1.05, 0.45)
      return
    }
    const base = narrow ? new THREE.Vector3(1.9, 1.9, 3.3) : new THREE.Vector3(2.1, 1.85, 2.6)
    camera.position.set(base.x + Math.sin(t * 0.13) * 0.08, base.y + Math.sin(t * 0.21) * 0.04, base.z + Math.cos(t * 0.11) * 0.06)
    camera.lookAt(-0.2, 0.9, -0.3)
  })
  return null
}

export default function LibraryScene() {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ fov: 45, near: 0.05, far: 30 }} gl={{ antialias: true }}>
      <color attach="background" args={['#1a1410']} />
      <fog attach="fog" args={['#1a1410', 4.5, 9]} />
      <CameraRig />
      <Lights />
      <Room />
      <Desk />
      <Lamp />
      <Chair />
      <Character />
    </Canvas>
  )
}
