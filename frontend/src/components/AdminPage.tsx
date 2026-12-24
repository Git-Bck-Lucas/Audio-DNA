import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  activateRequest,
  addPerson,
  ConflictError,
  deleteRequest,
  fetchAccessRequests,
  fetchUnlinkedLogins,
  InvalidInputError,
  linkLogin,
  removeRequest,
  type AccessRequestEntry,
  type UnlinkedLogin,
} from '../api/client'
import { AdminStudy } from './AdminStudy'
import { Notice } from './Notice'
import './AccessForm.css'
import './AdminPage.css'

// Nur fuer die Anzeige, durchgesetzt wird das Limit in backend/api/v1/admin.py
const SPOTIFY_PLACES = 5
const DASHBOARD_URL = 'https://developer.spotify.com/dashboard'

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; requests: AccessRequestEntry[]; logins: UnlinkedLogin[]; loadedAt: number }

async function loadState(): Promise<State> {
  try {
    const [requests, logins] = await Promise.all([fetchAccessRequests(), fetchUnlinkedLogins()])
    return { status: 'ready', requests, logins, loadedAt: Date.now() }
  } catch {
    return { status: 'failed' }
  }
}

const CONFLICT_MESSAGES: Record<string, string> = {
  no_place_free: 'Alle Plätze sind belegt. Entferne zuerst jemanden.',
  already_known: 'Diese Adresse steht schon in der Liste.',
  login_not_available: 'Dieser Login gehört schon zu jemand anderem.',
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
  details?: (request: AccessRequestEntry) => ReactNode
  actions?: (request: AccessRequestEntry) => ReactNode
}

function RequestList({ title, empty, requests, details, actions }: ListProps) {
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
                {details?.(request)}
              </div>
              {actions && <div className="admin__actions">{actions(request)}</div>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

type UsageProps = {
  request: AccessRequestEntry
  logins: UnlinkedLogin[]
  busy: boolean
  onLink: (userId: number | null) => void
}

/** Hat die Person ihren Platz schon genutzt? Das wissen wir erst, wenn der Login zugeordnet ist. */
function Usage({ request, logins, busy, onLink }: UsageProps) {
  if (request.linked) {
    return (
      <div className="small">
        {request.first_analysis_at
          ? `erste Analyse am ${formatDate(request.first_analysis_at)}`
          : 'seit der Freischaltung keine Analyse'}
        {' · '}
        <button className="btn btn--text admin__unlink" disabled={busy} onClick={() => onLink(null)}>
          Zuordnung lösen
        </button>
      </div>
    )
  }
  if (logins.length === 0) return <div className="small">noch kein Login zugeordnet</div>
  return (
    <select
      className="admin__select"
      aria-label={`Login von ${request.name} zuordnen`}
      value=""
      disabled={busy}
      onChange={(event) => onLink(Number(event.target.value))}
    >
      <option value="" disabled>
        Login zuordnen …
      </option>
      {logins.map((login) => (
        <option key={login.user_id} value={login.user_id}>
          {login.display_name ?? 'Name unbekannt'}, erster Login am {formatDate(login.first_login_at)}
        </option>
      ))}
    </select>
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
  async function run(action: () => Promise<AccessRequestEntry | void>): Promise<boolean> {
    setBusy(true)
    setError(null)
    let ok = true
    try {
      const changed = await action()
      if (changed?.mail_sent === false) {
        setError(`Gespeichert, aber die Mail an ${changed.name} ging nicht raus. Schreib bitte selbst.`)
      }
    } catch (err) {
      setError(errorMessage(err))
      ok = false
    }
    setState(await loadState())
    setBusy(false)
    return ok
  }

  function handleActivate(request: AccessRequestEntry) {
    const question = `Hast du ${request.name} im Spotify-Dashboard schon eingetragen? Dann geht jetzt eine Mail an ${request.email}.`
    if (window.confirm(question)) void run(() => activateRequest(request.id))
  }

  function handleRemove(request: AccessRequestEntry) {
    const tokens = request.linked
      ? 'Spotify-Tokens, Analysen und Musikprofil werden gelöscht. Freigegebene Testantworten bleiben ohne Verbindung zur Person.'
      : 'Achtung: Der Login ist nicht zugeordnet, deshalb bleiben Spotify-Tokens und Analysen gespeichert.'
    const question =
      request.status === 'active'
        ? `Hast du ${request.name} im Spotify-Dashboard schon entfernt? Dann wird der Platz hier frei, und es geht eine Mail an ${request.email}. ${tokens}`
        : `Anfrage von ${request.name} ablehnen?`
    if (window.confirm(question)) void run(() => removeRequest(request.id))
  }

  function handleDelete(request: AccessRequestEntry) {
    const question = `Name und Mailadresse von ${request.name} jetzt endgültig löschen? Sonst passiert das automatisch nach Ablauf der Frist.`
    if (window.confirm(question)) void run(() => deleteRequest(request.id))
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
  const waiting = withStatus('open')
  const removed = withStatus('removed')
  const full = active.length >= SPOTIFY_PLACES
  // Getauscht wird nur, wenn der Platz auch gebraucht wird.
  const isReplaceable = (request: AccessRequestEntry) =>
    waiting.length > 0 &&
    request.replaceable_from !== null &&
    Date.parse(request.replaceable_from) <= state.loadedAt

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
        details={(request) => (
          <Usage
            request={request}
            logins={state.logins}
            busy={busy}
            onLink={(userId) => void run(() => linkLogin(request.id, userId))}
          />
        )}
        actions={(request) => (
          <>
            {isReplaceable(request) && <span className="chip">ersetzbar</span>}
            <button className="btn btn--text" disabled={busy} onClick={() => handleRemove(request)}>
              Entfernt
            </button>
          </>
        )}
      />

      <RequestList
        title="Warteschlange"
        empty="Gerade wartet niemand."
        requests={waiting}
        actions={(request) => (
          <>
            <button
              className="btn btn--text"
              disabled={busy || full}
              title={full ? 'Alle Plätze sind belegt' : undefined}
              onClick={() => handleActivate(request)}
            >
              Eingetragen
            </button>
            <button className="btn btn--text" disabled={busy} onClick={() => handleRemove(request)}>
              Ablehnen
            </button>
          </>
        )}
      />

      {removed.length > 0 && (
        <RequestList
          title="Beendet"
          empty=""
          requests={removed}
          actions={(request) => (
            <button className="btn btn--text" disabled={busy} onClick={() => handleDelete(request)}>
              Jetzt löschen
            </button>
          )}
        />
      )}

      <AdminStudy />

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
