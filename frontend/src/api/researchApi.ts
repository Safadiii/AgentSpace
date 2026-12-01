/** FastAPI research contract, based on the supplied OpenAPI 3.1 schema. */
const BASE = (import.meta.env.VITE_RESEARCH_API_BASE || '/research').replace(/\/$/, '')

export interface PaperRead {
  id: number
  openalex_id: string
  title: string
  doi?: string | null
  pdf_url?: string | null
  is_open_access?: boolean
  oa_url?: string | null
  abstract: string | null
  publication_year?: number | null
}

export interface PaperAuthorRead {
  id: number
  author_name: string
  author_order: number
  openalex_author_id?: string | null
}

export interface PaperTopicRead {
  id: number
  topic_name: string
  relevance_score?: number | null
}

export interface PaperDetailedRead {
  id: number
  openalex_id: string
  title: string
  abstract: string | null
  pdf_url?: string | null
  publication_year?: number | null
  authors?: PaperAuthorRead[]
  topics?: PaperTopicRead[]
}

export interface PaperCreate {
  openalex_id: string
  title: string
  doi?: string | null
  pdf_url?: string | null
  is_open_access?: boolean
  oa_url?: string | null
  abstract?: string | null
  publication_year?: number | null
  publication_date?: string | null
  venue?: string | null
  cited_by_count?: number | null
  landing_page_url?: string | null
  source_metadata?: Record<string, unknown>
  authors?: Array<{ author_name: string; openalex_author_id?: string | null; author_order?: number }>
  topics?: Array<{ topic_name: string; openalex_topic_id?: string | null; relevance_score?: number | null }>
}

export interface ResearchRequest {
  prompt: string
  paper_count?: number
  exploration_agents?: number
  exploration_ratio?: number
}

export interface ResearchResponse {
  run_id: number
  topic: string
  saved_count: number
  related_topics: string[]
}

export interface ResearchRunResponse {
  run_id: number
  status: string
  papers?: Array<{ rank: number; id: number; title: string; abstract?: string | null; openalex_id: string }>
}

export type PaperAction =
  | 'IMPRESSION' | 'LIKE' | 'DISLIKE' | 'SAVE' | 'UNSAVE'
  | 'READ' | 'OPEN' | 'SKIP'

export interface PaperInteractionCreate {
  action: PaperAction
  recommendation_item_id?: number | null
  source_agent?: string
  interaction_metadata?: Record<string, unknown>
}

export interface PaperInteractionRead {
  id: number
  paper_id: number
  recommendation_item_id: number | null
  action: PaperAction
  created_at: string
}

export interface PaperImpressionCreate {
  source_agent?: string
  recommendation_item_id?: number | null
  interaction_metadata?: Record<string, unknown>
}

export interface PaperImpressionRead {
  id: number
  paper_id: number
  recommendation_item_id: number | null
  action: string
  recorded: boolean
  created_at: string
}

export interface PaperStateRead {
  paper_id: number
  liked: boolean
  saved: boolean
  disliked: boolean
}

export interface PaperSummaryResponse {
  paper_id: number
  title: string | null
  summary: string
  content_source: 'pdf' | 'abstract' | null
}

export interface CredibilityEvidence {
  source_id: string
  section_index?: number
  heading: string
  excerpt?: string | null
  page_start: number | null
  page_end: number | null
}

export interface CredibilityReport {
  scope: 'paper_internal'
  report: string
  evidence_index: CredibilityEvidence[]
  content_source: 'pdf' | 'abstract' | null
}

export interface PaperCredibilityResponse {
  paper_id: number
  title: string | null
  credibility: CredibilityReport
}

export interface PaperQARequest {
  question: string
  top_k?: number
}

export interface PaperQAEvidence {
  source_id: string
  paper_id: number
  content: string
  chunk_index: number | null
  page_start: number | null
  page_end: number | null
  similarity: number | null
}

export type CitationStatus =
  | 'unverified'
  | 'insufficient_evidence'
  | 'source_matched'

export interface PaperQAResponse {
  paper_id: number
  title: string | null
  question: string
  answer: string
  verified_sources: PaperQAEvidence[]
  citation_status: CitationStatus
  citation_warnings: string[]
}

async function call<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { Accept: 'application/json', ...(options?.body ? { 'Content-Type': 'application/json' } : {}), ...options?.headers },
  })
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const detail = body && typeof body === 'object' && 'detail' in body ? body.detail : null
    let reason = `Research API error (${response.status})`
    if (typeof detail === 'string') reason = detail
    if (Array.isArray(detail)) reason = detail.map(x => x && typeof x === 'object' && 'msg' in x ? String(x.msg) : String(x)).join('; ')
    throw new Error(reason)
  }
  return response.json() as Promise<T>
}

export const researchApi = {
  papers: (limit = 20, offset = 0, signal?: AbortSignal) =>
    call<PaperRead[]>(`/papers?limit=${limit}&offset=${offset}`, { signal }),
  detailedPapers: (limit = 20, offset = 0, signal?: AbortSignal) =>
    call<PaperDetailedRead[]>(`/detailed/papers?limit=${limit}&offset=${offset}`, { signal }),
  paper: (id: number, signal?: AbortSignal) =>
    call<PaperRead>(`/papers/${id}`, { signal }),
  detailedPaper: (id: number, signal?: AbortSignal) =>
    call<PaperDetailedRead>(`/papers/${id}/detailed`, { signal }),
  createPaper: (paper: PaperCreate) =>
    call<PaperRead>('/papers', { method: 'POST', body: JSON.stringify(paper) }),
  search: (params: ResearchRequest) =>
    call<ResearchResponse>('/search', { method: 'POST', body: JSON.stringify(params) }),
  run: (runId: number, signal?: AbortSignal) =>
    call<ResearchRunResponse>(`/runs/${runId}`, { signal }),
  interaction: (paperId: number, data: PaperInteractionCreate) =>
    call<PaperInteractionRead>(`/papers/${paperId}/interactions`, { method: 'POST', body: JSON.stringify(data) }),
  impression: (paperId: number, impression: PaperImpressionCreate) =>
    call<PaperInteractionRead>(`/papers/${paperId}/interactions`, {
      method: 'POST', body: JSON.stringify({ ...impression, action: 'IMPRESSION' }),
    }),
  paperState: (paper_id: number, signal?: AbortSignal) =>
    call<PaperStateRead>(`/papers/${paper_id}/interactions`, { signal}),
  generateSummary: (paperId: number, signal?: AbortSignal) =>
    call<PaperSummaryResponse>(`/papers/${paperId}/summary`, {
      method: 'POST',
      signal,
    }),
  generateCredibility: (paperId: number, signal?: AbortSignal) =>
    call<PaperCredibilityResponse>(`/papers/${paperId}/credibility`,{method: 'POST', signal,}),
  askPaper: (paperId: number, body: PaperQARequest, signal?: AbortSignal) =>
    call<PaperQAResponse>(`/papers/${paperId}/ask`, {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    })
}