import { useEffect } from 'react'
import heroLarge from '../assets/hero.webp'
import heroSmall from '../assets/hero-750.webp'
import { AccessForm } from './AccessForm'
import { DEMO_URL, DemoTeaser } from './DemoTeaser'
import './Landing.css'

const STEPS = [
  { n: '01', text: 'Mit Spotify einloggen' },
  { n: '02', text: 'Erklärstil wählen' },
  { n: '03', text: 'Report lesen, mit Quellen' },
]

type Props = {
  onLogin: () => void
  // true, wenn Spotify den letzten Login abgelehnt hat, weil der Account nicht eingetragen ist
  notRegistered: boolean
}

/**
 * Der Hero fuellt die linke Seitenhaelfte ueber die volle Viewport-Hoehe und stoesst
 * an drei Seitenkanten an. Das hat zwei Gruende: ein Bild mit Rand ringsum bleibt eine
 * eingefuegte Kachel, und das Foto ist nur 1086px breit -- ein Full-bleed ueber die
 * ganze Seite muesste es hochskalieren, wodurch das eingebrannte Zitat schmiert. Im
 * hochformatigen Container wird es stattdessen verkleinert und bleibt scharf.
 */
export function Landing({ onLogin, notRegistered }: Props) {
  // Der Link aus der Demo zeigt auf das Formular. Der Browser springt nicht von selbst hin,
  // weil die Seite beim Laden noch leer ist.
  useEffect(() => {
    if (window.location.hash === '#anfrage') document.getElementById('anfrage')?.scrollIntoView()
  }, [])

  return (
    <>
      <div className="wordmark">Audio DNA</div>

      <div className="hero">
        <figure className="hero__fig">
          <img
            src={heroLarge}
            srcSet={`${heroSmall} 750w, ${heroLarge} 1086w`}
            /* Desktop: linke Seitenhaelfte (46vw). Handy: volle Breite. */
            sizes="(max-width: 900px) 100vw, 46vw"
            alt="Sigmund Freud und Lucas nebeneinander in einem Musikstudio"
          />
        </figure>

        <div className="hero__copy appear">
          <p className="label">Persönlichkeitsanalyse aus Spotify-Daten</p>
          <h1>Was deine Musik über dich verrät</h1>
          <p>
            Audio DNA liest deine Spotify-Historie und schätzt daraus deine
            Big-Five-Persönlichkeit. Jede Aussage belegt mit Forschung aus der
            Musikpsychologie.
          </p>
          <div className="hero__actions">
            <button className="btn btn--primary" onClick={onLogin}>
              Login mit Spotify
            </button>
            <a className="btn btn--ghost" href={DEMO_URL}>
              Demo ansehen
            </a>
          </div>
          {notRegistered && (
            <div className="hero__hint">
              <div role="alert">
                <strong>Dein Spotify-Account ist noch nicht freigeschaltet.</strong> Spotify erlaubt
                mir nur wenige Nutzer, deshalb trage ich jeden Account einzeln ein.
              </div>
              <AccessForm />
            </div>
          )}
        </div>
      </div>

      <div className="steps-head wide">
        <p className="label">So läuft es ab</p>
      </div>
      <div className="steps">
        {STEPS.map((step) => (
          <div className="step" key={step.n}>
            <span className="step__n">{step.n}</span>
            <div className="step__t">{step.text}</div>
          </div>
        ))}
      </div>

      <div className="demo">
        <p className="label demo__label">Demo</p>
        <DemoTeaser />
      </div>

      {/* Nach einem abgelehnten Login steht das Formular schon oben im Hinweis. */}
      {!notRegistered && (
        <section className="request" id="anfrage">
          <h2>Willst du deine eigene Analyse sehen?</h2>
          <p>
            Spotify erlaubt mir nur wenige Nutzer, deshalb trage ich jeden Account einzeln ein. Frag
            hier einen Platz an, dann schalte ich dich frei.
          </p>
          <AccessForm />
        </section>
      )}
    </>
  )
}
