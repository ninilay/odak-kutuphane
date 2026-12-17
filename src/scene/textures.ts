import * as THREE from 'three'

// Dokular dosya indirilmeden, tarayıcıda canvas üzerine çizilir.

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

/** Hafif dokuma pürüzü: düz renkleri yün gibi gösterir. */
function grain(g: CanvasRenderingContext2D, w: number, h: number, amount: number, seed: number) {
  const r = rng(seed)
  const img = g.getImageData(0, 0, w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue
    const n = (r() - 0.5) * amount
    d[i] += n
    d[i + 1] += n
    d[i + 2] += n
  }
  g.putImageData(img, 0, 0)
}

// ───────────────────────── Kilim ─────────────────────────

const K = {
  red: '#8a2328',
  madder: '#7a1c1f',
  navy: '#1f2f4f',
  indigo: '#2d4a73',
  ochre: '#d9a23a',
  cream: '#efe1c3',
  green: '#3d6b4f',
  black: '#2a1d17',
}

/** Kademeli (basamaklı) baklava: kilimin temel motifi. */
function steppedDiamond(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, step: number, color: string) {
  g.fillStyle = color
  for (let y = -r; y <= r; y += step) {
    const half = r - Math.abs(y)
    g.fillRect(cx - half, cy + y, half * 2, step)
  }
}

/** Uçları çengelli baklava (koçboynuzu motifine benzer). */
function hookedDiamond(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, s: number, colors: string[]) {
  colors.forEach((c, i) => steppedDiamond(g, cx, cy, r - i * s * 2, s, c))
  g.fillStyle = colors[0]
  for (const dir of [-1, 1]) {
    // Sağ/sol uçlarda "]" biçimli çengeller
    const tx = cx + dir * (r + s * 0.5)
    g.fillRect(tx - s / 2, cy - s * 3, s, s * 6)
    g.fillRect(Math.min(tx, tx + dir * s * 2), cy - s * 3, s * 2, s)
    g.fillRect(Math.min(tx, tx + dir * s * 2), cy + s * 2, s * 2, s)
    // Üst/alt uçlarda yatay çengeller
    const ty = cy + dir * (r + s * 0.5)
    g.fillRect(cx - s * 3, ty - s / 2, s * 6, s)
    g.fillRect(cx - s * 3, Math.min(ty, ty + dir * s * 2), s, s * 2)
    g.fillRect(cx + s * 2, Math.min(ty, ty + dir * s * 2), s, s * 2)
  }
}

export function makeKilimTexture() {
  const W = 512
  const H = 800
  const FR = 36 // püskül payı (üst ve alt)
  return canvasTexture(W, H, g => {
    g.clearRect(0, 0, W, H)
    const x0 = 0
    const y0 = FR
    const w = W
    const h = H - FR * 2

    // Püsküller
    const r = rng(11)
    for (let x = 4; x < W - 2; x += 6) {
      const len = FR - 4 - r() * 8
      g.fillStyle = r() < 0.5 ? '#e8dcc0' : '#d8c9a8'
      g.fillRect(x, FR - len, 3, len)
      g.fillRect(x, H - FR, 3, len)
    }

    // Kenar bantları: dıştan içe
    const bands: [number, string][] = [
      [10, K.black],
      [8, K.cream],
      [26, K.navy],
      [8, K.cream],
      [6, K.ochre],
    ]
    let inset = 0
    for (const [bw, color] of bands) {
      g.fillStyle = color
      g.fillRect(x0 + inset, y0 + inset, w - inset * 2, h - inset * 2)
      inset += bw
    }
    // Lacivert banttaki küçük baklavalar
    const navyMid = 10 + 8 + 13
    for (let x = 30; x < w - 20; x += 28) {
      steppedDiamond(g, x0 + x, y0 + navyMid, 9, 3, K.ochre)
      steppedDiamond(g, x0 + x, y0 + h - navyMid, 9, 3, K.ochre)
    }
    for (let y = 40; y < h - 30; y += 28) {
      steppedDiamond(g, x0 + navyMid, y0 + y, 9, 3, K.ochre)
      steppedDiamond(g, x0 + w - navyMid, y0 + y, 9, 3, K.ochre)
    }

    // İç zemin
    const fx = inset
    const fy = y0 + inset
    const fw = w - inset * 2
    const fh = h - inset * 2
    g.fillStyle = K.red
    g.fillRect(fx, fy, fw, fh)

    // Zeminde yatay ince "abrash" (renk tonu dalgalanması), elde boyanmış yün hissi
    for (let y = 0; y < fh; y += 4) {
      g.fillStyle = `rgba(60, 0, 0, ${0.06 + 0.06 * Math.sin(y * 0.05) ** 2})`
      g.fillRect(fx, fy + y, fw, 4)
    }

    // Ortada üç büyük madalyon
    const cx = fx + fw / 2
    const gap = fh / 3
    for (let i = 0; i < 3; i++) {
      const cy = fy + gap * (i + 0.5)
      hookedDiamond(g, cx, cy, 92, 6, [K.ochre, K.navy, K.cream, K.madder, K.green, K.cream])
    }

    // Köşe ve kenarlarda küçük motifler
    const small: [number, number][] = []
    for (let i = 0; i < 4; i++) {
      const cy = fy + (fh / 4) * i
      small.push([fx + 38, cy], [fx + fw - 38, cy])
    }
    small.push([fx + 38, fy + fh], [fx + fw - 38, fy + fh])
    for (const [sx, sy] of small) {
      if (sy <= fy + 20 || sy >= fy + fh - 20) continue
      steppedDiamond(g, sx, sy, 22, 4, K.cream)
      steppedDiamond(g, sx, sy, 14, 4, K.indigo)
      steppedDiamond(g, sx, sy, 6, 3, K.ochre)
    }
    // Madalyonlar arasında "göz" motifleri
    for (let i = 1; i < 3; i++) {
      const cy = fy + gap * i
      for (const dx of [-60, 60]) {
        g.fillStyle = K.ochre
        g.fillRect(cx + dx - 8, cy - 8, 16, 16)
        g.fillStyle = K.black
        g.fillRect(cx + dx - 3, cy - 3, 6, 6)
      }
    }

    grain(g, W, H, 26, 5)
  })
}

// ──────────────────────── Kitap sırtları ────────────────────────

export const BOOK_COLORS = [
  '#7a2626', '#8b3a3a', '#2f4a6e', '#3a5a8b', '#b08a42', '#3f6a45',
  '#5e3a63', '#a65a32', '#25403f', '#cbbd9a', '#1f2b3a', '#6b4a2f',
]

const GOLD = '#d8b56a'

function shade(hex: string, f: number) {
  const c = new THREE.Color(hex)
  c.multiplyScalar(f)
  return `#${c.getHexString()}`
}

function spineTexture(color: string, style: number, seed: number) {
  return canvasTexture(64, 256, g => {
    // Yuvarlak sırt: kenarlar koyu, orta açık
    const grad = g.createLinearGradient(0, 0, 64, 0)
    grad.addColorStop(0, shade(color, 0.6))
    grad.addColorStop(0.35, shade(color, 1.08))
    grad.addColorStop(0.65, shade(color, 1.0))
    grad.addColorStop(1, shade(color, 0.55))
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 256)

    g.fillStyle = GOLD
    if (style === 0) {
      // Klasik ciltli: üstte ve altta yükseltilmiş çizgiler
      for (const y of [18, 26, 222, 230]) g.fillRect(4, y, 56, 3)
      g.fillStyle = shade(color, 0.55)
      g.fillRect(8, 60, 48, 46)
      g.fillStyle = GOLD
      g.fillRect(14, 72, 36, 3)
      g.fillRect(18, 82, 28, 3)
      g.fillRect(22, 92, 20, 2)
    } else if (style === 1) {
      // Modern: renkli etiket ve yazı çizgileri
      g.fillStyle = '#efe6d2'
      g.fillRect(0, 34, 64, 54)
      g.fillStyle = shade(color, 0.7)
      g.fillRect(14, 46, 36, 4)
      g.fillRect(20, 56, 24, 3)
      g.fillRect(18, 70, 28, 3)
      g.fillStyle = '#efe6d2'
      g.fillRect(22, 214, 20, 20)
    } else if (style === 2) {
      // İnce bantlı
      g.fillRect(0, 12, 64, 6)
      g.fillRect(0, 238, 64, 6)
      g.fillRect(16, 110, 32, 3)
      g.fillRect(20, 120, 24, 3)
    } else {
      // Sade, dikey başlık
      g.fillStyle = shade(color, 1.35)
      g.fillRect(28, 50, 4, 120)
      g.fillRect(34, 60, 3, 80)
    }
    grain(g, 64, 256, 14, seed)
  })
}

export type BookMaterials = THREE.Material[]

let bookCache: BookMaterials[] | null = null

/**
 * Her renk ve sırt stili için 6 yüzlü malzeme dizisi.
 * Kutu yüz sırası: +x, -x, +y, -y, +z (sırt, odaya bakar), -z.
 */
export function getBookMaterials(): BookMaterials[] {
  if (bookCache) return bookCache
  const pages = new THREE.MeshStandardMaterial({
    map: canvasTexture(32, 32, g => {
      g.fillStyle = '#ece2c8'
      g.fillRect(0, 0, 32, 32)
      g.fillStyle = '#d6c9a8'
      for (let i = 0; i < 32; i += 2) g.fillRect(0, i, 32, 1)
    }),
    roughness: 0.95,
  })
  const list: BookMaterials[] = []
  BOOK_COLORS.forEach((color, ci) => {
    for (let style = 0; style < 4; style++) {
      const cover = new THREE.MeshStandardMaterial({ color, roughness: 0.75 })
      const spine = new THREE.MeshStandardMaterial({ map: spineTexture(color, style, ci * 7 + style + 1), roughness: 0.7 })
      list.push([cover, cover, pages, pages, spine, cover])
    }
  })
  bookCache = list
  return list
}

// ──────────────────────── Ahşap, örgü, sayfa ────────────────────────

/** Ahşap damarı: dalgalı lifler ve birkaç budak. Doku renksiz değil, doğrudan ahşap rengindedir. */
export function makeWoodTexture(base = '#7a5233', seed = 3, w = 512, h = 512) {
  return canvasTexture(w, h, g => {
    const r = rng(seed)
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    const knots = Array.from({ length: 2 }, () => ({ x: r() * w, y: r() * h, s: 10 + r() * 14 }))
    // Lifler: yatay, dalgalı ve budakların etrafında kıvrılan çizgiler
    for (let i = 0; i < 140; i++) {
      const y0 = r() * h
      const amp = 2 + r() * 6
      const freq = 0.004 + r() * 0.01
      const dark = r() < 0.5
      g.strokeStyle = dark ? `rgba(40, 20, 8, ${0.08 + r() * 0.18})` : `rgba(255, 220, 170, ${0.04 + r() * 0.08})`
      g.lineWidth = 0.6 + r() * 2.2
      g.beginPath()
      for (let x = 0; x <= w; x += 6) {
        let y = y0 + Math.sin(x * freq + i) * amp
        for (const k of knots) {
          const dx = x - k.x
          const dy = y - k.y
          const d2 = dx * dx + dy * dy
          y += (dy >= 0 ? 1 : -1) * k.s * 30 * Math.exp(-d2 / (k.s * k.s * 6)) * 0.12
        }
        if (x === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
    }
    for (const k of knots) {
      const grad = g.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.s)
      grad.addColorStop(0, 'rgba(35, 18, 6, 0.85)')
      grad.addColorStop(0.5, 'rgba(60, 30, 10, 0.4)')
      grad.addColorStop(1, 'rgba(60, 30, 10, 0)')
      g.fillStyle = grad
      g.beginPath()
      g.ellipse(k.x, k.y, k.s * 1.6, k.s * 0.7, 0, 0, Math.PI * 2)
      g.fill()
    }
    grain(g, w, h, 12, seed + 1)
  })
}

/** Örgü kazak dokusu (açık gri; rengi malzemenin color değeri verir). */
export function makeKnitTexture() {
  const tex = canvasTexture(128, 128, g => {
    g.fillStyle = '#d8d8d8'
    g.fillRect(0, 0, 128, 128)
    for (let x = 0; x < 128; x += 8) {
      for (let y = 0; y < 128; y += 8) {
        // V biçimli ilmekler
        g.fillStyle = '#f4f4f4'
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + 4, y + 6)
        g.lineTo(x + 4, y + 9)
        g.lineTo(x, y + 3)
        g.fill()
        g.beginPath()
        g.moveTo(x + 8, y)
        g.lineTo(x + 4, y + 6)
        g.lineTo(x + 4, y + 9)
        g.lineTo(x + 8, y + 3)
        g.fill()
      }
      g.fillStyle = 'rgba(0,0,0,0.18)'
      g.fillRect(x + 3.5, 0, 1, 128)
    }
    grain(g, 128, 128, 18, 77)
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 3)
  return tex
}

/** Kumaş (pantolon): ince diyagonal dokuma, açık gri. */
export function makeTwillTexture() {
  const tex = canvasTexture(64, 64, g => {
    g.fillStyle = '#d0d0d0'
    g.fillRect(0, 0, 64, 64)
    g.strokeStyle = 'rgba(255,255,255,0.35)'
    g.lineWidth = 1.2
    for (let i = -64; i < 128; i += 4) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i + 64, 64)
      g.stroke()
    }
    grain(g, 64, 64, 30, 91)
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 4)
  return tex
}

/** Kitap sayfası: kenar boşluklu yazı satırları. */
export function makePageTexture(seed = 1) {
  return canvasTexture(256, 340, g => {
    const r = rng(seed)
    g.fillStyle = '#f1e8d2'
    g.fillRect(0, 0, 256, 340)
    g.fillStyle = 'rgba(60, 50, 40, 0.55)'
    for (let y = 30; y < 310; y += 11) {
      if (r() < 0.06) continue // paragraf arası
      const len = r() < 0.12 ? 60 + r() * 100 : 196
      g.fillRect(30, y, len, 3)
    }
    // Sayfa ortasına doğru hafif gölge (cilt tarafı)
    const grad = g.createLinearGradient(0, 0, 256, 0)
    grad.addColorStop(0, 'rgba(80,50,20,0.3)') // u = 0: cilt tarafı
    grad.addColorStop(0.15, 'rgba(0,0,0,0)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 256, 340)
  })
}

/** Deri sümen: koyu yeşil, kenarında dikiş. */
export function makeLeatherTexture() {
  return canvasTexture(256, 160, g => {
    g.fillStyle = '#26402f'
    g.fillRect(0, 0, 256, 160)
    grain(g, 256, 160, 22, 13)
    g.strokeStyle = 'rgba(220, 200, 150, 0.6)'
    g.setLineDash([5, 4])
    g.lineWidth = 1.5
    g.strokeRect(8, 8, 240, 144)
  })
}
