import type { PersonalityScores, TraitScore } from '../api/client'
import { TRAIT_META, TRAIT_ORDER } from '../content/traits'
import type { TestScores } from '../testScores'
import { Scale } from './Scale'
import './TraitOverview.css'

const EVIDENCE: [TraitScore['confidence'], string][] = [
  ['high', 'gut belegt'],
  ['medium', 'teils belegt'],
  ['low', 'kaum belegt'],
]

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
          const { name, low, high } = TRAIT_META[trait]

          return (
            <div className="overview__row" key={trait}>
              <dt>{name}</dt>
              <dd className="overview__low" data-lean={score < 0.4}>
                {low}
              </dd>
              <dd className="overview__scale">
                <Scale score={score} testScore={testScores?.[trait]} confidence={confidence} />
              </dd>
              <dd className="overview__high" data-lean={score > 0.6}>
                {high}
              </dd>
            </div>
          )
        })}
      </dl>

      <ul className="legend small">
        <li>Schätzung aus der Musik:</li>
        {EVIDENCE.map(([confidence, label]) => (
          <li key={confidence}>
            <span className="legend__dot" data-confidence={confidence} />
            {label}
          </li>
        ))}
        {testScores && (
          <li className="legend__test">
            <span className="legend__ring" />
            Ergebnis im echten Big-Five-Test
          </li>
        )}
      </ul>
    </>
  )
}
