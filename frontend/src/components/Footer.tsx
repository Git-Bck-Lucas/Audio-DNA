import './Footer.css'

export function Footer() {
  return (
    <footer className="footer wide">
      <p>
        Ein Projekt von <a href="https://www.lucas-beck.de">Lucas Beck</a>
      </p>
      <nav aria-label="Fußzeile">
        <a href="https://github.com/Git-Bck-Lucas/Audio-DNA" target="_blank" rel="noopener">
          GitHub
        </a>
        <a href="/impressum.html">Impressum</a>
        <a href="/datenschutz.html">Datenschutz</a>
      </nav>
    </footer>
  )
}
