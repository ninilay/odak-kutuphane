import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ThreeElements } from '@react-three/fiber'
import { statusOf, useStore } from '../store'
import { cupState } from './cupState'
import { getBookMaterials, makeLeatherTexture, makePageTexture, makeWoodTexture } from './textures'

// Ahşap damarlı, çekmeceli, torna ayaklı çalışma masası ve üzerindekiler.
// Masa üstü yüzeyi y = 0.79; masanın merkezi (0, -0.15); karakter +z tarafında oturur.

const TOP_Y = 0.79

let woodCache: { top: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial } | null = null
export function deskWood() {
  if (woodCache) return woodCache
  const topTex = makeWoodTexture('#7d5232', 5)
  topTex.wrapS = topTex.wrapT = THREE.RepeatWrapping
  const darkTex = makeWoodTexture('#5a3a22', 9, 256, 256)
  darkTex.wrapS = darkTex.wrapT = THREE.RepeatWrapping
  woodCache = {
    top: new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.45, metalness: 0 }),
    dark: new THREE.MeshStandardMaterial({ map: darkTex, roughness: 0.55 }),
  }
  return woodCache
}

const BRASS = new THREE.MeshStandardMaterial({ color: '#c9a04a', metalness: 0.85, roughness: 0.3 })

/** Torna ayak profili (yarıçap, yükseklik). */
function useLegGeometry() {
  return useMemo(() => {
    const pts = [
      [0.0, 0], [0.026, 0], [0.03, 0.02], [0.022, 0.05], [0.02, 0.2], [0.026, 0.3], [0.03, 0.34],
      [0.022, 0.38], [0.019, 0.5], [0.024, 0.56], [0.03, 0.6], [0.034, 0.62], [0.034, 0.72], [0, 0.72],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    return new THREE.LatheGeometry(pts, 14)
  }, [])
}

/** Açık kitap sayfası: cilde doğru yükselip dışa doğru düzleşen kavisli yüzey. */
function usePageGeometry(side: 1 | -1) {
  return useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.23, 0.32, 16, 1)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 0.115 // 0 = cilt, 0.23 = dış kenar
      const u = x / 0.23
      pos.setY(i, 0.028 * Math.sin(Math.min(1, u * 2.2) * Math.PI * 0.5) * (1 - u * 0.35))
      pos.setX(i, side * x)
    }
    if (side === -1) {
      // Ayna yansıması yüz yönünü çevirir: UV ve üçgen sırasını düzelt
      const idx = geo.index!
      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i + 1)
        idx.setX(i + 1, idx.getX(i + 2))
        idx.setX(i + 2, a)
      }
    }
    geo.computeVertexNormals()
    return geo
  }, [side])
}

function OpenBook() {
  const left = usePageGeometry(-1)
  const right = usePageGeometry(1)
  const pageMats = useMemo(
    () => [1, 2].map(s => new THREE.MeshStandardMaterial({ map: makePageTexture(s), roughness: 0.9, side: THREE.DoubleSide })),
    [],
  )
  return (
    <group position={[0.02, TOP_Y + 0.012, -0.1]}>
      {/* Kapak */}
      <mesh position={[0, -0.004, 0]}>
        <boxGeometry args={[0.5, 0.008, 0.335]} />
        <meshStandardMaterial color="#7a2626" roughness={0.6} />
      </mesh>
      {/* Sayfa blokları (kalınlık) */}
      {[-1, 1].map(s => (
        <mesh key={s} position={[s * 0.115, 0.004, 0]}>
          <boxGeometry args={[0.22, 0.01, 0.315]} />
          <meshStandardMaterial color="#e6dcc3" roughness={0.95} />
        </mesh>
      ))}
      <mesh geometry={left} material={pageMats[0]} position={[0, 0.01, 0]} />
      <mesh geometry={right} material={pageMats[1]} position={[0, 0.01, 0]} />
    </group>
  )
}

function ClosedBook() {
  const mats = useMemo(getBookMaterials, [])
  return (
    <mesh position={[0.05, TOP_Y + 0.025, -0.12]} rotation={[0, 0.2, Math.PI / 2]} material={mats[1]}>
      <boxGeometry args={[0.05, 0.32, 0.24]} />
    </mesh>
  )
}

// ───────── Kahve dumanı ─────────

let steamTex: THREE.Texture | null = null
function steamTexture() {
  if (steamTex) return steamTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)')
  grad.addColorStop(0.4, 'rgba(255,255,255,0.35)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  steamTex = new THREE.CanvasTexture(c)
  return steamTex
}

const PUFFS = 7
const STEAM_LIFE = 2.6

/** Fincandan yükselen, kıvrılarak genişleyip kaybolan ince duman. */
function Steam() {
  const sprites = useRef<(THREE.Sprite | null)[]>([])
  const seeds = useMemo(() => Array.from({ length: PUFFS }, (_, i) => ({ off: (i / PUFFS) * STEAM_LIFE, ph: i * 1.7 })), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    seeds.forEach((sd, i) => {
      const sp = sprites.current[i]
      if (!sp) return
      const u = ((t + sd.off) % STEAM_LIFE) / STEAM_LIFE // 0 → 1 yaşam
      const rise = u * 0.16
      sp.position.set(Math.sin(t * 1.3 + sd.ph) * 0.012 * (0.4 + u * 1.6), 0.095 + rise, Math.cos(t * 1.1 + sd.ph) * 0.008 * u)
      const sc = 0.025 + u * 0.06
      sp.scale.set(sc, sc * 1.4, 1)
      const m = sp.material as THREE.SpriteMaterial
      m.opacity = Math.sin(Math.PI * u) ** 1.5 * 0.22
      m.rotation = sd.ph + u * 1.5
    })
  })
  return (
    <group>
      {seeds.map((_, i) => (
        <sprite key={i} ref={el => { sprites.current[i] = el }}>
          <spriteMaterial map={steamTexture()} color="#f3ece2" transparent depthWrite={false} opacity={0} />
        </sprite>
      ))}
    </group>
  )
}

/** Masadaki kupa: karakter eline aldığında gizlenir. */
function TableCup(props: ThreeElements['group']) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    if (ref.current) ref.current.visible = !cupState.inHand
  })
  return (
    <group ref={ref}>
      <Cup {...props} />
    </group>
  )
}

/** Kulplu porselen kupa (Lathe profili). */
export function Cup(props: ThreeElements['group']) {
  const geo = useMemo(() => {
    const pts = [
      [0, 0], [0.032, 0], [0.036, 0.004], [0.038, 0.02], [0.04, 0.09], [0.041, 0.1],
      [0.036, 0.1], [0.035, 0.09], [0.033, 0.012], [0, 0.012],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    return new THREE.LatheGeometry(pts, 20)
  }, [])
  return (
    <group {...props}>
      <mesh geometry={geo}>
        <meshStandardMaterial color="#ece6da" roughness={0.25} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.082, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.035, 20]} />
        <meshStandardMaterial color="#2a160b" roughness={0.15} />
      </mesh>
      <mesh position={[0.04, 0.052, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <torusGeometry args={[0.022, 0.006, 8, 16, Math.PI]} />
        <meshStandardMaterial color="#ece6da" roughness={0.25} />
      </mesh>
      <Steam />
    </group>
  )
}

function PencilCup() {
  const pencils = [
    { c: '#e8b25c', tilt: [0.12, 0, 0.1] },
    { c: '#3a5a8b', tilt: [-0.1, 0, 0.15] },
    { c: '#8b3a3a', tilt: [0.05, 0, -0.14] },
    { c: '#222', tilt: [-0.15, 0, -0.05] },
  ] as const
  return (
    <group position={[-0.68, TOP_Y, -0.05]}>
      <mesh position={[0, 0.055, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.11, 18, 1, true]} />
        <meshStandardMaterial color="#3b3b3b" metalness={0.6} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      {pencils.map((p, i) => (
        <group key={i} rotation={p.tilt as unknown as [number, number, number]}>
          <mesh position={[(i % 2 ? 1 : -1) * 0.012, 0.11, (i < 2 ? 1 : -1) * 0.01]}>
            <cylinderGeometry args={[0.004, 0.004, 0.17, 6]} />
            <meshStandardMaterial color={p.c} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export default function Desk() {
  const status = useStore(s => statusOf(s.session))
  const closed = status === 'finished' || status === 'ready'
  const wood = deskWood()
  const leg = useLegGeometry()
  const pad = useMemo(() => makeLeatherTexture(), [])
  const books = useMemo(getBookMaterials, [])

  return (
    <group>
      {/* Üst tabla ve altındaki pervaz */}
      <mesh position={[0, TOP_Y - 0.02, -0.15]} material={wood.top}>
        <boxGeometry args={[1.7, 0.04, 0.85]} />
      </mesh>
      <mesh position={[0, TOP_Y - 0.05, -0.15]} material={wood.dark}>
        <boxGeometry args={[1.66, 0.02, 0.81]} />
      </mesh>

      {/* Etek (apron): arka ve yanlar */}
      <mesh position={[0, 0.68, -0.52]} material={wood.dark}>
        <boxGeometry args={[1.52, 0.12, 0.025]} />
      </mesh>
      {[-0.76, 0.76].map(x => (
        <mesh key={x} position={[x, 0.68, -0.15]} material={wood.dark}>
          <boxGeometry args={[0.025, 0.12, 0.7]} />
        </mesh>
      ))}

      {/* Ön: iki yanda çekmece, ortası bacak boşluğu */}
      {[-1, 1].map(s => (
        <group key={s} position={[s * 0.5, 0.68, 0.2]}>
          <mesh material={wood.dark}>
            <boxGeometry args={[0.5, 0.12, 0.025]} />
          </mesh>
          <mesh position={[0, 0, 0.014]} material={wood.top}>
            <boxGeometry args={[0.44, 0.09, 0.006]} />
          </mesh>
          <mesh position={[0, 0, 0.026]} material={BRASS}>
            <sphereGeometry args={[0.012, 12, 8]} />
          </mesh>
          <mesh position={[0, 0, 0.019]} rotation={[Math.PI / 2, 0, 0]} material={BRASS}>
            <cylinderGeometry args={[0.018, 0.018, 0.004, 16]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.735, 0.2]} material={wood.dark}>
        <boxGeometry args={[0.5, 0.03, 0.025]} />
      </mesh>

      {/* Torna ayaklar */}
      {[[-0.76, -0.52], [0.76, -0.52], [-0.76, 0.2], [0.76, 0.2]].map(([x, z]) => (
        <mesh key={`${x}${z}`} geometry={leg} position={[x, 0, z]} material={wood.dark} />
      ))}

      {/* Deri sümen */}
      <mesh position={[0.02, TOP_Y + 0.002, -0.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.72, 0.45]} />
        <meshStandardMaterial map={pad} roughness={0.7} />
      </mesh>

      {closed ? <ClosedBook /> : <OpenBook />}

      {/* Defter ve kurşun kalem */}
      <group position={[0.56, TOP_Y + 0.006, -0.12]} rotation={[0, -0.45, 0]}>
        <mesh>
          <boxGeometry args={[0.19, 0.012, 0.26]} />
          <meshStandardMaterial color="#2f4a6e" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.0065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.17, 0.24]} />
          <meshStandardMaterial color="#f2ead8" roughness={0.9} />
        </mesh>
      </group>

      {/* Kitap yığını */}
      {[0, 1, 2].map(i => (
        <mesh key={i} position={[0.6, TOP_Y + 0.025 + i * 0.05, -0.42]} rotation={[0, i * 0.25 - 0.2, Math.PI / 2]} material={books[(i * 9 + 2) % books.length]}>
          <boxGeometry args={[0.05, 0.27, 0.2]} />
        </mesh>
      ))}

      <PencilCup />

      {/* Kahve: sağ elin uzanabileceği yerde; içerken karakterin eline geçer */}
      <TableCup position={[0.4, TOP_Y, 0.03]} rotation={[0, 2.4, 0]} />
    </group>
  )
}
