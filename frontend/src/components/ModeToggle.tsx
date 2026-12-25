import type { Mode } from '../api/client'
import { MODE_ORDER, MODES } from '../content/modes'
import './ModeToggle.css'

type Props = {
  onSelect: (mode: Mode) => void
}

/**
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
            </span>
            <span>
              <span className="mode__subtitle">{MODES[mode].subtitle}</span>
              <span className="mode__detail">{MODES[mode].detail}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
