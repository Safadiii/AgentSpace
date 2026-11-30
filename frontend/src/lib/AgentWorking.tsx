import { useEffect, useState } from 'react'
import AthenaScene, { type AthenaPose } from './AthenaScene'
import '../css/agent-working.css'

export type WorkingPhase = { text: string; pose?: AthenaPose; stage?: string }

export const QA_PHASES: WorkingPhase[] = [
  {
    text: 'Preparing the question…',
    pose: 0,
    stage: 'KINDLING',
  },
  {
    text: 'Searching paper evidence…',
    pose: 1,
    stage: 'ILLUMINATING',
  },
  {
    text: 'Examining relevant passages…',
    pose: 2,
    stage: 'DISCERNING',
  },
  {
    text: 'Preparing the answer…',
    pose: 3,
    stage: 'DISTILLING',
  },
]

const POSE_STAGES: Record<AthenaPose, string> = {
  0: 'KINDLING',
  1: 'ILLUMINATING',
  2: 'DISCERNING',
  3: 'DISTILLING',
}

// These loop while waiting for the server; they are not a measured percentage.
export const SUMMARY_PHASES: WorkingPhase[] = [
  { text: 'Preparing the paper…', pose: 0, stage: 'KINDLING' },
  { text: 'Opening the source…', pose: 1, stage: 'ILLUMINATING' },
  { text: 'Reading the findings…', pose: 2, stage: 'DISCERNING' },
  { text: 'Writing the summary…', pose: 3, stage: 'DISTILLING' },
]

export const CREDIBILITY_PHASES: WorkingPhase[] = [
  { text: 'Preparing the assessment…', pose: 0, stage: 'KINDLING' },
  { text: 'Reading the methodology…', pose: 1, stage: 'ILLUMINATING' },
  { text: 'Checking the evidence…', pose: 2, stage: 'DISCERNING' },
  { text: 'Reviewing the claims…', pose: 3, stage: 'DISTILLING' },
]

type AgentWorkingProps = {
  phases: WorkingPhase[]
  interval?: number
  label?: string
  size?: number
}

/** Mythical Athena dot-matrix emblem beside a pose-synced thinking status. */
export default function AgentWorking({
  phases,
  interval = 2600,
  label = 'Working on your request',
  size = 68,
}: AgentWorkingProps) {
  const [index, setIndex] = useState(0)

  useEffect(() => { setIndex(0) }, [phases])
  useEffect(() => {
    if (phases.length < 2) return
    const timer = window.setInterval(() => setIndex(i => (i + 1) % phases.length), Math.max(interval, 250))
    return () => window.clearInterval(timer)
  }, [phases, interval])

  if (phases.length === 0) return null

  const current = index % phases.length
  const previous = (current - 1 + phases.length) % phases.length
  const stateOf = (i: number) => (i === current ? 'active' : i === previous ? 'exit' : 'idle')
  const pose = (phases[current].pose ?? Math.min(current, 3)) as AthenaPose
  const stage = phases[current].stage ?? POSE_STAGES[pose]

  return (
    <div className="aw" data-pose={pose} role="status">
      <span className="aw-sr">Athena is working. {label}.</span>

      <span className="aw-mark" aria-hidden="true">
        <AthenaScene pose={pose} size={size} />
      </span>

      <span className="aw-info" aria-hidden="true">
        <span className="aw-overline">
          <span className="aw-beacon" />
          ATHENA
          <span className="aw-overline-separator">·</span>
          <span className="aw-stage" key={stage}>{stage}</span>
        </span>

        <span className="aw-text">
          {phases.map((phase, i) => (
            <span key={i} data-state={stateOf(i)}>{phase.text}</span>
          ))}
        </span>

        <span className="aw-caption">{label}</span>

        <span className="aw-steps">
          {phases.map((_, i) => (
            <span
              key={i}
              className="aw-step"
              data-step={i === current ? 'active' : i < current ? 'done' : 'idle'}
            />
          ))}
        </span>
      </span>
    </div>
  )
}