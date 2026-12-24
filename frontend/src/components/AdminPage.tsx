import { useEffect, useState } from 'react'
import { fetchAccessRequests, type AccessRequestEntry } from '../api/client'
import { Notice } from './Notice'
import './AdminPage.css'

// So viele Nutzer erlaubt Spotify im Development Mode. Der Besitzer der App zaehlt nicht mit.
const SPOTIFY_PLACES = 5

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; requests: AccessRequestEntry[] }

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

type ListProps = {
  title: string
  empty: string
  requests: AccessRequestEntry[]
}

function RequestList({ title, empty, requests }: ListProps) {
  return (
    <section className="admin__section">
      <h2 className="label">{title}</h2>
      {requests.length === 0 ? (
        <p className="admin__empty">{empty}</p>
      ) : (
        <ol className="admin__list">
          {requests.map((request) => (
            <li key={request.id} className="admin__row">
              <div>
                <div>{request.name}</div>
                <div className="admin__email">{request.email}</div>
              </div>
              <div className="small">angefragt am {formatDate(request.created_at)}</div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

type Props = {
  onBack: () => void
}

/** Wer wartet, wer hat gerade einen Platz? Nur fuer den Admin, das prueft das Backend. */
export function AdminPage({ onBack }: Props) {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    fetchAccessRequests()
      .then((requests) => setState({ status: 'ready', requests }))
      .catch(() => setState({ status: 'failed' }))
  }, [])

  if (state.status === 'loading') return <Notice text="Lade …" />

  if (state.status === 'failed') {
    return (
      <Notice text="Die Verwaltung konnte nicht geladen werden.">
        <button className="btn btn--ghost" onClick={onBack}>
          Zurück
        </button>
      </Notice>
    )
  }

  const withStatus = (status: AccessRequestEntry['status']) =>
    state.requests.filter((request) => request.status === status)
  const active = withStatus('active')
  const removed = withStatus('removed')

  return (
    <main className="admin col appear">
      <button className="btn btn--text" onClick={onBack}>
        Zurück
      </button>
      <h1>Verwaltung</h1>
      <p className="lead">
        {active.length} von {SPOTIFY_PLACES} Plätzen belegt
      </p>

      <RequestList title="Freigeschaltet" empty="Gerade hat niemand einen Platz." requests={active} />
      <RequestList title="Warteschlange" empty="Gerade wartet niemand." requests={withStatus('open')} />
      {removed.length > 0 && <RequestList title="Beendet" empty="" requests={removed} />}
    </main>
  )
}
