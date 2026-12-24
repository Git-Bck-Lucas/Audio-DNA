import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  activateRequest,
  addPerson,
  ConflictError,
  fetchAccessRequests,
  InvalidInputError,
  removeRequest,
  type AccessRequestEntry,
} from '../api/client'
import { Notice } from './Notice'
import './AccessForm.css'
import './AdminPage.css'

// Nur fuer die Anzeige, durchgesetzt wird das Limit in backend/api/v1/admin.py
const SPOTIFY_PLACES = 5
const DASHBOARD_URL = 'https://developer.spotify.com/dashboard'

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; requests: AccessRequestEntry[] }

async function loadState(): Promise<State> {
  try {
    return { status: 'ready', requests: await fetchAccessRequests() }
  } catch {
    return { status: 'failed' }
  }
}

const CONFLICT_MESSAGES: Record<string, string> = {
  no_place_free: 'Alle Plätze sind belegt. Entferne zuerst jemanden.',
  already_known: 'Diese Adresse steht schon in der Liste.',
  wrong_status: 'Das hat sich schon geändert. Hier ist der aktuelle Stand.',
}

function errorMessage(err: unknown): string {
  if (err instanceof ConflictError && CONFLICT_MESSAGES[err.reason]) return CONFLICT_MESSAGES[err.reason]
  if (err instanceof InvalidInputError) return 'Bitte prüfe Name und E-Mail-Adresse.'
  return 'Das hat nicht geklappt. Versuch es nochmal.'
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function dateLine(request: AccessRequestEntry): string {
  if (request.removed_at) return `beendet am ${formatDate(request.removed_at)}`
  if (request.activated_at) return `freigeschaltet am ${formatDate(request.activated_at)}`
  return `angefragt am ${formatDate(request.created_at)}`
}

type ListProps = {
  title: string
  empty: string
  requests: AccessRequestEntry[]
  actions?: (request: AccessRequestEntry) => ReactNode
}

function RequestList({ title, empty, requests, actions }: ListProps) {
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
                <div className="small">{dateLine(request)}</div>
              </div>
              {actions && <div className="admin__actions">{actions(request)}</div>}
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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void loadState().then(setState)
  }, [])

  /** Fuehrt eine Aenderung aus und laedt danach neu, auch nach einem Fehler. So zeigt die
      Seite immer, was wirklich in der Datenbank steht. */
  async function run(action: () => Promise<void>): Promise<boolean> {
    setBusy(true)
    setError(null)
    let ok = true
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err))
      ok = false
    }
    setState(await loadState())
    setBusy(false)
    return ok
  }

  function handleRemove(request: AccessRequestEntry) {
    const question =
      request.status === 'active'
        ? `Hast du ${request.name} im Spotify-Dashboard schon entfernt? Dann wird der Platz hier frei.`
        : `Anfrage von ${request.name} ablehnen?`
    if (window.confirm(question)) void run(() => removeRequest(request.id))
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const ok = await run(() => addPerson(String(data.get('name')), String(data.get('email'))))
    if (ok) form.reset()
  }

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
  const full = active.length >= SPOTIFY_PLACES

  return (
    <main className="admin col appear">
      <button className="btn btn--text" onClick={onBack}>
        Zurück
      </button>
      <h1>Verwaltung</h1>
      <p className="lead">
        {active.length} von {SPOTIFY_PLACES} Plätzen belegt
      </p>
      <p className="small">
        Erst im{' '}
        <a href={DASHBOARD_URL} target="_blank" rel="noopener">
          Spotify-Dashboard
        </a>{' '}
        eintragen oder entfernen, dann hier festhalten.
      </p>

      {error && (
        <p className="admin__error" role="alert">
          {error}
        </p>
      )}

      <RequestList
        title="Freigeschaltet"
        empty="Gerade hat niemand einen Platz."
        requests={active}
        actions={(request) => (
          <button className="btn btn--text" disabled={busy} onClick={() => handleRemove(request)}>
            Entfernt
          </button>
        )}
      />

      <RequestList
        title="Warteschlange"
        empty="Gerade wartet niemand."
        requests={withStatus('open')}
        actions={(request) => (
          <>
            <button
              className="btn btn--text"
              disabled={busy || full}
              title={full ? 'Alle Plätze sind belegt' : undefined}
              onClick={() => void run(() => activateRequest(request.id))}
            >
              Eingetragen
            </button>
            <button className="btn btn--text" disabled={busy} onClick={() => handleRemove(request)}>
              Ablehnen
            </button>
          </>
        )}
      />

      {removed.length > 0 && <RequestList title="Beendet" empty="" requests={removed} />}

      <section className="admin__section">
        <h2 className="label">Person hinzufügen</h2>
        <p className="admin__empty">Für alle, die im Dashboard schon stehen, aber nie angefragt haben.</p>
        <form className="access" onSubmit={handleAdd}>
          <label htmlFor="admin-name">Name</label>
          <input id="admin-name" name="name" maxLength={100} autoComplete="off" required />
          <label htmlFor="admin-email">E-Mail des Spotify-Accounts</label>
          <input id="admin-email" name="email" type="email" maxLength={254} autoComplete="off" required />
          <button className="btn btn--ghost" disabled={busy || full}>
            Hinzufügen
          </button>
        </form>
      </section>
    </main>
  )
}
