import type { Mode } from '../api/client'
import { MODE_ORDER, MODES } from '../content/modes'
import './ModeToggle.css'

type Props = {
  onSelect: (mode: Mode) => void
}

/**
 * Kein Bild auf diesem Screen: Die Startseite hat die Aufnahme gerade gross gezeigt.
 * Die Erklaerung steht offen da statt hinter einem Infoknopf, sonst wissen Testnutzer
 * nicht, wofuer sie sich entscheiden.
 */
export function ModeToggle({ onSelect }: Props) {
  return (
    <div className="page wide">
      <h1>Wie soll ich dir das erklären?</h1>
      <p className="lead mode-note">Gleiche Analyse, gleiche Daten. Nur die Erklärung ist anders.</p>

      <div className="modes">
        {MODE_ORDER.map((mode) => (
          <button type="button" className="mode" key={mode} onClick={() => onSelect(mode)}>
            <span className="mode__name">
              {MODES[mode].name}
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path
                  d="M4 12h15M13 6l6 6-6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="mode__subtitle">{MODES[mode].subtitle}</span>
            <span className="mode__detail">{MODES[mode].detail}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
