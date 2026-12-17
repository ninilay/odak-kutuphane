import { useStore } from '../store'

/** Periyot bitti ve sonraki aşama kullanıcının onayını bekliyor: ortada sakin bir kart. */
export default function PhaseGate() {
  const s = useStore(st => st.session)
  const resume = useStore(st => st.resume)
  const finish = useStore(st => st.finish)
  if (!s || s.status !== 'paused' || !s.awaiting) return null
  const toBreak = s.awaiting === 'break'

  return (
    <div className="overlay gate">
      <div className="card dialog" role="alertdialog" aria-modal="false" aria-labelledby="gate-title">
        <h2 id="gate-title">{toBreak ? '☕ Mola zamanı' : '📚 Mola bitti'}</h2>
        <p>
          {toBreak
            ? `${s.completedPeriods}. periyodu tamamladın. Hazır olduğunda ${s.breakMin} dakikalık molanı başlat.`
            : `Dinlendin mi? Hazır olduğunda ${s.workMin} dakikalık yeni periyodu başlat.`}
        </p>
        <p className="muted small">Sen başlatana kadar süre işlemiyor.</p>
        <div className="row">
          <button className="primary" onClick={resume} autoFocus>
            {toBreak ? 'Molaya başla' : 'Çalışmaya dön'}
          </button>
          <button onClick={() => finish()}>Oturumu bitir</button>
        </div>
      </div>
    </div>
  )
}
