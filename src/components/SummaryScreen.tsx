import { useStore } from '../store'
import { formatDuration, totalMs } from '../lib/session'

export default function SummaryScreen() {
  const s = useStore(st => st.session)!
  const todayMs = useStore(st => st.todayMs)
  const newSession = useStore(st => st.newSession)

  return (
    <div className="overlay summary">
      <div className="card">
        <p className="muted">Oturum bitti</p>
        <div className="big">{formatDuration(totalMs(s, 'work'))}</div>
        <p className="muted">toplam çalışma</p>
        <dl className="stats">
          {s.mode === 'period' && (
            <>
              <div>
                <dt>Mola</dt>
                <dd>{formatDuration(totalMs(s, 'break'))}</dd>
              </div>
              <div>
                <dt>Tamamlanan periyot</dt>
                <dd>{s.completedPeriods}</dd>
              </div>
            </>
          )}
          <div>
            <dt>Bugün toplam</dt>
            <dd>{formatDuration(todayMs)}</dd>
          </div>
        </dl>
        <button className="primary" onClick={newSession}>
          Yeni oturum
        </button>
      </div>
    </div>
  )
}
