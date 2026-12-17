import { useStore } from '../store'
import { formatDuration } from '../lib/session'

export default function PromptDialog() {
  const prompt = useStore(s => s.prompt)
  const resolve = useStore(s => s.resolvePrompt)
  if (!prompt) return null

  return (
    <div className="overlay dim">
      <div className="card dialog" role="dialog" aria-modal="true">
        {prompt.kind === 'gap' ? (
          <>
            <h2>Tekrar hoş geldin</h2>
            <p>
              Uygulama {formatDuration(prompt.to - prompt.from)} boyunca uyudu ya da kapalıydı. Bu süre çalışmana
              sayılsın mı?
            </p>
            <div className="row">
              <button className="primary" onClick={() => resolve('skip')}>
                Sayma
              </button>
              <button onClick={() => resolve('count')}>Say</button>
            </div>
          </>
        ) : (
          <>
            <h2>Hâlâ çalışıyor musun?</h2>
            <p>3 saattir ara vermeden sayıyorum. Hayır dersen bu sorudan sonraki süre sayılmaz.</p>
            <div className="row">
              <button className="primary" onClick={() => resolve('yes')}>
                Evet, devam
              </button>
              <button onClick={() => resolve('no')}>Hayır, bitir</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
