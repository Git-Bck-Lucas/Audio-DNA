import { useEffect, useState } from 'react'
import {
  fetchAnalysis,
  fetchStudy,
  RateLimitError,
  saveStudyResponse,
  withdrawStudyResponse,
  type AnalysisResult,
  type Mode,
  type Questionnaire,
} from '../api/client'
import { scoreAnswers, type TestScores } from '../testScores'
import { AnalysisProgress } from './AnalysisProgress'
import { ModeToggle } from './ModeToggle'
import { Notice } from './Notice'
import { PersonalityTest } from './PersonalityTest'
import { ResultView } from './ResultView'
import { TestOffer } from './TestOffer'

type AnalysisFlowState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  // Analyse fertig, aber noch nicht gezeigt: erst den Test anbieten
  | { phase: 'offer'; result: AnalysisResult; mode: Mode }
  | { phase: 'test'; result: AnalysisResult; mode: Mode; beforeResult: boolean }
  | { phase: 'success'; result: AnalysisResult; mode: Mode }
  | { phase: 'error'; message: string }

type Props = {
  onLogout: () => void
  displayName: string | null
  // Nur beim Admin gesetzt
  onOpenAdmin?: () => void
}

export function Dashboard({ onLogout, displayName, onOpenAdmin }: Props) {
  const [flow, setFlow] = useState<AnalysisFlowState>({ phase: 'idle' })
  const [questionnaire, setQuestionnaire] = useState<Questionnaire | null>(null)
  const [testScores, setTestScores] = useState<TestScores | null>(null)
  // Liegen Antworten auf dem Server? Ohne Zustimmung stehen sie nur hier im Browser.
  const [answersSaved, setAnswersSaved] = useState(false)
  // Wer das Angebot ablehnt, wird nicht bei jeder Analyse wieder gefragt.
  const [offerDeclined, setOfferDeclined] = useState(false)

  useEffect(() => {
    fetchStudy()
      .then((study) => {
        setQuestionnaire(study.questionnaire)
        if (study.questionnaire && study.answers) {
          setTestScores(scoreAnswers(study.questionnaire, study.answers))
        }
        setAnswersSaved(study.answers !== null)
      })
      // Der Test ist ein Zusatz. Klappt das Laden nicht, geht die Analyse trotzdem.
      .catch(() => {})
  }, [])

  async function handleModeSelect(mode: Mode) {
    setFlow({ phase: 'loading' })
    try {
      const result = await fetchAnalysis(mode)
      const offerTest = questionnaire !== null && testScores === null && !offerDeclined
      setFlow({ phase: offerTest ? 'offer' : 'success', result, mode })
    } catch (err) {
      if (err instanceof RateLimitError) {
        const minutes = err.retryAfterSeconds ? Math.ceil(err.retryAfterSeconds / 60) : null
        setFlow({
          phase: 'error',
          message: minutes
            ? `Rate Limit erreicht. Versuch's in ${minutes} Minuten wieder.`
            : "Rate Limit erreicht. Versuch's später wieder.",
        })
      } else {
        setFlow({ phase: 'error', message: 'Analyse fehlgeschlagen. Versuch es später erneut.' })
      }
    }
  }

  async function handleTestSubmit(answers: number[], consent: boolean) {
    if (flow.phase !== 'test' || questionnaire === null) return
    if (consent) {
      await saveStudyResponse(flow.result.id, answers, flow.beforeResult)
      setAnswersSaved(true)
    }
    setTestScores(scoreAnswers(questionnaire, answers))
    setFlow({ phase: 'success', result: flow.result, mode: flow.mode })
    window.scrollTo(0, 0)
  }

  async function handleWithdraw() {
    if (!window.confirm('Deine gespeicherten Testantworten jetzt löschen?')) return
    try {
      await withdrawStudyResponse()
      setAnswersSaved(false)
      setTestScores(null)
    } catch {
      window.alert('Löschen hat nicht geklappt. Versuch es nochmal.')
    }
  }

  return (
    <main>
      {flow.phase === 'idle' && <ModeToggle onSelect={handleModeSelect} />}

      {flow.phase === 'loading' && <AnalysisProgress />}

      {flow.phase === 'error' && (
        <Notice text={flow.message}>
          <button className="btn btn--ghost" onClick={() => setFlow({ phase: 'idle' })}>
            Erneut versuchen
          </button>
        </Notice>
      )}

      {flow.phase === 'offer' && questionnaire && (
        <TestOffer
          questionCount={questionnaire.items.length}
          onStart={() => setFlow({ ...flow, phase: 'test', beforeResult: true })}
          onSkip={() => {
            setOfferDeclined(true)
            setFlow({ ...flow, phase: 'success' })
          }}
        />
      )}

      {flow.phase === 'test' && questionnaire && (
        <PersonalityTest
          questionnaire={questionnaire}
          onSubmit={handleTestSubmit}
          onCancel={() => {
            setOfferDeclined(true)
            setFlow({ phase: 'success', result: flow.result, mode: flow.mode })
          }}
        />
      )}

      {flow.phase === 'success' && (
        <ResultView
          result={flow.result.result}
          mode={flow.mode}
          testScores={testScores}
          onStartTest={
            questionnaire && !testScores
              ? () => {
                  setFlow({ ...flow, phase: 'test', beforeResult: false })
                  window.scrollTo(0, 0)
                }
              : undefined
          }
          onRestart={() => setFlow({ phase: 'idle' })}
        />
      )}

      <p className="account-line col">
        {displayName ? (
          <>
            Eingeloggt als <strong>{displayName}</strong>
          </>
        ) : (
          'Eingeloggt'
        )}
        {' · '}
        {onOpenAdmin && (
          <>
            <button className="btn btn--text" onClick={onOpenAdmin}>
              Verwaltung
            </button>
            {' · '}
          </>
        )}
        {answersSaved && (
          <>
            <button className="btn btn--text" onClick={handleWithdraw}>
              Testantworten löschen
            </button>
            {' · '}
          </>
        )}
        <button className="btn btn--text" onClick={onLogout}>
          Logout
        </button>
      </p>
    </main>
  )
}
