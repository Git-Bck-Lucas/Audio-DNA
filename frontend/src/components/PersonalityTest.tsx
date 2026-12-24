import { useState, type FormEvent } from 'react'
import type { Questionnaire } from '../api/client'
import './PersonalityTest.css'

type Props = {
  questionnaire: Questionnaire
  /** Wirft, wenn das Speichern scheitert. */
  onSubmit: (answers: number[], consent: boolean) => Promise<void>
  onCancel: () => void
}

export function PersonalityTest({ questionnaire, onSubmit, onCancel }: Props) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Vollstaendig ist der Bogen hier schon: Die Felder sind required, der Browser springt
    // sonst von selbst zur ersten offenen Frage.
    const data = new FormData(event.currentTarget)
    const answers = questionnaire.items.map((_, index) => Number(data.get(`q${index}`)))
    setBusy(true)
    setFailed(false)
    try {
      await onSubmit(answers, data.get('consent') === 'on')
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <form className="test col appear" onSubmit={handleSubmit}>
      <p className="label">Big-Five-Test</p>
      <h2 className="test__title">Wie siehst du dich selbst?</h2>
      <p className="lead">{questionnaire.intro}</p>

      <div className="test__scale" aria-hidden="true">
        {questionnaire.scale.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>

      {questionnaire.items.map((item, index) => (
        <fieldset className="test__item" key={item.text}>
          <legend>
            <span className="test__num">{index + 1}</span>
            {item.text}
          </legend>
          <div className="test__options">
            {questionnaire.scale.map((label, value) => (
              <label key={label}>
                <input type="radio" name={`q${index}`} value={value + 1} aria-label={label} required />
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <section className="test__consent">
        <h3>Darf ich deine Antworten auswerten?</h3>
        <p>
          Ohne Häkchen bleibt alles in deinem Browser, den Vergleich siehst du trotzdem. Mit Häkchen
          speichere ich deine Antworten zusammen mit den Werten der App und deinem Musikprofil
          (Genres, Artists, Kennzahlen). Damit prüfe ich, wie gut die App schätzt, verbessere sie und
          schreibe vielleicht einen Artikel darüber, ohne deinen Namen.
        </p>
        <p>
          Du kannst das jederzeit unten auf der Seite widerrufen. Endet dein Zugang, lösche ich dein
          Musikprofil. Deine Antworten und die Werte der App bleiben ohne Verbindung zu dir gespeichert
          und lassen sich dann nicht mehr einzeln löschen. Weil nur wenige mitmachen, kann ich nicht
          völlig ausschließen, dass dich jemand daran erkennt.{' '}
          <a href="/datenschutz.html" target="_blank" rel="noopener">
            Mehr zum Datenschutz
          </a>
        </p>
        <label className="test__check">
          <input type="checkbox" name="consent" />
          <span>
            Meine Antworten dürfen für die Auswertung genutzt werden. Ich bin mindestens 18 Jahre alt.
          </span>
        </label>
      </section>

      {failed && (
        <p className="test__error" role="alert">
          Speichern hat nicht geklappt. Versuch es nochmal oder nimm das Häkchen heraus, dann siehst du
          den Vergleich ohne Speichern.
        </p>
      )}

      <div className="test__actions">
        <button className="btn btn--primary" disabled={busy}>
          Auswerten
        </button>
        <button type="button" className="btn btn--ghost" disabled={busy} onClick={onCancel}>
          Abbrechen
        </button>
      </div>
      <p className="small">{questionnaire.source}</p>
    </form>
  )
}
