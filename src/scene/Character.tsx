import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { statusOf, useStore, type AppStatus } from '../store'
import { Cup } from './Desk'
import { cupState } from './cupState'
import { makeKnitTexture, makeTwillTexture } from './textures'

// Yuvarlak hatlı (kapsül, torna gövde) bir çalışma arkadaşı: yüz, gözlük, topuzlu saç, örgü kazak. Animasyonlar iskelet
// yerine eklem gruplarının açılarıyla, session durumuna göre koddan üretilir.
// Açılar: pozitif x = kol öne kalkar; negatif lean = gövde öne eğilir; negatif pitch = baş öne eğilir.

type Pose = {
  lean: number
  pitch: number
  yaw: number
  lsx: number; lsz: number; le: number
  rsx: number; rsz: number; re: number
  /** Sağ omzun kendi ekseni etrafında dönüşü (kupayı ağza getirmek için); verilmezse 0 */
  rsy?: number
  /** Sol omzun kendi ekseni etrafında dönüşü; verilmezse 0 */
  lsy?: number
  sip: number // fincanın eğimi
}

const KEYS = ['lean', 'pitch', 'yaw', 'lsx', 'lsy', 'lsz', 'le', 'rsx', 'rsy', 'rsz', 're', 'sip'] as const

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
/** [a, b] aralığında 0→1→0 yumuşak darbe */
const bump = (t: number, a: number, b: number) => {
  if (t < a || t > b) return 0
  const u = (t - a) / (b - a)
  return ease(Math.min(1, u * 3)) * ease(Math.min(1, (1 - u) * 3))
}

// ───────── Kahve yudumu ─────────
// Oturum başlar başlamaz bir yudum, sonra her 30 dakikada bir (oturumun başlangıç saatine göre).
export const SIP_EVERY_S = 30 * 60
const SIP_LEN = 4.7
// Önizleme: ?poz=mola | duraklat | bitti ile duruşu doğrudan göster
const debugPose = ({ mola: 'break', duraklat: 'paused', bitti: 'finished', calis: 'running' } as Record<string, AppStatus>)[
  (typeof location !== 'undefined' && new URLSearchParams(location.search).get('poz')) || ''
]
const debugSip = typeof location !== 'undefined' && new URLSearchParams(location.search).get('yudum') === 'hemen'

/** Yudum penceresinin kaçıncı saniyesindeyiz; pencere dışındaysa null. */
export function sipPhase(sessionStart: number | undefined, clockT: number, now = Date.now()): number | null {
  if (debugSip) return clockT % 20 < SIP_LEN ? clockT % 20 : null
  if (!sessionStart) return null
  const p = ((now - sessionStart) / 1000) % SIP_EVERY_S
  return p >= 0 && p < SIP_LEN ? p : null
}

/** Kupa elde mi (uzanınca alır, yerine koyunca bırakır) */
const holding = (p: number | null) => p !== null && p >= 0.8 && p < 4.1

/** Masadaki kupaya uzanma / geri koyma: el kupanın kulpuna denk gelir. */
const REACH: Pose = {
  lean: -0.12, pitch: -0.28, yaw: -0.3,
  lsx: 1.34, lsz: 0.2, le: 0.43,
  rsx: 1.28, rsy: 0, rsz: 0.38, re: 0.44,
  sip: 0,
}

/**
 * Kupa dudakta: açılar, kupanın ağzın hemen önüne geleceği ve dirseğin göğsün önünde,
 * omuz hizasının altında kalacağı şekilde hesaplandı.
 */
const DRINK: Pose = {
  lean: 0.02, pitch: 0.12, yaw: 0,
  lsx: 1.3, lsz: 0.2, le: 0.47,
  rsx: 1.624, rsy: 0.38, rsz: -0.615, re: 1.723,
  sip: 0.5,
}

function sipPose(p: number): Pose {
  if (p < 0.9 || p >= 3.3) return REACH
  if (p < 1.7) return { ...DRINK, pitch: 0, sip: 0.05 } // ağza kaldırıyor
  return DRINK
}

function targetPose(status: AppStatus, t: number, sip: number | null): Pose {
  if (sip !== null && (status === 'running' || status === 'break')) return sipPose(sip)
  switch (status) {
    case 'running': {
      // Yazıyor; her ~9 saniyede bir sol elle sayfa çeviriyor
      const turn = bump(t % 9, 6.8, 8.2)
      return {
        lean: -0.15,
        pitch: -0.45 + Math.sin(t * 0.7) * 0.03 + turn * 0.1,
        yaw: 0.08 - turn * 0.25,
        // Dirsek masanın ön kenarına dayanır (y≈0.835), ön kol yüzeyin üstünde yataya yakın durur
        lsx: 1.34 + turn * 0.1, lsz: 0.2 + turn * 0.5, le: 0.43 - turn * 0.25,
        rsx: 1.34 + Math.sin(t * 2.3) * 0.02, rsz: -0.12 + Math.sin(t * 3.1) * 0.05, re: 0.45 + Math.sin(t * 11) * 0.04,
        sip: 0,
      }
    }
    case 'paused':
      // Arkasına yaslanmış, eller başının arkasında
      return {
        // Açılar, ellerin başın arkasında (topuz hizasında) buluşacağı, dirseklerin yana açılacağı
        // ve kolların kafanın içinden geçmeyeceği şekilde hesaplandı; sol kol sağın aynası.
        lean: 0.18, pitch: 0.2 + Math.sin(t * 0.5) * 0.03, yaw: Math.sin(t * 0.3) * 0.06,
        lsx: 2.292, lsy: -1.231, lsz: -1.333, le: 1.797,
        rsx: 2.292, rsy: 1.231, rsz: 1.333, re: 1.797,
        sip: 0,
      }
    case 'break': {
      // Mola: dik oturur, ön kolları masada, elleri önde birleşik; etrafa ve pencereye bakar,
      // arada bir başını geriye atıp esner. Kol açıları ön kollar masa yüzeyinin hemen üstünde
      // (y≈0.84) yatay duracak şekilde hesaplandı.
      const yawn = bump(t % 16, 9, 11.5)
      return {
        lean: -0.12 + yawn * 0.05,
        pitch: 0.04 + Math.sin(t * 0.3) * 0.05 + yawn * 0.4,
        yaw: Math.sin(t * 0.17) * 0.35 * (1 - yawn),
        lsx: 1.37, lsy: -0.107, lsz: 0.375, le: 0.318,
        rsx: 1.311, rsy: 0.146, rsz: -0.341, re: 0.456,
        sip: 0,
      }
    }
    case 'finished':
      // Kitabı kapatmış, geriniyor
      return {
        lean: 0.15, pitch: 0.25, yaw: 0,
        lsx: 2.95, lsz: -0.25, le: 0.15,
        rsx: 2.95, rsz: 0.25, re: 0.15,
        sip: 0,
      }
    case 'ready':
    default:
      // Masaya oturmuş, etrafa bakıyor
      return {
        lean: -0.05, pitch: -0.05 + Math.sin(t * 0.23) * 0.08, yaw: Math.sin(t * 0.37) * 0.6,
        lsx: 1.22, lsz: 0.18, le: 0.45,
        rsx: 1.22, rsz: -0.18, re: 0.45,
        sip: 0,
      }
  }
}

// ───────── Malzemeler (tek sefer oluşturulur) ─────────

let matCache: ReturnType<typeof createMats> | null = null
function createMats() {
  return {
    skin: new THREE.MeshStandardMaterial({ color: '#d9a47c', roughness: 0.55 }),
    sweater: new THREE.MeshStandardMaterial({ color: '#3d6b67', map: makeKnitTexture(), roughness: 0.95 }),
    pants: new THREE.MeshStandardMaterial({ color: '#3b4a66', map: makeTwillTexture(), roughness: 0.9 }),
    hair: new THREE.MeshStandardMaterial({ color: '#2b1a10', roughness: 0.45, metalness: 0.05 }),
    shoe: new THREE.MeshStandardMaterial({ color: '#3a2416', roughness: 0.35 }),
    sole: new THREE.MeshStandardMaterial({ color: '#d8cfc0', roughness: 0.8 }),
    eyeWhite: new THREE.MeshStandardMaterial({ color: '#f4efe8', roughness: 0.3 }),
    iris: new THREE.MeshStandardMaterial({ color: '#3a2414', roughness: 0.2 }),
    brow: new THREE.MeshStandardMaterial({ color: '#2b1a10', roughness: 0.8 }),
    lips: new THREE.MeshStandardMaterial({ color: '#b0625a', roughness: 0.5 }),
    frame: new THREE.MeshStandardMaterial({ color: '#1d1d1f', roughness: 0.3, metalness: 0.4 }),
  }
}
const mats = () => (matCache ??= createMats())

/** Gövde: bel inceliği, göğüs ve omuz genişliği olan torna profili (yandan basık). */
function useTorsoGeometry() {
  return useMemo(() => {
    const pts = [
      [0, 0], [0.16, 0], [0.168, 0.05], [0.152, 0.16], [0.16, 0.26], [0.18, 0.36], [0.188, 0.42],
      [0.178, 0.47], [0.14, 0.515], [0.08, 0.54], [0, 0.545],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    const g = new THREE.LatheGeometry(pts, 24)
    g.scale(1, 1, 0.62)
    return g
  }, [])
}

function Arm({ side, shoulder, elbow, children }: {
  side: 1 | -1
  shoulder: React.RefObject<THREE.Group | null>
  elbow: React.RefObject<THREE.Group | null>
  children?: React.ReactNode
}) {
  const m = mats()
  return (
    <group ref={shoulder} position={[side * 0.205, 0.46, 0]}>
      <mesh material={m.sweater}>
        <sphereGeometry args={[0.062, 16, 12]} />
      </mesh>
      <mesh position={[0, -0.135, 0]} material={m.sweater}>
        <capsuleGeometry args={[0.047, 0.19, 6, 14]} />
      </mesh>
      <group ref={elbow} position={[0, -0.27, 0]}>
        <mesh material={m.sweater}>
          <sphereGeometry args={[0.045, 14, 10]} />
        </mesh>
        <mesh position={[0, -0.105, 0]} material={m.sweater}>
          <capsuleGeometry args={[0.041, 0.15, 6, 14]} />
        </mesh>
        {/* Kazak manşeti */}
        <mesh position={[0, -0.19, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.sweater}>
          <torusGeometry args={[0.034, 0.012, 8, 16]} />
        </mesh>
        <mesh position={[0, -0.205, 0]} material={m.skin}>
          <cylinderGeometry args={[0.024, 0.026, 0.03, 12]} />
        </mesh>
        {/* El: avuç, parmaklar, başparmak */}
        <mesh position={[0, -0.245, 0]} scale={[0.8, 1.1, 0.45]} material={m.skin}>
          <sphereGeometry args={[0.034, 14, 10]} />
        </mesh>
        <mesh position={[0, -0.285, -0.004]} scale={[0.72, 1, 0.42]} material={m.skin}>
          <sphereGeometry args={[0.03, 12, 10]} />
        </mesh>
        <mesh position={[-side * 0.024, -0.25, -0.012]} rotation={[0.3, 0, side * 0.6]} material={m.skin}>
          <capsuleGeometry args={[0.0095, 0.025, 4, 8]} />
        </mesh>
        {children}
      </group>
    </group>
  )
}

function Head() {
  const m = mats()
  return (
    <>
      {/* Kafa ve çene */}
      <mesh position={[0, 0.145, 0]} scale={[0.9, 1.06, 1]} material={m.skin}>
        <sphereGeometry args={[0.115, 28, 20]} />
      </mesh>
      <mesh position={[0, 0.082, -0.028]} scale={[0.92, 0.78, 0.95]} material={m.skin}>
        <sphereGeometry args={[0.085, 20, 14]} />
      </mesh>
      {/* Kulaklar */}
      {[-1, 1].map(s => (
        <mesh key={s} position={[s * 0.103, 0.138, 0.005]} scale={[0.45, 1, 0.75]} material={m.skin}>
          <sphereGeometry args={[0.027, 12, 10]} />
        </mesh>
      ))}
      {/* Gözler, kaşlar */}
      {[-1, 1].map(s => (
        <group key={s} position={[s * 0.04, 0.15, -0.098]}>
          <mesh scale={[1, 0.75, 0.5]} material={m.eyeWhite}>
            <sphereGeometry args={[0.017, 12, 10]} />
          </mesh>
          <mesh position={[0, 0, -0.008]} material={m.iris}>
            <sphereGeometry args={[0.0095, 10, 8]} />
          </mesh>
          <mesh position={[0, 0.03, -0.012]} rotation={[0, 0, s * -0.12]} material={m.brow}>
            <boxGeometry args={[0.036, 0.006, 0.008]} />
          </mesh>
        </group>
      ))}
      {/* Burun ve dudak */}
      <mesh position={[0, 0.118, -0.114]} scale={[0.75, 1.25, 1]} material={m.skin}>
        <sphereGeometry args={[0.016, 12, 10]} />
      </mesh>
      <mesh position={[0, 0.08, -0.104]} rotation={[0, 0, Math.PI / 2]} material={m.lips}>
        <capsuleGeometry args={[0.0065, 0.026, 4, 8]} />
      </mesh>
      {/* Gözlük */}
      {[-1, 1].map(s => (
        <group key={s}>
          <mesh position={[s * 0.04, 0.15, -0.117]} material={m.frame}>
            <torusGeometry args={[0.026, 0.0028, 6, 20]} />
          </mesh>
          <mesh position={[s * 0.068, 0.155, -0.06]} material={m.frame}>
            <boxGeometry args={[0.004, 0.004, 0.11]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.155, -0.118]} material={m.frame}>
        <boxGeometry args={[0.03, 0.004, 0.004]} />
      </mesh>
      {/* Saç: kafayı saran kabuk, arkada hacim, önde perçem, tepede topuz */}
      <mesh position={[0, 0.155, 0.008]} rotation={[0.3, 0, 0]} scale={[0.96, 1.06, 1.04]} material={m.hair}>
        <sphereGeometry args={[0.123, 28, 18, 0, Math.PI * 2, 0, 1.25]} />
      </mesh>
      <mesh position={[0, 0.12, 0.032]} scale={[0.95, 1.05, 0.95]} material={m.hair}>
        <sphereGeometry args={[0.117, 24, 18]} />
      </mesh>
      {/* Yana taranmış perçem */}
      <mesh position={[0.025, 0.232, -0.075]} rotation={[0.55, 0, -0.35]} scale={[1.5, 0.32, 0.75]} material={m.hair}>
        <sphereGeometry args={[0.05, 16, 10]} />
      </mesh>
      <mesh position={[0, 0.275, 0.07]} material={m.hair}>
        <sphereGeometry args={[0.058, 18, 14]} />
      </mesh>
      <mesh position={[0, 0.245, 0.06]} rotation={[0.9, 0, 0]} material={m.frame}>
        <torusGeometry args={[0.032, 0.007, 6, 16]} />
      </mesh>
    </>
  )
}

export default function Character() {
  const status = useStore(s => debugPose ?? statusOf(s.session))
  const sessionStart = useStore(s => s.session?.createdAt)
  const tmp = useMemo(() => ({ parent: new THREE.Quaternion(), tilt: new THREE.Quaternion(), e: new THREE.Euler() }), [])
  const pose = useRef<Pose>(targetPose('ready', 0, null))
  const torso = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const ls = useRef<THREE.Group>(null)
  const le = useRef<THREE.Group>(null)
  const rs = useRef<THREE.Group>(null)
  const re = useRef<THREE.Group>(null)
  const cup = useRef<THREE.Group>(null)
  const pencil = useRef<THREE.Group>(null)
  const torsoGeo = useTorsoGeometry()
  const m = mats()

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const sip = sipPhase(sessionStart, t)
    const target = targetPose(status, t, sip)
    const p = pose.current
    for (const k of KEYS) p[k] = THREE.MathUtils.damp(p[k] ?? 0, target[k] ?? 0, 5, Math.min(dt, 0.1))

    const breathe = Math.sin(t * 1.6) * 0.012
    torso.current!.rotation.x = p.lean + breathe
    head.current!.rotation.set(p.pitch, p.yaw, 0)
    ls.current!.rotation.set(p.lsx, p.lsy ?? 0, p.lsz)
    le.current!.rotation.x = p.le
    rs.current!.rotation.set(p.rsx, p.rsy ?? 0, p.rsz)
    re.current!.rotation.x = p.re
    const inHand = (status === 'running' || status === 'break') && holding(sip)
    cupState.inHand = inHand
    if (pencil.current) pencil.current.visible = !inHand
    if (cup.current) {
      cup.current.visible = inHand
      if (inHand) {
        // Kupa kolun açısından bağımsız olarak dik durur; içerken ağzına doğru eğilir
        cup.current.parent!.updateWorldMatrix(true, false)
        cup.current.parent!.getWorldQuaternion(tmp.parent)
        tmp.tilt.setFromEuler(tmp.e.set(p.sip, 0, 0))
        cup.current.quaternion.copy(tmp.parent.invert()).multiply(tmp.tilt)
      }
    }
  })

  return (
    <group position={[0, 0, 0.58]}>
      {/* Kalça ve bacaklar: oturur pozisyonda */}
      <mesh position={[0, 0.5, 0]} scale={[1, 0.55, 0.78]} material={m.pants}>
        <sphereGeometry args={[0.165, 20, 14]} />
      </mesh>
      {[-1, 1].map(s => (
        <group key={s} position={[s * 0.09, 0, 0]}>
          <mesh position={[0, 0.515, -0.17]} rotation={[Math.PI / 2, 0, 0]} material={m.pants}>
            <capsuleGeometry args={[0.068, 0.27, 6, 14]} />
          </mesh>
          <mesh position={[0, 0.295, -0.37]} material={m.pants}>
            <capsuleGeometry args={[0.054, 0.33, 6, 14]} />
          </mesh>
          {/* Ayakkabı */}
          <mesh position={[0, 0.045, -0.41]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.7]} material={m.shoe}>
            <capsuleGeometry args={[0.046, 0.12, 6, 12]} />
          </mesh>
          <mesh position={[0, 0.008, -0.41]} material={m.sole}>
            <boxGeometry args={[0.085, 0.016, 0.2]} />
          </mesh>
        </group>
      ))}

      <group ref={torso} position={[0, 0.48, 0]}>
        <mesh geometry={torsoGeo} material={m.sweater} />
        {/* Yaka ve boyun */}
        <mesh position={[0, 0.545, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.sweater}>
          <torusGeometry args={[0.058, 0.018, 10, 20]} />
        </mesh>
        <mesh position={[0, 0.58, 0]} material={m.skin}>
          <cylinderGeometry args={[0.042, 0.048, 0.1, 16]} />
        </mesh>

        <group ref={head} position={[0, 0.6, 0]}>
          <Head />
        </group>

        <Arm side={-1} shoulder={ls} elbow={le} />
        <Arm side={1} shoulder={rs} elbow={re}>
          {status === 'running' && (
            <group ref={pencil} position={[0, -0.27, -0.02]} rotation={[0.9, 0, 0]}>
              <mesh>
                <cylinderGeometry args={[0.0045, 0.0045, 0.14, 6]} />
                <meshStandardMaterial color="#e8b25c" roughness={0.5} />
              </mesh>
              <mesh position={[0, -0.077, 0]}>
                <coneGeometry args={[0.0045, 0.014, 6]} />
                <meshStandardMaterial color="#e9d3b0" />
              </mesh>
            </group>
          )}
          <group ref={cup} position={[0, -0.28, -0.03]} visible={false}>
            <Cup position={[0, -0.05, 0]} />
          </group>
        </Arm>
      </group>
    </group>
  )
}
