import './PersonalityTest.css'

type Props = {
  questionCount: number
  onStart: () => void
  onSkip: () => void
}

/** Steht zwischen Analyse und Ergebnis. Wer das Ergebnis schon kennt, antwortet leicht passend dazu. */
export function TestOffer({ questionCount, onStart, onSkip }: Props) {
  return (
    <div className="page wide test">
      <h1>Deine Auswertung ist fertig. Lust auf einen Vergleich?</h1>
      <p className="lead measure">
        Mach vorher einen echten Big-Five-Test, ganz freiwillig: {questionCount} kurze Aussagen, etwa
        fünf Minuten.
        Danach siehst du beides nebeneinander, die Schätzung aus deiner Musik und dein Testergebnis.
      </p>
      <p className="lead measure">
        Wenn du magst, trägst du damit auch deinen Teil zur musikpsychologischen Forschung bei. Das
        entscheidest du erst am Ende des Tests.
      </p>
      <div className="actions test__actions">
        <button className="btn btn--primary" onClick={onStart}>
          Test machen
        </button>
        <button className="btn btn--ghost" onClick={onSkip}>
          Direkt zum Ergebnis
        </button>
      </div>
    </div>
  )
}
