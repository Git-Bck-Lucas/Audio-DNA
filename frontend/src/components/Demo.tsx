import { useState } from 'react'
import type { Mode } from '../api/client'
import { DEMO_TEST_SCORES, demoResult } from '../content/demo'
import { AnalysisProgress } from './AnalysisProgress'
import { Footer } from './Footer'
import { ModeToggle } from './ModeToggle'
import { ResultView } from './ResultView'
import './Demo.css'
import './PersonalityTest.css'

// Lang genug, um die Stufen zu lesen. In der echten App dauert es rund 20 Sekunden.
const STEP_MS = 900
const STEPS = 4

type Step =
  | { phase: 'mode' }
  | { phase: 'loading'; mode: Mode }
  | { phase: 'test'; mode: Mode }
  | { phase: 'result'; mode: Mode; withTest: boolean }

/** Der ganze Ablauf mit festen Daten. Kein Login, kein Backend, kein Modell. */
export function Demo() {
  const [step, setStep] = useState<Step>({ phase: 'mode' })

  function go(next: Step) {
    setStep(next)
    window.scrollTo(0, 0)
  }

  function start(mode: Mode) {
    go({ phase: 'loading', mode })
    setTimeout(() => go({ phase: 'test', mode }), STEP_MS * STEPS)
  }

  return (
    <>
      <div className="demo-bar">
        <span>
          <strong>Demo mit erfundener Person.</strong>{' '}
          <span className="demo-bar__more">Die Auswertung hat die App vorab geschrieben.</span>
        </span>
        <span className="demo-bar__links">
          <a href="/#anfrage">Eigene Analyse anfragen</a>
          <a href="/">Beenden</a>
        </span>
      </div>

      <main>
        {step.phase === 'mode' && <ModeToggle onSelect={start} />}

        {step.phase === 'loading' && (
          <AnalysisProgress stepMs={STEP_MS} note="In der echten App dauert das etwa 20 Sekunden." />
        )}

        {step.phase === 'test' && (
          <div className="test col appear">
            <p className="label">Freiwillig</p>
            <h2 className="test__title">Hier kannst du einen echten Big-Five-Test machen</h2>
            <p className="lead">
              In der App beantwortest du an dieser Stelle 30 kurze Aussagen über dich, bevor du dein
              Ergebnis siehst. So lässt sich vergleichen, wie nah die Schätzung aus der Musik an deiner
              eigenen Einschätzung liegt.
            </p>
            <p className="lead">Für die Demo hat unsere Beispielperson den Test schon ausgefüllt.</p>
            <div className="test__actions">
              <button
                className="btn btn--primary"
                onClick={() => go({ phase: 'result', mode: step.mode, withTest: true })}
              >
                Ergebnis mit Vergleich
              </button>
              <button
                className="btn btn--ghost"
                onClick={() => go({ phase: 'result', mode: step.mode, withTest: false })}
              >
                Ergebnis ohne Test
              </button>
            </div>
          </div>
        )}

        {step.phase === 'result' && (
          <ResultView
            result={demoResult(step.mode)}
            mode={step.mode}
            testScores={step.withTest ? DEMO_TEST_SCORES : null}
            onRestart={() => go({ phase: 'mode' })}
          />
        )}
      </main>
      <Footer />
    </>
  )
}
