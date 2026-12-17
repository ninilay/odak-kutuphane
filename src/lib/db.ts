import Dexie, { type Table } from 'dexie'
import { finishSession, type Session } from './session'

class OdakDB extends Dexie {
  sessions!: Table<Session, string>
  constructor() {
    super('odak-kutuphane')
    this.version(1).stores({ sessions: 'id, status, createdAt' })
  }
}

export const db = new OdakDB()

// Depolama kapalıysa (gizli mod, kısıtlı tarayıcı) uygulama çalışmaya devam eder, yalnızca kayıt tutulmaz.
const safe = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
  try {
    return await fn()
  } catch (e) {
    console.warn('Depolama kullanılamıyor:', e)
    return fallback
  }
}

const isSession = (x: unknown): x is Session =>
  !!x &&
  typeof (x as Session).id === 'string' &&
  Array.isArray((x as Session).segments) &&
  typeof (x as Session).createdAt === 'number'

/**
 * En yeni aktif oturumu döndürür. Birden fazla aktif oturum kalmışsa (iki sekmede aynı anda
 * başlatma, BroadcastChannel olmayan tarayıcı, çökme) eskileri son görüldükleri anda kapatılır;
 * yoksa açık segmentleri "şu ana kadar" sayılıp günün toplamını sonsuza dek şişirirdi.
 */
export const loadActiveSession = () =>
  safe(async () => {
    const active = (await db.sessions.where('status').anyOf('running', 'paused', 'break').sortBy('createdAt')).filter(
      isSession,
    )
    const latest = active.pop() ?? null
    if (active.length) await db.sessions.bulkPut(active.map(s => finishSession(s, s.lastSeenAt || s.createdAt)))
    return latest
  }, null)

export const saveSession = (s: Session) => safe(() => db.sessions.put(s), '')

/** Son 2 günün oturumları: bugünkü toplamı hesaplamaya yeter. */
export const recentSessions = () =>
  safe(
    async () => (await db.sessions.where('createdAt').above(Date.now() - 2 * 86_400_000).toArray()).filter(isSession),
    [] as Session[],
  )
