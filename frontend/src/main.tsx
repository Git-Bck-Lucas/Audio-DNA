import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/instrument-serif'
import './index.css'
import App from './App.tsx'
import { Demo } from './components/Demo'

// Vor App entschieden, damit die Demo die API gar nicht erst anspricht.
const isDemo = new URLSearchParams(window.location.search).has('demo')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isDemo ? <Demo /> : <App />}
  </StrictMode>,
)
