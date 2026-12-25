import type { TraitScore } from '../api/client'
import './Scale.css'

const BAND_WIDTH: Record<TraitScore['confidence'], number> = { high: 0, medium: 18, low: 34 }

type Props = {
  score: number
  testScore?: number
  confidence: TraitScore['confidence']
}

/**
 * Der Punkt ist der Wert aus der Musik, der Ring das Testergebnis. Je duenner die
 * Forschungslage, desto breiter das Feld um den Punkt. Bei "low" wird er zusaetzlich grau:
 * Farbe heisst hier "dazu sagt die Musik etwas". Das Feld ist kein berechneter
 * Fehlerbereich, das steht auch so in der Legende.
 */
export function Scale({ score, testScore, confidence }: Props) {
  const percent = score * 100
  const half = BAND_WIDTH[confidence] / 2
  const from = Math.max(0, percent - half)
  const to = Math.min(100, percent + half)

  return (
    <div className="scale" data-confidence={confidence} aria-hidden="true">
      <span className="scale__mid" />
      {half > 0 && <span className="scale__band" style={{ left: `${from}%`, width: `${to - from}%` }} />}
      <span className="scale__dot" style={{ left: `${percent}%` }} />
      {testScore !== undefined && (
        <span className="scale__ring" style={{ left: `${testScore * 100}%` }} />
      )}
    </div>
  )
}
