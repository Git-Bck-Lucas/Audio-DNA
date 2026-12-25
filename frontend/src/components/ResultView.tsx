import type { AnalysisResult, Mode } from '../api/client'
import {
  BIG_FIVE_HONESTY,
  BIG_FIVE_INTRO,
  TRAIT_META,
  TRAIT_ORDER,
  evidenceSentence,
  levelWord,
} from '../content/traits'
import type { TestScores } from '../testScores'
import { MODES } from '../content/modes'
import { Fold } from './Fold'
import { Scale } from './Scale'
import { SourceList } from './SourceList'
import { TraitOverview } from './TraitOverview'
import './ResultView.css'

type Props = {
  result: AnalysisResult['result']
  mode: Mode
  testScores: TestScores | null
  /** Fehlt, wenn es keinen Test gibt oder er schon gemacht ist. */
  onStartTest?: () => void
  onRestart: () => void
}

/**
 * Erst das Ergebnis auf einen Blick, dann die Erklaerung, dann was in den Daten steht, dann
 * jedes Merkmal einzeln, dann die Belege. Die Erklaerung ist der Rahmen, kein Zusatz: Ohne
 * sie war die Ausgabe fuer Testnutzer ohne Vorwissen bedeutungslos.
 *
 * Die Abschnitte sind bewusst nicht durchnummeriert: hier wird nichts abgearbeitet,
 * die Nummern lasen sich nur wie ein Formular.
 */
export function ResultView({ result, mode, testScores, onStartTest, onRestart }: Props) {
  const { personality, sources, analysis_details, diversity } = result

  return (
    <article className="report wide">
      <header className="report__head">
        <div>
          <h1>Deine Audio DNA</h1>
          <p className="report__mode">{MODES[mode].name}</p>
        </div>
        <p className="report__summary">{personality.summary}</p>
      </header>

      <div className="report__overview">
        <TraitOverview personality={personality} testScores={testScores} />
        <p className="small report__hint">
          Das Feld um den Punkt ist kein berechneter Fehlerbereich. Es zeigt nur, dass der Wert eine
          Richtung ist und keine Messung.
        </p>
        {testScores && (
          <p className="small report__hint">
            Beide Skalen sind verschieden geeicht: Die Mitte heißt beim Test „teils, teils“, bei der
            Musik oft nur „dazu lässt sich nichts sagen“. Achte also auf die Richtung, nicht auf
            kleine Abstände.
          </p>
        )}
      </div>

      {/* Der einzige Abschnitt, den man beim zweiten Report nicht mehr liest. */}
      <Fold id="intro" label="Worum es geht" defaultOpen>
        <div className="lead measure">
          <p>{BIG_FIVE_INTRO}</p>
          <p>{BIG_FIVE_HONESTY}</p>
        </div>
      </Fold>

      <section className="section">
        <h2>Was in deinen Daten steht</h2>
        <div>
          <p className="lead measure">
            Grundlage sind deine <strong>{analysis_details.artists_analyzed}</strong> meistgehörten
            Artists der letzten sechs Monate. Sie verteilen sich auf{' '}
            <strong>{diversity.total_genre_count}</strong> Genres aus{' '}
            <strong>{diversity.genre_clusters}</strong> Stilwelten, und daraus kommt die Einschätzung.
          </p>
          <h3 className="report__artists-title">Deine wichtigsten zehn</h3>
          <ul className="report__artists">
            {analysis_details.top_artists.slice(0, 10).map((artist) => (
              <li key={artist}>{artist}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <h2 className="report__traits-title">Die Einschätzung im Einzelnen</h2>

        {TRAIT_ORDER.map((trait) => {
          const { score, confidence, reasoning } = personality[trait]
          const meta = TRAIT_META[trait]

          return (
            <section className="trait" key={trait}>
              <div>
                <h3 className="trait__name">{meta.name}</h3>
                <p className="trait__what">{meta.what}</p>
                <p className="trait__score">
                  <strong>{score.toFixed(2)}</strong> {levelWord(score)}
                </p>
                {testScores && (
                  <p className="trait__what">Dein Test: {testScores[trait].toFixed(2)}</p>
                )}
              </div>

              <div>
                <Scale score={score} testScore={testScores?.[trait]} confidence={confidence} />
                <p className="trait__poles">
                  <span>{meta.low}</span>
                  <span>{meta.high}</span>
                </p>
                <p className="lead measure">
                  <strong>{evidenceSentence(confidence)}</strong> {reasoning}
                </p>
              </div>
            </section>
          )
        })}
      </section>

      {onStartTest && (
        <section className="section">
          <h2>Stimmt das? Mach den Vergleich</h2>
          <div>
            <p className="lead measure">
              Mit einem echten Big-Five-Test siehst du, wie nah die Schätzung aus deiner Musik an
              deiner eigenen Einschätzung liegt. Er ist freiwillig und dauert etwa fünf Minuten.
            </p>
            <button className="btn btn--primary report__test" onClick={onStartTest}>
              Test machen
            </button>
          </div>
        </section>
      )}

      <SourceList sources={sources} mode={mode} />

      <p className="report__restart">
        <button className="btn btn--ghost" onClick={onRestart}>
          Andere Erklärung wählen
        </button>
      </p>
    </article>
  )
}
