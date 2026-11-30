import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react'
import { ArrowUpRight, Copy, Sparkles, X } from 'lucide-react'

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

type PaperQAFormProps = {
  paperId: number
  title: string
  pdfUrl?: string
  onClose: () => void
  onCopy: (text: string) => void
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

  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  async function askQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const prompt = question.trim()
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

  const sourceIds =
    result?.verified_sources.map(source => source.source_id) ?? []

  const activeEvidence = result?.verified_sources.find(
    source => source.source_id === activeSource,
  )

  function handleCitationClick(event: MouseEvent<HTMLElement>) {
    const anchor = (event.target as HTMLElement).closest('a')
    const sourceId = evidenceIdFromHref(anchor?.getAttribute('href'))

    if (sourceId === null) return

    event.preventDefault()

    if (!sourceIds.includes(sourceId)) return

    setActiveSource(current => (current === sourceId ? null : sourceId))
  }

  return (
    <div className="research-action-form">
      <div className="research-summary-head">
        <span className="research-eyebrow">RESEARCH PAPER</span>
        <strong>{title}</strong>
      </div>

      <form className="research-qa-form" onSubmit={askQuestion}>
        <div className="research-field">
          <label htmlFor="ask-question">Your question</label>
          <textarea
            id="ask-question"
            className="research-dialog-textarea"
            rows={3}
            maxLength={4000}
            required
            disabled={loading}
            value={question}
            onChange={event => setQuestion(event.target.value)}
            placeholder="What are the main findings of this paper?"
          />
        </div>

        <div className="research-qa-submit">
          <span className="research-feedback-hint">
            Answers are based on retrieved paper evidence.
          </span>

          <Button type="submit" disabled={loading || !question.trim()}>
            <Sparkles size={15} />
            {loading ? 'Thinking…' : 'Ask Athena'}
          </Button>
        </div>
      </form>

      {loading && (
        <div className="research-summary-loading">
          <AgentWorking
            phases={QA_PHASES}
            label="Preparing an evidence-based answer"
          />

          <div className="research-summary-skeletons" aria-hidden="true">
            {[92, 100, 78, 60].map((width, index) => (
              <span
                key={index}
                className="research-skeleton research-skeleton--line"
                style={{ width: `${width}%` }}
              />
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="research-api-error" role="alert">
          {error}
        </div>
      )}

      {result && !loading && (
        <section className="research-qa-result" aria-live="polite">
          <div className="research-qa-answer-heading">
            <Sparkles size={16} />
            <span className="research-eyebrow">ATHENA · ANSWER</span>
          </div>

          <p className="research-qa-question">{result.question}</p>

          <div
            className={
              activeEvidence
                ? 'research-summary-scroll research-summary-scroll--with-evidence'
                : 'research-summary-scroll'
            }
            onClick={handleCitationClick}
            onAuxClick={handleCitationClick}
          >
            <SummaryMarkdown text={linkCitations(result.answer, sourceIds)} />
          </div>

          <div className="research-qa-status">
            {result.citation_status === 'source_matched' && (
              <>
                <span className="research-green-dot" />
                Source references matched · {sourceIds.length} sources
              </>
            )}

            {result.citation_status === 'insufficient_evidence' && (
              <span>Insufficient paper evidence</span>
            )}

            {result.citation_status === 'unverified' && (
              <span>Source verification unsuccessful</span>
            )}
          </div>

          {result.citation_warnings.length > 0 && (
            <div className="research-feedback-hint">
              {result.citation_warnings.join('; ')}
            </div>
          )}

          {activeEvidence && (
            <aside
              className="research-evidence"
              aria-label={`Source ${activeEvidence.source_id}`}
            >
              <div className="research-evidence-head">
                <span className="research-eyebrow">
                  SOURCE · {activeEvidence.source_id}
                </span>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="research-evidence-close"
                  aria-label="Close source excerpt"
                  onClick={() => setActiveSource(null)}
                >
                  <X size={14} />
                </Button>
              </div>

              <strong className="research-evidence-heading">
                Retrieved paper excerpt
              </strong>

              <span className="research-evidence-meta">
                {evidencePages(activeEvidence)} · Chunk{' '}
                {activeEvidence.chunk_index}
              </span>

              <blockquote className="research-evidence-excerpt">
                {activeEvidence.content}
              </blockquote>

              {pdfUrl && (
                <a
                  className="research-evidence-link"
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

          <p className="research-feedback-hint">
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