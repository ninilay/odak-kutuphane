// Periyot geçişlerini, sekme arka plandayken masaüstü bildirimiyle haber verir.
// Sekme öndeyse bildirim gösterilmez: çan sesi ve ekrandaki sayaç yeterli.

export type NotifyPermission = NotificationPermission | 'unsupported'

export const notifyPermission = (): NotifyPermission => {
  try {
    return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  } catch {
    return 'unsupported'
  }
}

/** Yalnızca bir kullanıcı tıklamasının içinden çağrılmalı; tarayıcılar başka türlü izin penceresini açmaz. */
export async function askNotifyPermission(): Promise<NotifyPermission> {
  const p = notifyPermission()
  if (p !== 'default') return p
  try {
    return await Notification.requestPermission()
  } catch {
    return notifyPermission()
  }
}

/**
 * Aşama değişti: `phase` yeni başlayan aşamadır. Aynı `tag` kullanıldığı için
 * iki sekme açıksa bile ekranda tek bildirim kalır (ikincisi birincinin yerini alır).
 */
export function notifyPhase(phase: 'work' | 'break', minutes: number) {
  if (typeof document === 'undefined' || !document.hidden) return
  if (notifyPermission() !== 'granted') return
  try {
    const n = new Notification(phase === 'break' ? '☕ Mola zamanı' : '📚 Mola bitti', {
      body:
        phase === 'break'
          ? `Periyodu tamamladın. ${minutes} dakika dinlen.`
          : `Yeni periyot başladı: ${minutes} dakika odak.`,
      tag: 'odak-periyot',
      requireInteraction: phase === 'work', // moladan dönüşü kaçırmamak için kapatılana kadar dursun
    })
    n.onclick = () => {
      window.focus()
      n.close()
    }
  } catch {
    /* bazı tarayıcılar (ör. Android Chrome) yalnızca service worker üzerinden bildirime izin verir */
  }
}

/**
 * Arka plan sekmesinde tarayıcılar sayfanın zamanlayıcılarını dakikada bire kadar yavaşlatabilir;
 * bu da bildirimin bir dakika geç gelmesi demek. Web Worker içindeki zamanlayıcılar bu kısıtlamaya
 * takılmaz, o yüzden tik bir worker'dan gelir. Worker kurulamazsa normal setInterval'e düşülür.
 */
export function startTicker(fn: () => void, ms: number): () => void {
  try {
    const src = `let id; onmessage = e => { clearInterval(id); if (e.data > 0) id = setInterval(() => postMessage(0), e.data) }`
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))
    const w = new Worker(url)
    URL.revokeObjectURL(url)
    let fallback: ReturnType<typeof setInterval> | null = null
    w.onmessage = () => fn()
    // Worker sonradan hata verirse (ör. dosyadan açılan sayfada kısıtlama) sayaç durmasın
    w.onerror = () => {
      w.terminate()
      fallback ??= setInterval(fn, ms)
    }
    w.postMessage(ms)
    return () => {
      w.terminate()
      if (fallback) clearInterval(fallback)
    }
  } catch {
    const id = setInterval(fn, ms)
    return () => clearInterval(id)
  }
}
