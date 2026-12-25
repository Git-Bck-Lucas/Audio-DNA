import { useEffect, useReducer, useState } from 'react'
import { authReducer, initialAuthState } from './state/authMachine'
import { fetchLoginUrl, fetchMe, logout } from './api/client'
import { clearLoginParam, readNotRegistered } from './loginProblem'
import { AdminPage } from './components/AdminPage'
import { Dashboard } from './components/Dashboard'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Landing } from './components/Landing'
import { Notice } from './components/Notice'
import { DEMO_URL } from './content/demo'

function App() {
  const [state, dispatch] = useReducer(authReducer, initialAuthState)
  // Einmal beim Start gelesen und dann gemerkt, weil die URL danach bereinigt wird.
  const [notRegistered] = useState(readNotRegistered)
  const [showAdmin, setShowAdmin] = useState(false)

  useEffect(() => {
    dispatch({ type: 'MOUNT' })
    clearLoginParam()
  }, [])

  useEffect(() => {
    if (state.status !== 'checking') return

    const requestId = state.requestId

    fetchMe()
      .then((me) => {
        if (me) {
          dispatch({
            type: 'ME_OK',
            requestId,
            displayName: me.display_name,
            isAdmin: me.is_admin,
          })
        } else {
          dispatch({ type: 'ME_UNAUTHENTICATED', requestId })
        }
      })
      .catch(() => dispatch({ type: 'ME_NETWORK_ERROR', requestId }))
  }, [state.status, state.requestId])

  async function handleLogin() {
    dispatch({ type: 'LOGIN_CLICKED' })
    const authUrl = await fetchLoginUrl()
    window.location.href = authUrl
  }

  async function handleLogout() {
    dispatch({ type: 'LOGOUT_CLICKED' })
    try {
      await logout()
      dispatch({ type: 'LOGOUT_DONE' })
    } catch {
      dispatch({ type: 'LOGOUT_ERROR' })
    }
  }

  function renderContent() {
    switch (state.status) {
      case 'checking':
        return <Notice text="Lade …" />

      case 'anonymous':
        return <Landing onLogin={handleLogin} notRegistered={notRegistered} />

      case 'redirecting':
        return <Notice text="Weiterleitung zu Spotify …" />

      case 'authenticated':
        if (state.isAdmin && showAdmin) return <AdminPage onBack={() => setShowAdmin(false)} />
        return <Dashboard />

      case 'loggingOut':
        return <Notice text="Wird ausgeloggt …" />

      case 'error':
        return (
          <Notice text={state.message}>
            <button className="btn btn--ghost" onClick={() => dispatch({ type: 'RETRY' })}>
              Erneut versuchen
            </button>
          </Notice>
        )
    }
  }

  function renderNav() {
    if (state.status === 'anonymous') {
      return (
        <nav className="header__nav" aria-label="Hauptnavigation">
          <a href={DEMO_URL}>Demo</a>
          <a href="#anfrage">Zugang anfragen</a>
        </nav>
      )
    }
    if (state.status === 'authenticated') {
      return (
        <div className="header__nav">
          {state.displayName && <span className="header__name">{state.displayName}</span>}
          {state.isAdmin && !showAdmin && (
            <button className="btn btn--text" onClick={() => setShowAdmin(true)}>
              Verwaltung
            </button>
          )}
          <button className="btn btn--text" onClick={handleLogout}>
            Logout
          </button>
        </div>
      )
    }
  }

  return (
    <>
      <Header>{renderNav()}</Header>
      <main>{renderContent()}</main>
      <Footer />
    </>
  )
}

export default App
