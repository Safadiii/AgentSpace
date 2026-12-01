import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { ArrowUp, ArrowUpRight, Copy, Sparkles, X } from 'lucide-react'

import { Button } from '../ui/button'
import { DialogFooter } from '../ui/dialog'
import { researchApi, type PaperQAResponse } from '../../api/researchApi'
import SummaryMarkdown from '../../lib/SummaryMarkdown'
import AgentWorking, { QA_PHASES } from '../../lib/AgentWorking'
import {
  evidenceIdFromHref,
  evidencePages,
  linkCitations,
} from '../../lib/evidence'
import '../../css/paper-qa.css'

type PaperQAFormProps = {
  paperId: number
  title: string
  pdfUrl?: string
  onClose: () => void
  onCopy: (text: string) => void
}

const MAX_LENGTH = 4000

const SUGGESTIONS = [
  'What are the main findings?',
  'What method does the paper use?',
  'What are its limitations?',
  'What future work does it suggest?',
]

const STATUS_LABELS: Record<string, string> = {
  source_matched: 'Sources matched',
  insufficient_evidence: 'Insufficient evidence',
  unverified: 'Not verified',
}

export default function PaperQAForm({
  paperId,
  title,
  pdfUrl,
  onClose,
  onCopy,
}: PaperQAFormProps) {
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState<PaperQAResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [activeSource, setActiveSource] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  async function submit(text: string) {
    const prompt = text.trim()
    if (!prompt || loading) return

    abortRef.current?.abort()

    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError('')
    setResult(null)
    setActiveSource(null)

    try {
      const response = await researchApi.askPaper(
        paperId,
        { question: prompt, top_k: 5 },
        controller.signal,
      )

      if (controller.signal.aborted) return
      setResult(response)
    } catch (error) {
      if (controller.signal.aborted) return

      setError(
        error instanceof Error
          ? error.message
          : 'Unable to answer the question.',
      )
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submit(question)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      void submit(question)
    }
  }

  function pickSuggestion(text: string) {
    setQuestion(text)
    textareaRef.current?.focus()
  }

  const sources = result?.verified_sources ?? []
  const sourceIds = sources.map(source => source.source_id)
  const activeEvidence = sources.find(source => source.source_id === activeSource)

  function toggleSource(sourceId: string) {
    setActiveSource(current => (current === sourceId ? null : sourceId))
  }

  function handleCitationClick(event: MouseEvent<HTMLElement>) {
    const anchor = (event.target as HTMLElement).closest('a')
    const sourceId = evidenceIdFromHref(anchor?.getAttribute('href'))

    if (sourceId === null) return

    event.preventDefault()

    if (!sourceIds.includes(sourceId)) return

    toggleSource(sourceId)
  }

  const nearLimit = question.length > MAX_LENGTH * 0.9
  const canSubmit = !loading && question.trim().length > 0
  const showSuggestions = !loading && !result && question.trim().length === 0

  return (
    <div className="pqa">
      <div className="pqa-paper">
        <span className="research-eyebrow">RESEARCH PAPER</span>
        <strong title={title}>{title}</strong>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="pqa-composer" data-disabled={loading}>
          <label htmlFor="ask-question" className="aw-sr">
            Your question
          </label>
          <textarea
            id="ask-question"
            ref={textareaRef}
            className="pqa-textarea"
            rows={3}
            maxLength={MAX_LENGTH}
            required
            disabled={loading}
            value={question}
            onChange={event => setQuestion(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything about this paper…"
          />

          <div className="pqa-composer-bar">
            <span className="pqa-hint">
              <kbd>⌘ / Ctrl + Enter</kbd>
              {question.length > 0 && (
                <span className="pqa-count" data-near={nearLimit}>
                  {question.length}/{MAX_LENGTH}
                </span>
              )}
            </span>

            <Button type="submit" size="sm" disabled={!canSubmit}>
              {loading ? (
                <Sparkles size={15} />
              ) : (
                <ArrowUp size={15} />
              )}
              {loading ? 'Thinking…' : 'Ask Athena'}
            </Button>
          </div>
        </div>
      </form>

      {showSuggestions && (
        <div className="pqa-suggestions" aria-label="Suggested questions">
          {SUGGESTIONS.map(text => (
            <button
              key={text}
              type="button"
              className="pqa-chip"
              onClick={() => pickSuggestion(text)}
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {loading && (
        <div className="pqa-loading">
          <AgentWorking
            phases={QA_PHASES}
            label="Preparing an evidence-based answer"
          />
        </div>
      )}

      {error && (
        <div className="pqa-error" role="alert">
          {error}
        </div>
      )}

      {result && !loading && (
        <section className="pqa-result" aria-live="polite">
          <p className="pqa-question">{result.question}</p>

          <div className="pqa-answer">
            <div className="pqa-answer-head">
              <span className="pqa-answer-title">
                <Sparkles size={15} />
                <span className="research-eyebrow">ATHENA · ANSWER</span>
              </span>

              <span
                className="pqa-status"
                data-status={result.citation_status}
              >
                {STATUS_LABELS[result.citation_status] ?? 'Not verified'}
              </span>
            </div>

            <div
              className="pqa-answer-body"
              onClick={handleCitationClick}
              onAuxClick={handleCitationClick}
            >
              <SummaryMarkdown text={linkCitations(result.answer, sourceIds)} />
            </div>

            {sources.length > 0 && (
              <div className="pqa-sources">
                <span className="pqa-sources-label">SOURCES</span>
                {sources.map(source => (
                  <button
                    key={source.source_id}
                    type="button"
                    className="pqa-source"
                    aria-pressed={source.source_id === activeSource}
                    onClick={() => toggleSource(source.source_id)}
                  >
                    {source.source_id}
                  </button>
                ))}
              </div>
            )}

            {activeEvidence && (
              <aside
                className="pqa-evidence"
                aria-label={`Source ${activeEvidence.source_id}`}
              >
                <div className="pqa-evidence-head">
                  <span className="research-eyebrow">
                    SOURCE · {activeEvidence.source_id}
                  </span>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Close source excerpt"
                    onClick={() => setActiveSource(null)}
                  >
                    <X size={14} />
                  </Button>
                </div>

                <span className="pqa-evidence-meta">
                  {evidencePages(activeEvidence)}
                  {evidencePages(activeEvidence) && ' · '}
                  Chunk {activeEvidence.chunk_index}
                </span>

                <blockquote className="pqa-evidence-excerpt">
                  {activeEvidence.content}
                </blockquote>

                {pdfUrl && activeEvidence.page_start != null && (
                  <a
                    className="pqa-evidence-link"
                    href={`${pdfUrl.split('#')[0]}#page=${activeEvidence.page_start}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open PDF at p. {activeEvidence.page_start}
                    <ArrowUpRight size={12} />
                  </a>
                )}
              </aside>
            )}
          </div>

          {result.citation_warnings.length > 0 && (
            <p className="pqa-note">{result.citation_warnings.join('; ')}</p>
          )}

          <p className="pqa-note">
            Source matching does not independently verify factual claims.
          </p>
        </section>
      )}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Close
        </Button>

        {result && (
          <Button
            type="button"
            variant="outline"
            onClick={() => onCopy(result.answer)}
          >
            <Copy size={15} />
            Copy answer
          </Button>
        )}
      </DialogFooter>
    </div>
  )
}