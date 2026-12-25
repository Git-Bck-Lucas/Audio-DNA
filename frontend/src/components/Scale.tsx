import type { TraitScore } from '../api/client'
import './Scale.css'

type Props = {
  score: number
  testScore?: number
  confidence: TraitScore['confidence']
}

/**
 * Der Punkt ist der Wert aus der Musik, der Ring das Testergebnis. Der farbige Strich zeigt,
 * wie weit der Wert von der Mitte weg liegt. Je blasser der Punkt, desto duenner die Forschungslage.
 */
export function Scale({ score, testScore, confidence }: Props) {
  const from = Math.min(0.5, score)

  return (
    <div className="scale" data-confidence={confidence} aria-hidden="true">
      <span className="scale__mid" />
      <span
        className="scale__fill"
        style={{ left: `${from * 100}%`, width: `${Math.abs(score - 0.5) * 100}%` }}
      />
      <span className="scale__dot" style={{ left: `${score * 100}%` }} />
      {testScore !== undefined && (
        <span className="scale__ring" style={{ left: `${testScore * 100}%` }} />
      )}
    </div>
  )
}
