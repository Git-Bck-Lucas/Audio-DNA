import { useState, type ReactNode } from 'react'
import './Fold.css'

const STORAGE_PREFIX = 'audiodna.fold.'

/**
 * Der Zustand wird pro Browser gemerkt: Abschnitte, die beim ersten Report noetig sind,
 * soll man beim zweiten nicht wieder wegklicken muessen. localStorage kann in privaten
 * Fenstern oder bei blockierten Site-Daten werfen, deshalb ueberall abgesichert.
 */
function readStored(id: string, fallback: boolean): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_PREFIX + id)
    return stored === null ? fallback : stored === 'open'
  } catch {
    return fallback
  }
}

function writeStored(id: string, open: boolean): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + id, open ? 'open' : 'closed')
  } catch {
    // Kein Zustand gemerkt, mehr passiert nicht.
  }
}

type Props = {
  id: string
  label: string
  defaultOpen: boolean
  /** 'section' ist eine ganze Report-Sektion, 'inline' ein Block innerhalb einer. */
  variant?: 'section' | 'inline'
  children: ReactNode
}

export function Fold({ id, label, defaultOpen, variant = 'section', children }: Props) {
  const [open, setOpen] = useState(() => readStored(id, defaultOpen))

  function toggle() {
    const next = !open
    setOpen(next)
    writeStored(id, next)
  }

  const button = (
    <button
      type="button"
      className="btn btn--text"
      aria-expanded={open}
      aria-label={`${label}: ${open ? 'einklappen' : 'ausklappen'}`}
      onClick={toggle}
    >
      {open ? 'Einklappen' : 'Ausklappen'}
    </button>
  )

  if (variant === 'inline') {
    return (
      <div className="fold">
        <div className="fold__head">
          <h3>{label}</h3>
          {button}
        </div>
        {open && children}
      </div>
    )
  }

  return (
    <section className="section">
      <div>
        <h2>{label}</h2>
        <p className="fold__toggle">{button}</p>
      </div>
      {open && <div>{children}</div>}
    </section>
  )
}
