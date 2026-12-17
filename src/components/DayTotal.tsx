import { useState } from 'react'
import { useStore } from '../store'
import { formatDuration } from '../lib/session'

/** "Bugün: X" satırı ve onaylı gün sıfırlama. */
export default function DayTotal() {
  const todayMs = useStore(s => s.todayMs)
  const resetDay = useStore(s => s.resetDay)
  const [confirming, setConfirming] = useState(false)

  if (confirming)
    return (
      <div className="day-total confirm" role="group" aria-label="Günü sıfırlama onayı">
        <span>Bugünkü toplam sıfırlansın mı?</span>
        <div className="row">
          <button
            className="danger"
            onClick={() => {
              resetDay()
              setConfirming(false)
            }}
          >
            Sıfırla
          </button>
          <button onClick={() => setConfirming(false)}>Vazgeç</button>
        </div>
      </div>
    )

  return (
    <div className="day-total">
      <span>Bugün: {formatDuration(todayMs)}</span>
      {todayMs > 0 && (
        <button className="link" onClick={() => setConfirming(true)}>
          Günü sıfırla
        </button>
      )}
    </div>
  )
}
