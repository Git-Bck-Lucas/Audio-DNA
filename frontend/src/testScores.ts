import type { Questionnaire, Trait } from './api/client'
import { TRAIT_ORDER } from './content/traits'

export type TestScores = Record<Trait, number>

/**
 * Auswertung nach dem Schluessel des Fragebogens: umgepolte Fragen spiegeln, pro Merkmal
 * den Mittelwert bilden, dann von 1 bis 5 auf die 0 bis 1 der App umrechnen.
 */
export function scoreAnswers({ items }: Questionnaire, answers: number[]): TestScores {
  const score = (trait: Trait) => {
    const values = items.flatMap((item, index) =>
      item.trait === trait ? [item.reversed ? 6 - answers[index] : answers[index]] : [],
    )
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    return (mean - 1) / 4
  }
  return Object.fromEntries(TRAIT_ORDER.map((trait) => [trait, score(trait)])) as TestScores
}
