import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'

// Ara sıra pencerenin dış pervazına bir kuş konar: yandan uçarak gelir, bize dönüp
// kafasını kuşlara özgü kesik hareketlerle çevirir, birkaç saniye sonra uçup gider.
// Kuş duvarın arkasında (dışarıda) uçtuğu için açıklığın dışında kalan kısmı duvarla örtülür.

type Species = {
  name: string
  scale: number
  body: string
  belly: string | null
  head: string
  wing: string
  wingPatch: string | null
  wingBars: string | null
  tail: number
  beak: string
  beakLen: number
  beakR: number
  eye: string
  leg: string
  sheen: string | null
  neckRing: string | null
  bib: string | null
}

const SPECIES: Species[] = [
  {
    name: 'karga', scale: 1, body: '#141416', belly: null, head: '#141416', wing: '#18181c', wingPatch: null, wingBars: null,
    tail: 0.12, beak: '#0d0d0f', beakLen: 0.065, beakR: 0.016, eye: '#0a0a0a', leg: '#151515', sheen: '#3b4f8a', neckRing: null, bib: null,
  },
  {
    name: 'saksağan', scale: 0.92, body: '#111114', belly: '#f2f2f0', head: '#111114', wing: '#16223f', wingPatch: '#f2f2f0', wingBars: null,
    tail: 0.2, beak: '#0d0d0f', beakLen: 0.05, beakR: 0.012, eye: '#0a0a0a', leg: '#1a1a1a', sheen: '#2f6a6a', neckRing: null, bib: null,
  },
  {
    name: 'güvercin', scale: 0.85, body: '#8d929c', belly: '#9ea2ab', head: '#7d828d', wing: '#a6aab3', wingPatch: null, wingBars: '#3a3d44',
    tail: 0.1, beak: '#3a3a3a', beakLen: 0.03, beakR: 0.008, eye: '#d86a1c', leg: '#c2565a', sheen: null, neckRing: '#3f8a5a', bib: null,
  },
  {
    name: 'serçe', scale: 0.5, body: '#8a6545', belly: '#c8bba3', head: '#7f7c78', wing: '#7a5232', wingPatch: '#e8dcc0', wingBars: '#3a2516',
    tail: 0.09, beak: '#2b2420', beakLen: 0.028, beakR: 0.013, eye: '#0a0a0a', leg: '#a07a5a', sheen: null, neckRing: null, bib: '#1c1a18',
  },
]

const PERCH = new THREE.Vector3(0.5, 1.06, -2.32)
const IN_DUR = 1.7
const PERCH_DUR = 3.8
const OUT_DUR = 1.5

// Kameraya dönük bakış açısı (gövde +x'e bakar; y ekseninde dönüş)
const LOOK_YAW = -1.256

const debugNow = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kus') === 'hemen'
// Oturum başladıktan 10 dakika sonra ilk kuş, ardından 30 dakikada bir
const FIRST_S = 10 * 60
const EVERY_S = 30 * 60

/** Şu an bir kuş ziyareti zamanı mı? Ziyaretin kimliğini döndürür (aynı ziyaret iki kez başlamasın). */
function dueVisit(): string | null {
  const sess = useStore.getState().session
  if (!sess || sess.status === 'finished') return null
  const el = (Date.now() - sess.createdAt) / 1000 - FIRST_S
  if (el < 0) return null
  const k = Math.floor(el / EVERY_S)
  return el - k * EVERY_S < 20 ? `${sess.id}:${k}` : null
}

function useMats(sp: Species) {
  return useMemo(() => {
    const feather = (color: string, sheen: string | null) =>
      sheen
        ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.35, clearcoat: 0.25, clearcoatRoughness: 0.5 })
        : new THREE.MeshStandardMaterial({ color, roughness: 0.75 })
    return {
      body: feather(sp.body, sp.sheen),
      head: feather(sp.head, sp.sheen),
      wing: feather(sp.wing, sp.sheen),
      belly: sp.belly ? new THREE.MeshStandardMaterial({ color: sp.belly, roughness: 0.8 }) : null,
      patch: sp.wingPatch ? new THREE.MeshStandardMaterial({ color: sp.wingPatch, roughness: 0.8 }) : null,
      bars: sp.wingBars ? new THREE.MeshStandardMaterial({ color: sp.wingBars, roughness: 0.8 }) : null,
      beak: new THREE.MeshStandardMaterial({ color: sp.beak, roughness: 0.35 }),
      eye: new THREE.MeshStandardMaterial({ color: sp.eye, roughness: 0.1 }),
      glint: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      leg: new THREE.MeshStandardMaterial({ color: sp.leg, roughness: 0.6 }),
      ring: sp.neckRing ? new THREE.MeshStandardMaterial({ color: sp.neckRing, roughness: 0.3, metalness: 0.5, emissive: '#2a1a40', emissiveIntensity: 0.3 }) : null,
      bib: sp.bib ? new THREE.MeshStandardMaterial({ color: sp.bib, roughness: 0.8 }) : null,
      cere: new THREE.MeshStandardMaterial({ color: '#e9e4dc', roughness: 0.7 }),
    }
  }, [sp])
}

type Rig = {
  root: THREE.Group | null
  body: THREE.Group | null
  head: THREE.Group | null
  tail: THREE.Group | null
  legs: THREE.Group | null
  flap: (THREE.Group | null)[]
  open: (THREE.Group | null)[]
}

/** Kuyruk: kökte dar, uca doğru yelpaze gibi açılan yassı bir koni. */
function makeTailGeometry(len: number) {
  const g = new THREE.CylinderGeometry(0.034, 0.012, len, 14)
  g.rotateZ(Math.PI / 2) // ekseni x'e yatır: geniş uç −x'te
  g.scale(1, 0.22, 1)
  g.translate(-len / 2, 0, 0)
  return g
}

function BirdModel({ sp, rig }: { sp: Species; rig: React.MutableRefObject<Rig> }) {
  const m = useMats(sp)
  const tailGeo = useMemo(() => makeTailGeometry(sp.tail), [sp])
  return (
    <group ref={el => { rig.current.root = el }} visible={false}>
      <group scale={sp.scale}>
        <group ref={el => { rig.current.body = el }}>
          {/* Gövde ve göğüs */}
          <mesh position={[0, 0.135, 0]} rotation={[0, 0, 0.45]} scale={[0.11, 0.075, 0.072]} material={m.body}>
            <sphereGeometry args={[1, 24, 16]} />
          </mesh>
          {m.belly && (
            <mesh position={[0.025, 0.11, 0]} rotation={[0, 0, 0.45]} scale={[0.088, 0.06, 0.066]} material={m.belly}>
              <sphereGeometry args={[1, 20, 14]} />
            </mesh>
          )}
          {m.ring && (
            <mesh position={[0.062, 0.19, 0]} rotation={[0, 0, -0.6]} scale={[1, 1, 1]} material={m.ring}>
              <torusGeometry args={[0.04, 0.014, 8, 20]} />
            </mesh>
          )}

          {/* Kafa: kesik kuş hareketleri için ayrı eklem */}
          <group ref={el => { rig.current.head = el }} position={[0.085, 0.215, 0]}>
            <mesh scale={[1.05, 0.95, 0.9]} material={m.head}>
              <sphereGeometry args={[0.048, 22, 16]} />
            </mesh>
            {m.bib && (
              <mesh position={[0.03, -0.03, 0]} scale={[0.6, 0.9, 0.75]} material={m.bib}>
                <sphereGeometry args={[0.035, 14, 10]} />
              </mesh>
            )}
            <mesh position={[0.04 + sp.beakLen / 2, -0.006, 0]} rotation={[0, 0, -Math.PI / 2 - 0.1]} material={m.beak}>
              <coneGeometry args={[sp.beakR, sp.beakLen, 12]} />
            </mesh>
            {sp.neckRing && (
              <mesh position={[0.045, 0.006, 0]} scale={[1, 0.6, 1]} material={m.cere}>
                <sphereGeometry args={[0.009, 8, 6]} />
              </mesh>
            )}
            {[-1, 1].map(s => (
              <group key={s} position={[0.026, 0.012, s * 0.034]}>
                <mesh material={m.eye}>
                  <sphereGeometry args={[0.0078, 12, 10]} />
                </mesh>
                <mesh position={[0.004, 0.003, s * 0.006]} material={m.glint}>
                  <sphereGeometry args={[0.0022, 6, 4]} />
                </mesh>
              </group>
            ))}
          </group>

          {/* Kanatlar: katlıyken gövdenin yanında, uçarken yana açılıp çırpar */}
          {[-1, 1].map((s, i) => (
            <group key={s} position={[0.03, 0.165, s * 0.062]} rotation={[0, 0, 0.35]}>
              <group ref={el => { rig.current.flap[i] = el }}>
                <group ref={el => { rig.current.open[i] = el }}>
                  <mesh position={[-0.075, 0, 0]} scale={[0.115, 0.016, 0.048]} material={m.wing}>
                    <sphereGeometry args={[1, 18, 10]} />
                  </mesh>
                  {m.patch && (
                    <mesh position={[-0.035, 0.004, 0]} scale={[0.05, 0.016, 0.032]} material={m.patch}>
                      <sphereGeometry args={[1, 12, 8]} />
                    </mesh>
                  )}
                  {m.bars &&
                    [-0.07, -0.1].map(x => (
                      <mesh key={x} position={[x, 0.006, 0]} scale={[0.008, 0.014, 0.042]} material={m.bars!}>
                        <sphereGeometry args={[1, 8, 6]} />
                      </mesh>
                    ))}
                </group>
              </group>
            </group>
          ))}

          {/* Kuyruk */}
          <group ref={el => { rig.current.tail = el }} position={[-0.085, 0.1, 0]} rotation={[0, 0, 0.35]}>
            <mesh geometry={tailGeo} material={m.wing} />
          </group>

          {/* Bacaklar ve parmaklar */}
          <group ref={el => { rig.current.legs = el }}>
            {[-1, 1].map(s => (
              <group key={s} position={[0.01, 0, s * 0.022]}>
                <mesh position={[0, 0.035, 0]} material={m.leg}>
                  <cylinderGeometry args={[0.0042, 0.0042, 0.07, 6]} />
                </mesh>
                {[-0.5, 0, 0.5].map(a => (
                  <mesh key={a} position={[0.012 * Math.cos(a), 0.003, 0.012 * Math.sin(a)]} rotation={[0, -a, 0]} material={m.leg}>
                    <boxGeometry args={[0.026, 0.004, 0.004]} />
                  </mesh>
                ))}
                <mesh position={[-0.01, 0.003, 0]} material={m.leg}>
                  <boxGeometry args={[0.016, 0.004, 0.004]} />
                </mesh>
              </group>
            ))}
          </group>
        </group>
      </group>
    </group>
  )
}

type Phase = 'away' | 'in' | 'perch' | 'out'

export default function Bird() {
  const [sp, setSp] = useState<Species>(SPECIES[0])
  const rig = useRef<Rig>({ root: null, body: null, head: null, tail: null, legs: null, flap: [], open: [] })
  const st = useRef({
    phase: 'away' as Phase,
    start: 0,
    next: 2, // yalnızca ?kus=hemen modunda kullanılır
    lastVisit: '',
    dir: 1,
    yaw: 0,
    open: 0,
    headYaw: 0,
    headTilt: 0,
    headPitch: 0,
  })
  const v = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), p: new THREE.Vector3() }), [])

  useFrame(({ clock }, rawDt) => {
    const t = clock.elapsedTime
    const dt = Math.min(rawDt, 0.1)
    const s = st.current
    const r = rig.current
    if (!r.root || !r.body || !r.head) return
    const damp = THREE.MathUtils.damp

    if (s.phase === 'away') {
      r.root.visible = false
      let go = false
      if (debugNow) go = t >= s.next
      else {
        const id = dueVisit()
        if (id && id !== s.lastVisit) {
          s.lastVisit = id
          go = true
        }
      }
      if (go) {
        setSp(SPECIES[Math.floor(Math.random() * SPECIES.length)])
        s.dir = Math.random() < 0.5 ? 1 : -1
        s.phase = 'in'
        s.start = t
        s.yaw = s.dir > 0 ? 0 : -Math.PI
        s.open = 1
      }
      return
    }
    r.root.visible = true
    const flightYaw = s.dir > 0 ? 0 : -Math.PI
    const perchYaw = LOOK_YAW + (s.dir > 0 ? 0.5 : -0.5)
    const from = v.a.set(s.dir > 0 ? -0.9 : 1.9, 1.5, -2.36)
    const to = v.b.set(s.dir > 0 ? 1.7 : -1.0, 1.9, -2.42)
    let flapping = false
    let yawTarget = s.yaw
    let bodyPitch = 0
    let legsTuck = 0

    if (s.phase === 'in') {
      const u = Math.min(1, (t - s.start) / IN_DUR)
      const e = 1 - (1 - u) * (1 - u)
      v.p.lerpVectors(from, PERCH, e)
      v.p.y += Math.sin(Math.PI * u) * 0.12
      r.root.position.copy(v.p)
      flapping = u < 0.8
      yawTarget = flightYaw
      bodyPitch = u > 0.75 ? 0.35 : -0.15 // inişte göğsünü kaldırır
      legsTuck = u < 0.7 ? 1 : 0
      if (u >= 1) {
        s.phase = 'perch'
        s.start = t
      }
    } else if (s.phase === 'perch') {
      const p = t - s.start
      r.root.position.copy(PERCH)
      if (p > 1.5 && p < 1.8) r.root.position.y += Math.sin(((p - 1.5) / 0.3) * Math.PI) * 0.025 // küçük sekme
      yawTarget = p < 0.25 ? flightYaw : perchYaw
      // Kafa: ~0,6 sn'de bir yeni yöne kesik dönüş; çoğunlukla bize bakar, arada başını yana eğer
      const k = Math.floor(p / 0.6)
      const looks = [0, 0.35, -0.05, -0.35, 0.05, 0.25, 0]
      const tilts = [0, 0.35, 0, -0.3, 0.15, 0, 0.3]
      const look = LOOK_YAW - perchYaw
      s.headYaw = damp(s.headYaw, p < 0.25 ? 0 : look + looks[k % looks.length], 16, dt)
      s.headTilt = damp(s.headTilt, tilts[k % tilts.length], 16, dt)
      s.headPitch = damp(s.headPitch, k === 4 ? -0.5 : 0, 16, dt) // bir kez pervazı gagalar gibi eğilir
      if (p >= PERCH_DUR) {
        s.phase = 'out'
        s.start = t
      }
    } else if (s.phase === 'out') {
      const u = Math.min(1, (t - s.start) / OUT_DUR)
      const e = u * u
      v.p.lerpVectors(PERCH, to, e)
      v.p.y += Math.sin(Math.PI * u) * 0.05
      if (u < 0.12) v.p.y -= Math.sin((u / 0.12) * Math.PI) * 0.015 // havalanmadan önce çömelir
      r.root.position.copy(v.p)
      flapping = u > 0.08
      yawTarget = flightYaw
      bodyPitch = -0.2
      legsTuck = u > 0.3 ? 1 : 0
      s.headYaw = damp(s.headYaw, 0, 12, dt)
      s.headTilt = damp(s.headTilt, 0, 12, dt)
      s.headPitch = damp(s.headPitch, 0, 12, dt)
      if (u >= 1) {
        s.phase = 'away'
        s.next = t + 6
        r.root.visible = false
        return
      }
    }

    s.yaw = damp(s.yaw, yawTarget, 9, dt)
    s.open = damp(s.open, flapping ? 1 : 0, flapping ? 14 : 7, dt)
    r.root.rotation.set(0, s.yaw, 0)
    r.body.rotation.z = damp(r.body.rotation.z, bodyPitch, 8, dt)
    r.head.rotation.set(s.headTilt, s.headYaw, s.headPitch)
    if (r.tail) r.tail.rotation.z = 0.35 + (s.phase === 'perch' ? Math.max(0, Math.sin(t * 2.3)) ** 12 * 0.35 : 0) // ara sıra kuyruk sallar
    if (r.legs) r.legs.scale.y = damp(r.legs.scale.y, legsTuck ? 0.3 : 1, 10, dt)
    const flap = flapping ? Math.sin(t * 30) * 1.0 : 0
    r.flap.forEach((g, i) => {
      if (!g) return
      const side = i === 0 ? -1 : 1
      g.rotation.x = -side * flap * s.open
    })
    r.open.forEach((g, i) => {
      if (!g) return
      const side = i === 0 ? -1 : 1
      g.rotation.y = side * (Math.PI / 2) * s.open
    })
  })

  return <BirdModel key={sp.name} sp={sp} rig={rig} />
}
