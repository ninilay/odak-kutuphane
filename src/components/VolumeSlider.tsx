import { useStore } from '../store'

/** Ses düzeyi kaydırıcısı (0–100). Ses kapalıyken soluk görünür; çekince ses açılır. */
export default function VolumeSlider({ compact = false }: { compact?: boolean }) {
  const volume = useStore(s => s.volume)
  const soundOn = useStore(s => s.soundOn)
  const setVolume = useStore(s => s.setVolume)
  const pct = Math.round(volume * 100)
  return (
    <input
      type="range"
      className={`volume${compact ? ' compact' : ''}${soundOn ? '' : ' off'}`}
      min={0}
      max={100}
      step={1}
      value={pct}
      onChange={e => setVolume(Number(e.target.value) / 100)}
      aria-label="Ses düzeyi"
      aria-valuetext={`%${pct}`}
      title={`Ses düzeyi: %${pct}`}
      style={{ ['--fill' as string]: `${pct}%` }}
    />
  )
}
