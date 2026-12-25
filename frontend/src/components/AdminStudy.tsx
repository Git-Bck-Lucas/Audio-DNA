import { useEffect, useState } from 'react'
import { fetchStudy, fetchStudyEntries, type Questionnaire, type StudyEntry } from '../api/client'
import { TRAIT_META, TRAIT_ORDER } from '../content/traits'
import { scoreAnswers } from '../testScores'

/** Ist der Bogen inzwischen ein anderer, passen alte Antworten nicht mehr zum Schluessel. */
function testScoresOf(entry: StudyEntry, questionnaire: Questionnaire | null) {
  return questionnaire?.name === entry.instrument ? scoreAnswers(questionnaire, entry.answers) : null
}

function Entry({ entry, questionnaire }: { entry: StudyEntry; questionnaire: Questionnaire | null }) {
  const test = testScoresOf(entry, questionnaire)
  const { music } = entry

  return (
    <details className="admin__study">
      <summary>
        Teilnahme {entry.id}
        <span className="small">
          {' '}
          {entry.mode === 'lucas' ? 'Lucas-Modus' : 'Literatur-Modus'},{' '}
          {entry.before_result ? 'Test vor dem Ergebnis' : 'Test nach einem Ergebnis'}
        </span>
      </summary>
      <table>
        <thead>
          <tr>
            <th>Merkmal</th>
            <th>App</th>
            <th>Test</th>
            <th>App minus Test</th>
          </tr>
        </thead>
        <tbody>
          {TRAIT_ORDER.map((trait) => (
            <tr key={trait}>
              <th>{TRAIT_META[trait].name}</th>
              <td>{entry.app_scores[trait].toFixed(2)}</td>
              <td>{test ? test[trait].toFixed(2) : '?'}</td>
              <td>{test ? (entry.app_scores[trait] - test[trait]).toFixed(2) : '?'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {music ? (
        <>
          <p>
            <strong>Genres:</strong> {music.analysis_details.genres_found.join(', ')}
          </p>
          <p>
            <strong>Artists:</strong> {music.analysis_details.top_artists.join(', ')}
          </p>
          <p>
            <strong>Kennzahlen:</strong> {music.diversity.genre_clusters} Stilwelten, Entropie{' '}
            {music.diversity.shannon_entropy}, Songlänge {music.content_features.average_song_length_min}{' '}
            min, Songalter {music.content_features.average_song_age} Jahre, Explicit-Anteil{' '}
            {music.content_features.explicit_ratio}, Wiederholungen {music.recently_played.repeat_ratio}
          </p>
        </>
      ) : (
        <p>Zugang beendet, das Musikprofil ist gelöscht.</p>
      )}
      <p className="small">
        {entry.model ?? 'Modell unbekannt'}, Prompt {entry.prompt_version ?? 'unbekannt'}
      </p>
    </details>
  )
}

/** Test neben App-Werten und Musikprofil. Grundlage, um den Prompt zu verbessern. */
export function AdminStudy() {
  const [data, setData] = useState<{ entries: StudyEntry[]; questionnaire: Questionnaire | null }>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    Promise.all([fetchStudyEntries(), fetchStudy()])
      .then(([entries, { questionnaire }]) => setData({ entries, questionnaire }))
      .catch(() => setFailed(true))
  }, [])

  return (
    <section className="admin__section">
      <h2 className="label">Big-Five-Test</h2>
      {failed && <p className="admin__empty">Die Teilnahmen konnten nicht geladen werden.</p>}
      {data?.questionnaire === null && (
        <p className="admin__empty">Auf diesem Server liegt kein Fragebogen, der Test ist aus.</p>
      )}
      {data?.entries.length === 0 && <p className="admin__empty">Noch hat niemand Antworten freigegeben.</p>}
      {data?.entries.map((entry) => (
        <Entry key={entry.id} entry={entry} questionnaire={data.questionnaire} />
      ))}
    </section>
  )
}
