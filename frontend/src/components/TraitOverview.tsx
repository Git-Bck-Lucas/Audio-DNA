import type { PersonalityScores, TraitScore } from '../api/client'
import { TRAIT_META, TRAIT_ORDER } from '../content/traits'
import type { TestScores } from '../testScores'
import { Scale } from './Scale'
import './TraitOverview.css'

const EVIDENCE: Record<TraitScore['confidence'], string> = {
  high: 'gut belegt',
  medium: 'teils belegt',
  low: 'kaum belegt',
}

type Props = {
  personality: PersonalityScores
  testScores: TestScores | null
}

/** Alle fuenf Merkmale auf einen Blick. Steht ueber dem Report und als Beispiel auf der Startseite. */
export function TraitOverview({ personality, testScores }: Props) {
  return (
    <>
      <dl className="overview">
        {TRAIT_ORDER.map((trait) => {
          const { score, confidence } = personality[trait]

          return (
            <div className="overview__row" key={trait}>
              <dt>{TRAIT_META[trait].name}</dt>
              <dd className="overview__scale">
                <Scale score={score} testScore={testScores?.[trait]} confidence={confidence} />
              </dd>
              <dd className="overview__score">{score.toFixed(2)}</dd>
              <dd className="overview__evidence">{EVIDENCE[confidence]}</dd>
            </div>
          )
        })}
      </dl>

      <ul className="legend small">
        <li>
          <span className="legend__dot" />
          aus der Musik geschätzt
        </li>
        {testScores && (
          <li>
            <span className="legend__ring" />
            eigenes Testergebnis
          </li>
        )}
        <li>
          <span className="legend__band" />
          je breiter und grauer, desto dünner die Forschungslage
        </li>
      </ul>
    </>
  )
}
