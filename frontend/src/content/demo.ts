import type { AnalysisResult, Mode, PersonalityScores } from '../api/client'
import type { TestScores } from '../testScores'
import data from './demoData.json'

/**
 * Erfundene Person mit echter Auswertung: Die Texte hat die App einmal geschrieben, seitdem
 * liegen sie hier fest. Als Belege stehen nur Quellen drin, die oeffentlich gezeigt werden
 * duerfen: Sust 2023 (CC BY 4.0) und die eigene Zusammenfassung von Schaefer & Mehlhorn 2017.
 */
export function demoResult(mode: Mode): AnalysisResult['result'] {
  const { personality, ...rest } = data
  // TypeScript liest "high" aus der JSON-Datei nur als string.
  return { ...rest, personality: personality[mode] as PersonalityScores }
}

/** Ausgedachtes Testergebnis der Beispielperson. */
export const DEMO_TEST_SCORES: TestScores = {
  openness: 0.79,
  conscientiousness: 0.71,
  extraversion: 0.33,
  agreeableness: 0.63,
  neuroticism: 0.42,
}

/** Echter Link statt Zustand: Der Zurueck-Knopf geht, und die Demo laesst sich verschicken. */
export const DEMO_URL = '/?demo'
