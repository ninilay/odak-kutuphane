import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Pişmiş toprak saksıda sardunya: tırtıklı, hafif çanak yapraklar ve
// uzun saplarda top top kırmızı çiçek salkımları. Hepsi kodla üretilir.

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

/** Sardunya yaprağı: yuvarlak, kenarı dalgalı, sap tarafında çentikli, kenarları yukarı kıvrık. */
function makeLeafGeometry(R: number) {
  const shape = new THREE.Shape()
  const N = 56
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * Math.PI * 2 - Math.PI / 2
    const d = th + Math.PI / 2 // sap yönüne (−y) uzaklık
    const dn = Math.min(Math.abs(d), Math.abs(d - Math.PI * 2))
    let r = R * (1 + 0.07 * Math.sin(th * 9))
    r *= 1 - 0.55 * Math.exp(-(dn * dn) / 0.04)
    const x = Math.cos(th) * r
    const y = Math.sin(th) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  const geo = new THREE.ShapeGeometry(shape, 6)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    pos.setZ(i, ((x * x + y * y) / R) * 0.45)
  }
  geo.rotateZ(-Math.PI / 2) // çentik sapa (−x) baksın
  geo.rotateX(-Math.PI / 2) // yatay yat
  geo.computeVertexNormals()
  return geo
}

/** Bir çiçek salkımı: küre kabuğuna dizilmiş beş taç yapraklı küçük çiçekler, tek geometri. */
function makeUmbelGeometry(seed: number) {
  const r = rng(seed)
  const parts: THREE.BufferGeometry[] = []
  const count = 16
  for (let f = 0; f < count; f++) {
    // Fibonacci dağılımıyla yarım küreye yerleştir
    const yN = 1 - (f / (count - 1)) * 0.85
    const rad = Math.sqrt(1 - yN * yN)
    const th = f * 2.399963
    const n = new THREE.Vector3(Math.cos(th) * rad, yN, Math.sin(th) * rad)
    const center = n.clone().multiplyScalar(0.032)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
    const spin = r() * Math.PI
    for (let p = 0; p < 5; p++) {
      const petal = new THREE.CircleGeometry(0.009, 8)
      petal.scale(0.75, 1, 1)
      petal.translate(0, 0.009, 0)
      petal.rotateX(-0.35) // taç yaprak hafif çanak
      petal.rotateZ(spin + (p / 5) * Math.PI * 2)
      petal.applyQuaternion(q)
      petal.translate(center.x, center.y, center.z)
      parts.push(petal)
    }
  }
  const g = mergeGeometries(parts)!
  g.computeVertexNormals()
  return g
}

function Stem({ from, to, radius, color }: { from: THREE.Vector3; to: THREE.Vector3; radius: number; color: string }) {
  const { pos, quat, len } = useMemo(() => {
    const dir = to.clone().sub(from)
    return {
      pos: from.clone().add(to).multiplyScalar(0.5),
      quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()),
      len: dir.length(),
    }
  }, [from, to])
  return (
    <mesh position={pos} quaternion={quat}>
      <cylinderGeometry args={[radius * 0.8, radius, len, 6]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  )
}

export default function FlowerPot(props: ThreeElements['group']) {
  const sway = useRef<THREE.Group>(null)

  const { pot, saucer, leafGeo, umbel, leaves, stalks, mats } = useMemo(() => {
    const potProfile = [
      [0.04, 0], [0.046, 0.004], [0.062, 0.1], [0.064, 0.1], [0.07, 0.104], [0.072, 0.128],
      [0.064, 0.13], [0.061, 0.124], [0.059, 0.11], [0, 0.11],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    const saucerProfile = [[0, 0], [0.058, 0], [0.068, 0.008], [0.07, 0.018], [0.064, 0.018], [0.06, 0.008], [0, 0.008]].map(
      ([r, y]) => new THREE.Vector2(r, y),
    )
    const r = rng(5)
    const leaves = Array.from({ length: 15 }, (_, i) => {
      const a = i * 2.399963 + r() * 0.4
      const ring = i / 15
      const d = 0.04 + ring * 0.07 + r() * 0.02
      const h = 0.2 - ring * 0.09 + r() * 0.03
      return { a, tip: new THREE.Vector3(Math.cos(a) * d, h, Math.sin(a) * d), tilt: 0.35 - ring * 0.55, size: 0.034 + r() * 0.012, tone: r() }
    })
    const stalks = [0.4, 2.3, 4.2, 5.6].map((a, i) => ({
      tip: new THREE.Vector3(Math.cos(a) * 0.045, 0.3 + (i % 2) * 0.04 + r() * 0.02, Math.sin(a) * 0.045),
      seed: i + 1,
    }))
    return {
      pot: new THREE.LatheGeometry(potProfile, 24),
      saucer: new THREE.LatheGeometry(saucerProfile, 24),
      leafGeo: makeLeafGeometry(1),
      umbel: makeUmbelGeometry(3),
      leaves,
      stalks,
      mats: {
        leafA: new THREE.MeshStandardMaterial({ color: '#3f7a3a', roughness: 0.65, side: THREE.DoubleSide }),
        leafB: new THREE.MeshStandardMaterial({ color: '#4f8a40', roughness: 0.65, side: THREE.DoubleSide }),
        petal: new THREE.MeshStandardMaterial({ color: '#d6283a', roughness: 0.55, side: THREE.DoubleSide, emissive: '#3a0008' }),
        terracotta: new THREE.MeshStandardMaterial({ color: '#b8653d', roughness: 0.85, side: THREE.DoubleSide }),
      },
    }
  }, [])

  useFrame(({ clock }) => {
    if (!sway.current) return
    const t = clock.elapsedTime
    sway.current.rotation.z = Math.sin(t * 0.7) * 0.02
    sway.current.rotation.x = Math.sin(t * 0.53 + 1) * 0.015
  })

  const base = useMemo(() => new THREE.Vector3(0, 0.11, 0), [])

  return (
    <group {...props}>
      <mesh geometry={saucer} material={mats.terracotta} />
      <mesh geometry={pot} material={mats.terracotta} position={[0, 0.008, 0]} />
      <mesh position={[0, 0.112, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.06, 20]} />
        <meshStandardMaterial color="#3a2618" roughness={1} />
      </mesh>

      <group ref={sway} position={[0, 0.008, 0]}>
        {leaves.map((l, i) => (
          <group key={i}>
            <Stem from={base} to={l.tip} radius={0.003} color="#4a7a35" />
            <group position={l.tip} rotation={[0, -l.a, 0]}>
              <group rotation={[0, 0, l.tilt]}>
                <mesh
                  geometry={leafGeo}
                  material={l.tone < 0.5 ? mats.leafA : mats.leafB}
                  position={[l.size * 0.85, 0, 0]}
                  scale={l.size}
                />
              </group>
            </group>
          </group>
        ))}
        {stalks.map((s, i) => (
          <group key={i}>
            <Stem from={base} to={s.tip} radius={0.0035} color="#5a8a3a" />
            <mesh geometry={umbel} material={mats.petal} position={s.tip} rotation={[0, i * 1.3, 0]} />
          </group>
        ))}
      </group>
    </group>
  )
}
