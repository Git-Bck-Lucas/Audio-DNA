const API_BASE_URL = import.meta.env.VITE_API_URL

export type MeResponse = {
  created_at: string
  // Kommt live von Spotify, wird serverseitig nicht gespeichert. null, wenn die
  // Spotify-API beim /me-Aufruf nicht erreichbar war.
  display_name: string | null
  is_admin: boolean
}

export async function fetchMe(): Promise<MeResponse | null> {
  const response = await fetch(`${API_BASE_URL}/spotify/me`, {
    credentials: 'include',
  })

  if (response.status === 401) return null
  if (!response.ok) throw new Error(`GET /spotify/me failed: ${response.status}`)

  return response.json()
}

export async function fetchLoginUrl(): Promise<string> {
  // credentials: 'include' ist Pflicht, sonst verwirft der Browser das Set-Cookie
  // der Response (Cross-Origin-Request) -- der oauth_state fuer den CSRF-Check
  // im Callback wuerde dann nie in der Session ankommen.
  const response = await fetch(`${API_BASE_URL}/spotify/login`, {
    credentials: 'include',
  })
  if (!response.ok) throw new Error(`GET /spotify/login failed: ${response.status}`)

  const data: { auth_url: string } = await response.json()
  return data.auth_url
}

export type Mode = 'science' | 'lucas'

export type TraitScore = {
  score: number
  confidence: 'high' | 'medium' | 'low'
  reasoning: string
}

export type PersonalityScores = {
  openness: TraitScore
  conscientiousness: TraitScore
  extraversion: TraitScore
  agreeableness: TraitScore
  neuroticism: TraitScore
  // Ein bis zwei Saetze, die das Gesamtergebnis eroeffnen, bevor die fuenf Merkmale kommen.
  summary: string
}

export type Trait = Exclude<keyof PersonalityScores, 'summary'>

export type Diversity = {
  total_genre_count: number
  genre_clusters: number
  shannon_entropy: number
}

export type Source = {
  author: string
  source: string
  text: string
  score: number
}

export type AnalysisResult = {
  id: number
  user_id: number
  created_at: string
  result: {
    personality: PersonalityScores
    sources: Source[]
    diversity: Diversity
    analysis_details: {
      top_artists: string[]
      genres_found: string[]
      artists_analyzed: number
      // Kommt aus Spotifys Popularitaetsfeld und misst nicht, was ein Mensch unter
      // Mainstream versteht. Fliesst schwach in die Analyse ein, wird aber bewusst
      // nicht angezeigt.
      mainstream_score: number
    }
  }
}

export class RateLimitError extends Error {
  retryAfterSeconds: number | null

  constructor(retryAfterSeconds: number | null) {
    super('Rate limit exceeded')
    this.retryAfterSeconds = retryAfterSeconds
  }
}

function rateLimitError(response: Response): RateLimitError {
  const retryAfter = response.headers.get('Retry-After')
  return new RateLimitError(retryAfter ? Number(retryAfter) : null)
}

export async function fetchAnalysis(mode: Mode): Promise<AnalysisResult> {
  const response = await fetch(`${API_BASE_URL}/analysis/get_personality?mode=${mode}`, {
    credentials: 'include',
  })

  if (response.status === 429) throw rateLimitError(response)
  if (!response.ok) throw new Error(`GET /analysis/get_personality failed: ${response.status}`)

  return response.json()
}

export class InvalidInputError extends Error {}

export type AccessRequest = {
  name: string
  email: string
  // Fangfeld fuer Bots, bleibt bei Menschen leer
  website: string
}

export async function requestAccess(data: AccessRequest): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/access-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })

  if (response.status === 429) throw rateLimitError(response)
  if (response.status === 422) throw new InvalidInputError()
  if (!response.ok) throw new Error(`POST /access-requests failed: ${response.status}`)
}

export type AccessRequestEntry = {
  id: number
  name: string
  email: string
  // open = wartet, active = im Spotify-Dashboard eingetragen, removed = beendet oder abgelehnt
  status: 'open' | 'active' | 'removed'
  created_at: string
  activated_at: string | null
  removed_at: string | null
  linked: boolean
  first_analysis_at: string | null
  replaceable_from: string | null
  // Nur direkt nach Freischalten oder Beenden: Ging die Mail an die Person raus?
  mail_sent: boolean | null
}

export type UnlinkedLogin = {
  user_id: number
  display_name: string | null
  first_login_at: string
}

export type Questionnaire = {
  name: string
  intro: string
  /** Fuenf Antworten von Ablehnung bis Zustimmung */
  scale: string[]
  source: string
  items: { text: string; trait: Trait; reversed: boolean }[]
}

export type Study = {
  // null: Auf dem Server liegt kein Fragebogen, dann gibt es keinen Test.
  questionnaire: Questionnaire | null
  // Nur bei Leuten, die der Speicherung zugestimmt haben
  answers: number[] | null
}

export async function fetchStudy(): Promise<Study> {
  const response = await fetch(`${API_BASE_URL}/study`, { credentials: 'include' })
  if (!response.ok) throw new Error(`GET /study failed: ${response.status}`)

  return response.json()
}

/** Nur nach ausdruecklicher Zustimmung aufrufen. */
export async function saveStudyResponse(
  analysisId: number,
  answers: number[],
  beforeResult: boolean,
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/study/response`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      analysis_id: analysisId,
      answers,
      before_result: beforeResult,
      consent: true,
    }),
  })
  if (!response.ok) throw new Error(`POST /study/response failed: ${response.status}`)
}

export async function withdrawStudyResponse(): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/study/response`, {
    method: 'DELETE',
    credentials: 'include',
  })
  if (!response.ok) throw new Error(`DELETE /study/response failed: ${response.status}`)
}

export type StudyEntry = {
  id: number
  instrument: string
  answers: number[]
  app_scores: Record<Trait, number>
  mode: Mode
  model: string | null
  prompt_version: string | null
  before_result: boolean
  // null, sobald der Zugang beendet ist
  music: {
    analysis_details: AnalysisResult['result']['analysis_details']
    diversity: Diversity
    content_features: {
      average_song_length_min: number
      explicit_ratio: number
      average_song_age: number
    }
    recently_played: { repeat_ratio: number }
  } | null
}

async function getAdmin<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/admin${path}`, { credentials: 'include' })
  if (!response.ok) throw new Error(`GET /admin${path} failed: ${response.status}`)

  return response.json()
}

export const fetchAccessRequests = () => getAdmin<AccessRequestEntry[]>('/access-requests')
export const fetchStudyEntries = () => getAdmin<StudyEntry[]>('/study')
export const fetchUnlinkedLogins = () => getAdmin<UnlinkedLogin[]>('/logins')

/** Das Backend hat abgelehnt. reason ist ein Kuerzel wie "no_place_free". */
export class ConflictError extends Error {
  reason: string

  constructor(reason: string) {
    super(reason)
    this.reason = reason
  }
}

async function postAdmin(path: string, body?: object): Promise<AccessRequestEntry> {
  const response = await fetch(`${API_BASE_URL}/admin/access-requests${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 409) throw new ConflictError((await response.json()).detail)
  if (response.status === 422) throw new InvalidInputError()
  if (!response.ok) throw new Error(`POST /admin/access-requests${path} failed: ${response.status}`)

  return response.json()
}

export const activateRequest = (id: number) => postAdmin(`/${id}/activate`)
export const removeRequest = (id: number) => postAdmin(`/${id}/remove`)
export async function deleteRequest(id: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/admin/access-requests/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  if (response.status === 409) throw new ConflictError((await response.json()).detail)
  if (!response.ok) throw new Error(`DELETE /admin/access-requests/${id} failed: ${response.status}`)
}

/** userId null loest die Zuordnung wieder. */
export const linkLogin = (id: number, userId: number | null) =>
  postAdmin(`/${id}/link`, { user_id: userId })
export const addPerson = (name: string, email: string) => postAdmin('', { name, email })

export async function logout(): Promise<void> {
  // redirect: 'manual', weil /spotify/logout selbst ein Redirect-Endpoint ist.
  // Wuerde fetch dem Redirect folgen, greift fuer den zweiten Hop (zurueck zum
  // eigenen Frontend-Origin) nochmal eine CORS-Pruefung, die der Vite-Dev-Server
  // fuer normale Seitenaufrufe nicht erfuellt -> fetch bricht mit CORS-Fehler ab.
  // Das Redirect-Ziel interessiert uns eh nicht, nur der Seiteneffekt (Cookie clearen).
  await fetch(`${API_BASE_URL}/spotify/logout`, {
    credentials: 'include',
    redirect: 'manual',
  })
}
