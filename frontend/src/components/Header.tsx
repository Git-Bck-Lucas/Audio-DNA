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
          Audio DNA
        </a>
        {children}
      </div>
    </header>
  )
}
