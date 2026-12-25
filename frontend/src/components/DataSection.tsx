// Unveraendertes Original von developer.spotify.com. Wo Kuenstlernamen aus Spotify stehen,
// verlangt Spotify sein Logo, mindestens 70px breit.
import spotifyLogo from '../assets/spotify-logo-black.svg'
import type { AnalysisResult } from '../api/client'
import './DataSection.css'

type Props = {
  details: AnalysisResult['result']['analysis_details']
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Der Weg zum Ergebnis in drei Schritten: Artists, daraus Genres, daraus die Werte. */
export function DataSection({ details }: Props) {
  // Das Backend liefert die Genres ohne feste Reihenfolge.
  const genres = [...details.genres_found].sort((a, b) => a.localeCompare(b))

  return (
    <section className="section">
      <h2>Was in deinen Daten steht</h2>

      <div className="data">
        <div>
          <div className="data__head">
            <h3>{count(details.artists_analyzed, 'Artist', 'Artists')}</h3>
            <img src={spotifyLogo} width={104} height={28} alt="Spotify" />
          </div>
          <p className="lead measure">
            Deine meistgehörten der letzten sechs Monate. Mit ihnen fängt alles an.
          </p>
          <ul className="data__artists">
            {details.top_artists.map((artist) => (
              <li key={artist}>{artist}</li>
            ))}
          </ul>
        </div>

        <div>
          <h3>{count(genres.length, 'Genre', 'Genres')}</h3>
          <p className="lead measure">
            Spotify ordnet deinen Artists Genres zu. Zusammen zeigen sie, wie breit dein Geschmack ist.
          </p>
          <p className="data__genres">{genres.join(', ')}</p>
        </div>

        <div>
          <h3>So wird daraus dein Ergebnis</h3>
          <div className="lead measure">
            <p>
              Viele verschiedene Genres sprechen eher für Offenheit. Ob deine Musik rhythmisch
              und energiegeladen ist, gibt einen schwächeren Hinweis auf Extraversion.
            </p>
            <p>
              Außerdem fließen ein: Länge und Alter deiner liebsten Songs, wie viele davon explizite
              Texte haben, wie bekannt deine Artists sind und wie oft du zuletzt gehört und
              wiederholt hast. Ein KI-Sprachmodell gleicht das mit den Studien ab, die unten stehen,
              und schreibt daraus die Einschätzung.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
