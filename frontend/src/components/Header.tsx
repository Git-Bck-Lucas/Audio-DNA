import type { ReactNode } from 'react'
import './Header.css'

type Props = {
  /** Bleibt beim Scrollen stehen. Nur in der Demo, damit niemand die Beispieldaten fuer echte haelt. */
  sticky?: boolean
  /** Links und Knoepfe rechts, je nach Screen. */
  children?: ReactNode
}

export function Header({ sticky = false, children }: Props) {
  return (
    <header className={sticky ? 'header header--sticky' : 'header'}>
      <div className="header__in wide">
        <a className="header__brand" href="/">
          {/* Die Merkmal-Skala als Zeichen, wie im Favicon. */}
          <svg viewBox="0 0 30 12" width="30" height="12" aria-hidden="true">
            <path d="M1 6h28" stroke="var(--line-control)" strokeWidth="2" strokeLinecap="round" />
            <circle cx="21" cy="6" r="5" fill="var(--accent)" />
          </svg>
          Audio DNA
        </a>
        {children}
      </div>
    </header>
  )
}
