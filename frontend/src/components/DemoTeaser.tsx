import thumbnail from '../assets/hero-band.webp'
import './DemoTeaser.css'

/** Echter Link statt Zustand: Der Zurueck-Knopf geht, und die Demo laesst sich verschicken. */
export const DEMO_URL = '/?demo'

export function DemoTeaser() {
  return (
    <a className="teaser" href={DEMO_URL}>
      <img src={thumbnail} alt="" />
      <span className="teaser__center" aria-hidden="true">
        <span className="teaser__arrow">→</span>
      </span>
      <span className="teaser__cap">Demo ausprobieren · mit Beispieldaten, ohne Login</span>
    </a>
  )
}
