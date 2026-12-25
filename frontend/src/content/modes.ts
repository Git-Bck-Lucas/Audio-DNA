import type { Mode } from '../api/client'

type ModeInfo = {
  name: string
  subtitle: string
  detail: string
}

export const MODE_ORDER: Mode[] = ['science', 'lucas']

export const MODES: Record<Mode, ModeInfo> = {
  science: {
    name: 'Literaturbasierte Analyse',
    subtitle: 'Mit Belegen aus der Musikpsychologie, sachlich formuliert',
    detail:
      'Jede Einschätzung wird gegen Fachliteratur geprüft und nennt die Arbeit, auf der sie beruht. ' +
      'Nüchterner Ton, dafür nachvollziehbar. Wo die Forschung nichts hergibt, bleibt der Wert neutral.',
  },
  lucas: {
    name: 'Lucas-Analyse',
    subtitle: 'In meinen Worten, ohne Fachbegriffe',
    detail:
      'Ich bin Lucas und habe diese App gebaut. Hier erzähle ich dir, was mir an deinen Daten auffällt, ' +
      'so wie ich es einem Freund erzählen würde. Mit mehr Bauchgefühl, klar als Vermutung markiert.',
  },
}
