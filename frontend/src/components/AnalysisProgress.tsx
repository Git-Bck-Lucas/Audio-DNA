import { useEffect, useState } from 'react'
import { Disc } from './Disc'
import './AnalysisProgress.css'

const STEPS = [
  'Hole deine meistgehörten Artists',
  'Ordne sie Genres und Stilwelten zu',
  'Suche passende Stellen in der Fachliteratur',
  'Schreibe deine Auswertung',
]

const STEP_MS = 5000

function Check() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

type Props = {
  /** Die Demo laeuft schneller durch. */
  stepMs?: number
  note?: string
}

/**
 * Der Analyse-Call ist synchron und meldet keinen Fortschritt, die Stufen laufen also
 * rein zeitgesteuert. Deshalb bewusst keine Prozentzahl: die waere gelogen. Die letzte
 * Stufe bleibt stehen, bis die Antwort da ist -- lieber zu lange auf "Schreibe deine
 * Auswertung" als eine Anzeige, die vor dem Ergebnis fertig ist.
 */
export function AnalysisProgress({
  stepMs = STEP_MS,
  note = 'Dauert etwa 20 Sekunden. Die Schritte zeigen, was gerade grob passiert.',
}: Props) {
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (active >= STEPS.length - 1) return

    const timer = setTimeout(() => setActive((step) => step + 1), stepMs)
    return () => clearTimeout(timer)
  }, [active, stepMs])

  return (
    <div className="page wide load-page">
      <div>
        <h1>Ich lese deine Musik</h1>

        <ol className="load">
          {STEPS.map((step, index) => (
            <li key={step} data-state={index < active ? 'done' : index === active ? 'active' : 'todo'}>
              <span className="load__mark">{index < active && <Check />}</span>
              {step}
            </li>
          ))}
        </ol>

        <p className="small">{note}</p>
      </div>
      <Disc />
    </div>
  )
}
