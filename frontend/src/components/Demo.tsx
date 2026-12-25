import { useState } from 'react'
import type { Mode } from '../api/client'
import { DEMO_TEST_SCORES, demoResult } from '../content/demo'
import { AnalysisProgress } from './AnalysisProgress'
import { Footer } from './Footer'
import { Header } from './Header'
import { ModeToggle } from './ModeToggle'
import { ResultView } from './ResultView'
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
      <Header sticky>
        <p className="header__note">
          <strong>Demo mit erfundener Person.</strong>{' '}
          <span className="header__more">Die Auswertung hat die App vorab geschrieben.</span>
        </p>
        <nav className="header__nav" aria-label="Demo">
          <a href="/#anfrage">Zugang anfragen</a>
          <a href="/">Beenden</a>
        </nav>
      </Header>

      <main>
        {step.phase === 'mode' && <ModeToggle onSelect={start} />}

        {step.phase === 'loading' && (
          <AnalysisProgress stepMs={STEP_MS} note="In der echten App dauert das etwa 20 Sekunden." />
        )}

        {step.phase === 'test' && (
          <div className="page wide test">
            <h1>Hier kannst du einen echten Big-Five-Test machen</h1>
            <p className="lead measure">
              In der App beantwortest du an dieser Stelle, wenn du magst, 30 kurze Aussagen über dich, bevor du dein
              Ergebnis siehst. So lässt sich vergleichen, wie nah die Schätzung aus der Musik an deiner
              eigenen Einschätzung liegt.
            </p>
            <p className="lead measure">Für die Demo hat unsere Beispielperson den Test schon ausgefüllt.</p>
            <div className="actions test__actions">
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
