import './PersonalityTest.css'

type Props = {
  questionCount: number
  onStart: () => void
  onSkip: () => void
}

/** Steht zwischen Analyse und Ergebnis. Wer das Ergebnis schon kennt, antwortet leicht passend dazu. */
export function TestOffer({ questionCount, onStart, onSkip }: Props) {
  return (
    <div className="test col appear">
      <p className="label">Freiwillig</p>
      <h2 className="test__title">Deine Auswertung ist fertig. Lust auf einen Vergleich?</h2>
      <p className="lead">
        Mach vorher einen echten Big-Five-Test: {questionCount} kurze Aussagen, etwa fünf Minuten.
        Danach siehst du beides nebeneinander, die Schätzung aus deiner Musik und dein Testergebnis.
      </p>
      <p className="lead">
        Wenn du magst, trägst du damit auch deinen Teil zur musikpsychologischen Forschung bei. Das
        entscheidest du erst am Ende des Tests.
      </p>
      <div className="test__actions">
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
