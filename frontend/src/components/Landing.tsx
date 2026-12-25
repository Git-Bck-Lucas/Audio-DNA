import { useEffect } from 'react'
import photoLarge from '../assets/hero.webp'
import photoSmall from '../assets/hero-750.webp'
import { DEMO_TEST_SCORES, DEMO_URL, demoResult } from '../content/demo'
import { MODE_ORDER, MODES } from '../content/modes'
import { AccessForm } from './AccessForm'
import { TraitOverview } from './TraitOverview'
import './Landing.css'

const STEPS = [
  {
    title: 'Mit Spotify einloggen',
    text: 'Audio DNA liest deine meistgehörten Artists und Songs und was zuletzt bei dir lief.',
  },
  {
    title: 'Erklärstil wählen',
    text: 'Sachlich mit Belegen oder locker in meinen Worten.',
  },
  {
    title: 'Report lesen',
    text: 'Fünf Merkmale, jedes mit dem Hinweis, wie viel die Forschung dazu hergibt. Die Quellen stehen dabei.',
  },
]

const EXAMPLE = demoResult('science')

type Props = {
  onLogin: () => void
  // true, wenn Spotify den letzten Login abgelehnt hat, weil der Account nicht eingetragen ist
  notRegistered: boolean
}

/** Das Ergebnis steht zuerst: Wer die Seite oeffnet, soll sofort sehen, was am Ende herauskommt. */
export function Landing({ onLogin, notRegistered }: Props) {
  // Der Link aus der Demo zeigt auf das Formular. Der Browser springt nicht von selbst hin,
  // weil die Seite beim Laden noch leer ist.
  useEffect(() => {
    if (window.location.hash === '#anfrage') document.getElementById('anfrage')?.scrollIntoView()
  }, [])

  return (
    <>
      <div className="hero wide">
        <h1>Was deine Musik über dich verrät</h1>
        <p className="hero__lead">
          Audio DNA liest deine Spotify-Historie und schätzt daraus deine Big-Five-Persönlichkeit.
          Jede Aussage belegt mit Forschung aus der Musikpsychologie.
        </p>
        <div className="actions">
          <a className="btn btn--primary" href={DEMO_URL}>
            Demo ansehen
          </a>
          <button className="btn btn--ghost" onClick={onLogin}>
            Login mit Spotify
          </button>
        </div>

        {notRegistered && (
          <div className="hero__hint alert" id="anfrage">
            <p role="alert">
              <strong>Dein Spotify-Account ist noch nicht freigeschaltet.</strong> Spotify erlaubt mir
              nur wenige Nutzer, deshalb trage ich jeden Account einzeln ein.
            </p>
            <AccessForm />
          </div>
        )}
      </div>

      <div className="wide">
        <section className="example" aria-labelledby="example-title">
          <div className="example__head">
            <h2 id="example-title">So sieht ein Ergebnis aus</h2>
            <p className="small">
              Erfundene Person, {EXAMPLE.analysis_details.artists_analyzed} Artists,{' '}
              {EXAMPLE.diversity.total_genre_count} Genres
            </p>
          </div>
          <TraitOverview personality={EXAMPLE.personality} testScores={DEMO_TEST_SCORES} />
        </section>
      </div>

      <section className="styles wide">
        <img
          src={photoLarge}
          srcSet={`${photoSmall} 750w, ${photoLarge} 1086w`}
          sizes="(max-width: 900px) 100vw, 470px"
          width={1086}
          height={1086}
          loading="lazy"
          alt="Sigmund Freud und Lucas nebeneinander in einem Musikstudio"
        />
        <div>
          <h2>Du wählst, wer es dir erklärt</h2>
          <p className="lead styles__lead">
            Gleiche Analyse, gleiche Daten. Nur die Erklärung ist anders.
          </p>
          {MODE_ORDER.map((mode) => (
            <div className="styles__item" key={mode}>
              <h3>{MODES[mode].name}</h3>
              <p className="lead measure">{MODES[mode].detail}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="wide">
        <section className="section">
          <h2>So läuft es ab</h2>
          <ol className="steps">
            {STEPS.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p className="lead">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Nach einem abgelehnten Login steht das Formular schon oben im Hinweis. */}
        {!notRegistered && (
          <section className="section" id="anfrage">
            <h2>Willst du deine eigene Analyse sehen?</h2>
            <div>
              <p className="lead measure">
                Spotify erlaubt mir nur wenige Nutzer, deshalb trage ich jeden Account einzeln ein.
                Frag hier einen Platz an, dann schalte ich dich frei.
              </p>
              <AccessForm />
            </div>
          </section>
        )}
      </div>
    </>
  )
}
