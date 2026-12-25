import { useId, useState, type FormEvent } from 'react'
import { InvalidInputError, RateLimitError, requestAccess } from '../api/client'
import './AccessForm.css'

type State =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'sent' }
  | { status: 'failed'; message: string }

function errorMessage(err: unknown): string {
  if (err instanceof RateLimitError) {
    const minutes = err.retryAfterSeconds ? Math.ceil(err.retryAfterSeconds / 60) : null
    return minutes
      ? `Das waren zu viele Anfragen. Versuch es in ${minutes} Min. nochmal.`
      : 'Das waren zu viele Anfragen. Versuch es später nochmal.'
  }
  if (err instanceof InvalidInputError) return 'Bitte prüfe deinen Namen und deine E-Mail-Adresse.'
  return 'Das hat gerade nicht geklappt. Versuch es später nochmal.'
}

/** Anfrage auf einen der wenigen Plaetze im Spotify Development Mode. */
export function AccessForm() {
  const [state, setState] = useState<State>({ status: 'idle' })
  const id = useId()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Ohne das laedt der Browser die Seite neu, statt unseren Code machen zu lassen.
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setState({ status: 'sending' })
    try {
      await requestAccess({
        name: String(data.get('name')),
        email: String(data.get('email')),
        website: String(data.get('website')),
      })
      setState({ status: 'sent' })
    } catch (err) {
      setState({ status: 'failed', message: errorMessage(err) })
    }
  }

  if (state.status === 'sent') {
    return (
      <p className="access__done alert" role="status">
        <strong>Danke, deine Anfrage ist da.</strong> Ich trage dich von Hand ein und melde mich per
        Mail. Sind alle Plätze belegt, kommst du auf die Warteliste.
      </p>
    )
  }

  return (
    <form className="access" onSubmit={handleSubmit}>
      <label htmlFor={`${id}-name`}>Name</label>
      <input id={`${id}-name`} name="name" autoComplete="name" maxLength={100} required />

      <label htmlFor={`${id}-email`}>E-Mail deines Spotify-Accounts</label>
      <input
        id={`${id}-email`}
        name="email"
        type="email"
        autoComplete="email"
        maxLength={254}
        required
      />

      {/* Fangfeld fuer Bots, siehe AccessRequestIn im Backend. Fuer Menschen nicht zu
          sehen, nicht per Tab erreichbar und fuer Screenreader ausgeblendet. */}
      <div className="access__trap" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>

      {state.status === 'failed' && (
        <p className="access__error alert" role="alert">
          {state.message}
        </p>
      )}

      <button className="btn btn--primary" disabled={state.status === 'sending'}>
        {state.status === 'sending' ? 'Wird gesendet …' : 'Zugang anfragen'}
      </button>

      <p className="small">
        Ich nutze die Angaben nur, um dich freizuschalten. Mehr dazu in der{' '}
        <a href="/datenschutz.html">Datenschutzerklärung</a>.
      </p>
    </form>
  )
}
