import { useEffect } from 'react'
// Unveraendertes Original von developer.spotify.com, schwarz fuer hellen Grund. Mindestens 21px gross.
import spotifyIcon from '../assets/spotify-icon-black.svg'
import { DEMO_TEST_SCORES, DEMO_URL, demoResult } from '../content/demo'
import { MODE_ORDER, MODES } from '../content/modes'
import { AccessForm } from './AccessForm'
import { Disc } from './Disc'
import { TraitOverview } from './TraitOverview'
import './Landing.css'

const EXAMPLE = demoResult('science')

const sentences = (text: string) => text.split(/(?<=\.) /)

// Woertlich aus der Demo-Auswertung: beide Stile ueber dieselbe warme Musik.
const VOICES = {
  science: sentences(demoResult('science').personality.agreeableness.reasoning).slice(2).join(' '),
  lucas: sentences(demoResult('lucas').personality.agreeableness.reasoning).slice(1).join(' '),
}

type Props = {
  onLogin: () => void
  // true, wenn Spotify den letzten Login abgelehnt hat, weil der Account nicht eingetragen ist
  notRegistered: boolean
}

/** Oben die CD als Bild fuer die ganze Idee, direkt darunter, was am Ende herauskommt. */
export function Landing({ onLogin, notRegistered }: Props) {
  // Der Link aus der Demo zeigt auf das Formular. Der Browser springt nicht von selbst hin,
  // weil die Seite beim Laden noch leer ist.
  useEffect(() => {
    // Nach einem abgelehnten Login genauso: Auf dem Handy laege der Hinweis sonst unter dem Rand.
    if (notRegistered || window.location.hash === '#anfrage') {
      document.getElementById('anfrage')?.scrollIntoView()
    }
  }, [notRegistered])

  return (
    <>
      <div className="hero wide">
        <div className="hero__copy">
          <h1>Was deine Musik über dich verrät</h1>
          <p className="hero__lead">
            Audio DNA liest deine Spotify-Historie und schätzt daraus deine Big-Five-Persönlichkeit.
            Jede Aussage belegt mit Forschung aus der Musikpsychologie.
          </p>
          <a className="hero__demo" href={DEMO_URL}>
            Demo ansehen
            <svg viewBox="0 0 44 24" width="44" height="24" aria-hidden="true">
              <path d="M0 12h41M31 2l10 10-10 10" fill="none" stroke="currentColor" strokeWidth="3" />
            </svg>
          </a>
          <button className="hero__login" onClick={onLogin}>
            <img src={spotifyIcon} width={26} height={26} alt="" />
            Login mit Spotify
          </button>

          {notRegistered && (
            <div className="hero__hint alert" id="anfrage">
              <p role="alert">
                <strong>Dein Spotify-Account ist noch nicht freigeschaltet.</strong> Spotify erlaubt
                mir nur wenige Nutzer, deshalb trage ich jeden Account einzeln ein.
              </p>
              <AccessForm />
            </div>
          )}
        </div>
        <Disc />
      </div>

      <section className="example wide" aria-labelledby="example-title">
        <h2 id="example-title">So sieht ein Ergebnis aus</h2>
        <p className="example__who">
          Erfundene Person, {EXAMPLE.analysis_details.artists_analyzed} Artists,{' '}
          {EXAMPLE.diversity.total_genre_count} Genres
        </p>
        <TraitOverview personality={EXAMPLE.personality} testScores={DEMO_TEST_SCORES} />
      </section>

      <section className="voices wide">
        <h2>Du wählst, wer es dir erklärt</h2>
        <p className="voices__note">
          Zum Beispiel beim Merkmal Verträglichkeit. Dieselbe erfundene Person, dieselbe Musik.
        </p>
        <div className="voices__pair">
          {MODE_ORDER.map((mode) => (
            <figure key={mode} data-mode={mode}>
              <blockquote>{VOICES[mode]}</blockquote>
              <figcaption>
                <strong>{MODES[mode].name}</strong>
                {MODES[mode].subtitle}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Nach einem abgelehnten Login steht das Formular schon oben im Hinweis. */}
      {!notRegistered && (
        <section className="request wide" id="anfrage">
          <h2>Willst du deine eigene Analyse sehen?</h2>
          <p className="lead measure">
            Spotify erlaubt mir nur wenige Nutzer, deshalb trage ich jeden Account einzeln ein. Frag
            hier einen Platz an, dann schalte ich dich frei.
          </p>
          <AccessForm />
        </section>
      )}
    </>
  )
}
