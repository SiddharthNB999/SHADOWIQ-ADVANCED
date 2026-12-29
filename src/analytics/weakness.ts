import type { Mistake } from '../types/domain'
import { roundTo } from './math'
import type { SubjectComparisonMetric, TopicComparisonMetric } from './metrics'

export type WeaknessType =
  | 'low_accuracy'
  | 'low_attempt_rate'
  | 'slow_solving_speed'
  | 'inconsistent_performance'
  | 'repeated_conceptual_mistakes'

export type ConfidenceLevel = 'high' | 'moderate' | 'low' | 'insufficient_data'

export interface WeaknessFinding {
  id: string
  scope: 'subject' | 'topic'
  subjectId: string
  subjectName: string
  topicId?: string
  topicName?: string
  types: WeaknessType[]
  severityScore: number // 0–100 (higher = more urgent)
  severityLabel: 'critical' | 'high' | 'moderate' | 'watch' | 'insufficient'
  confidence: ConfidenceLevel
  sampleSize: number
  minThreshold: number
  accuracyPct: number | null
  attemptPct: number | null
  avgSecondsPerAttempted: number | null
  accuracyStdDev: number | null
  mistakeCount: number
  repeatedConceptualCount: number
  reasons: string[]
  recommendedAction: string
}

export interface WeaknessAnalysisOptions {
  minSubjectQuestions?: number
  minTopicQuestions?: number
  lowAccuracyThreshold?: number
  lowAttemptThreshold?: number
  slowSpeedSecondsThreshold?: number
  inconsistencyStdDevThreshold?: number
}

const DEFAULT_OPTS: Required<WeaknessAnalysisOptions> = {
  minSubjectQuestions: 15,
  minTopicQuestions: 8,
  lowAccuracyThreshold: 70,
  lowAttemptThreshold: 75,
  slowSpeedSecondsThreshold: 65,
  inconsistencyStdDevThreshold: 12,
}

export const WEAKNESS_TYPE_LABELS: Record<WeaknessType, string> = {
  low_accuracy: 'Low Accuracy',
  low_attempt_rate: 'Low Attempt Rate',
  slow_solving_speed: 'Slow Solving Speed',
  inconsistent_performance: 'Inconsistent Performance',
  repeated_conceptual_mistakes: 'Repeated Conceptual Mistakes',
}

function resolveConfidence(sampleSize: number, minThreshold: number, examsCovered: number): ConfidenceLevel {
  if (sampleSize < minThreshold) return 'insufficient_data'
  if (sampleSize >= minThreshold * 3 && examsCovered >= 4) return 'high'
  if (sampleSize >= minThreshold * 1.5 && examsCovered >= 2) return 'moderate'
  return 'low'
}

export function detectWeaknesses(
  subjectMetrics: SubjectComparisonMetric[],
  topicMetrics: TopicComparisonMetric[],
  mistakes: Mistake[],
  options: WeaknessAnalysisOptions = {},
): WeaknessFinding[] {
  const opts = { ...DEFAULT_OPTS, ...options }
  const findings: WeaknessFinding[] = []

  // Aggregate active mistakes by subject and topic
  const subjectMistakes = new Map<string, { total: number; conceptual: number }>()
  const topicMistakes = new Map<string, { total: number; conceptual: number }>()

  for (const m of mistakes) {
    if (m.status === 'resolved') continue
    const sm = subjectMistakes.get(m.subjectId) ?? { total: 0, conceptual: 0 }
    sm.total += m.occurrenceCount
    if (m.category === 'conceptual_misunderstanding') sm.conceptual += m.occurrenceCount
    subjectMistakes.set(m.subjectId, sm)

    if (m.topicId) {
      const tm = topicMistakes.get(m.topicId) ?? { total: 0, conceptual: 0 }
      tm.total += m.occurrenceCount
      if (m.category === 'conceptual_misunderstanding') tm.conceptual += m.occurrenceCount
      topicMistakes.set(m.topicId, tm)
    }
  }

  for (const sub of subjectMetrics) {
    const mInfo = subjectMistakes.get(sub.subjectId) ?? { total: 0, conceptual: 0 }
    if (sub.totalQuestions === 0 && mInfo.total === 0) continue

    const confidence = resolveConfidence(sub.attempted, opts.minSubjectQuestions, sub.examsCovered)
    const types: WeaknessType[] = []
    const reasons: string[] = []
    let severity = 0

    if (confidence === 'insufficient_data') {
      if (mInfo.conceptual >= 2) {
        types.push('repeated_conceptual_mistakes')
        reasons.push(`${mInfo.conceptual} unresolved conceptual mistake occurrence(s) logged.`)
        severity = 35
      }
      findings.push({
        id: `wk_sub_${sub.subjectId}`,
        scope: 'subject',
        subjectId: sub.subjectId,
        subjectName: sub.subjectName,
        types,
        severityScore: severity,
        severityLabel: 'insufficient',
        confidence,
        sampleSize: sub.attempted,
        minThreshold: opts.minSubjectQuestions,
        accuracyPct: sub.accuracyPct,
        attemptPct: sub.attemptPct,
        avgSecondsPerAttempted: sub.avgSecondsPerAttempted,
        accuracyStdDev: sub.accuracyStdDev,
        mistakeCount: mInfo.total,
        repeatedConceptualCount: mInfo.conceptual,
        reasons:
          reasons.length > 0
            ? reasons
            : [
                `Only ${sub.attempted} attempted question(s) recorded (minimum ${opts.minSubjectQuestions} required for reliable classification).`,
              ],
        recommendedAction: `Attempt at least ${Math.max(1, opts.minSubjectQuestions - sub.attempted)} more ${sub.subjectName} questions before drawing strong conclusions.`,
      })
      continue
    }

    if (sub.accuracyPct !== null && sub.accuracyPct < opts.lowAccuracyThreshold) {
      types.push('low_accuracy')
      severity += Math.min(45, (opts.lowAccuracyThreshold - sub.accuracyPct) * 1.4 + 18)
      reasons.push(`Accuracy is ${sub.accuracyPct.toFixed(1)}%, below the ${opts.lowAccuracyThreshold}% benchmark.`)
    }
    if (sub.attemptPct !== null && sub.attemptPct < opts.lowAttemptThreshold) {
      types.push('low_attempt_rate')
      severity += Math.min(25, (opts.lowAttemptThreshold - sub.attemptPct) * 0.9 + 10)
      reasons.push(`Attempt rate is ${sub.attemptPct.toFixed(1)}%, indicating skipped or unconfident coverage.`)
    }
    if (
      sub.avgSecondsPerAttempted !== null &&
      sub.avgSecondsPerAttempted > opts.slowSpeedSecondsThreshold
    ) {
      types.push('slow_solving_speed')
      severity += Math.min(20, (sub.avgSecondsPerAttempted - opts.slowSpeedSecondsThreshold) * 0.4 + 8)
      reasons.push(
        `Average solving time is ${sub.avgSecondsPerAttempted.toFixed(1)}s/question (target ≤ ${opts.slowSpeedSecondsThreshold}s).`,
      )
    }
    if (
      sub.examsCovered >= 3 &&
      sub.accuracyStdDev !== null &&
      sub.accuracyStdDev > opts.inconsistencyStdDevThreshold
    ) {
      types.push('inconsistent_performance')
      severity += Math.min(20, sub.accuracyStdDev * 0.9)
      reasons.push(
        `Accuracy varies noticeably across exams (SD ±${sub.accuracyStdDev.toFixed(1)} percentage points).`,
      )
    }
    if (mInfo.conceptual >= 2) {
      types.push('repeated_conceptual_mistakes')
      severity += Math.min(25, mInfo.conceptual * 6)
      reasons.push(`${mInfo.conceptual} unresolved conceptual mistake occurrence(s) logged in this subject.`)
    }

    if (types.length === 0) continue

    severity = roundTo(Math.min(100, severity), 1)
    const severityLabel: WeaknessFinding['severityLabel'] =
      severity >= 70 ? 'critical' : severity >= 45 ? 'high' : severity >= 25 ? 'moderate' : 'watch'

    const recommendedAction = buildRecommendedAction(sub.subjectName, types)
    findings.push({
      id: `wk_sub_${sub.subjectId}`,
      scope: 'subject',
      subjectId: sub.subjectId,
      subjectName: sub.subjectName,
      types,
      severityScore: severity,
      severityLabel,
      confidence,
      sampleSize: sub.attempted,
      minThreshold: opts.minSubjectQuestions,
      accuracyPct: sub.accuracyPct,
      attemptPct: sub.attemptPct,
      avgSecondsPerAttempted: sub.avgSecondsPerAttempted,
      accuracyStdDev: sub.accuracyStdDev,
      mistakeCount: mInfo.total,
      repeatedConceptualCount: mInfo.conceptual,
      reasons,
      recommendedAction,
    })
  }

  for (const top of topicMetrics) {
    const mInfo = topicMistakes.get(top.topicId) ?? { total: 0, conceptual: 0 }
    if (top.totalQuestions === 0 && mInfo.total === 0) continue

    const confidence = resolveConfidence(top.attempted, opts.minTopicQuestions, top.examsCovered)
    if (confidence === 'insufficient_data') {
      findings.push({
        id: `wk_top_${top.topicId}`,
        scope: 'topic',
        subjectId: top.subjectId,
        subjectName: top.subjectName,
        topicId: top.topicId,
        topicName: top.topicName,
        types: mInfo.conceptual >= 2 ? ['repeated_conceptual_mistakes'] : [],
        severityScore: mInfo.conceptual >= 2 ? 30 : 0,
        severityLabel: 'insufficient',
        confidence,
        sampleSize: top.attempted,
        minThreshold: opts.minTopicQuestions,
        accuracyPct: top.accuracyPct,
        attemptPct: top.attemptPct,
        avgSecondsPerAttempted: top.avgSecondsPerAttempted,
        accuracyStdDev: top.accuracyStdDev,
        mistakeCount: mInfo.total,
        repeatedConceptualCount: mInfo.conceptual,
        reasons: [
          `Insufficient sample: ${top.attempted}/${opts.minTopicQuestions} attempted questions for topic classification.`,
        ],
        recommendedAction: `Log topic-level counts in ${top.topicName} (${Math.max(1, opts.minTopicQuestions - top.attempted)} more needed).`,
      })
      continue
    }

    const types: WeaknessType[] = []
    const reasons: string[] = []
    let severity = 0

    if (top.accuracyPct !== null && top.accuracyPct < opts.lowAccuracyThreshold) {
      types.push('low_accuracy')
      severity += Math.min(50, (opts.lowAccuracyThreshold - top.accuracyPct) * 1.4 + 15)
      reasons.push(`Topic accuracy is ${top.accuracyPct.toFixed(1)}% across ${top.attempted} attempts.`)
    }
    if (top.attemptPct !== null && top.attemptPct < opts.lowAttemptThreshold) {
      types.push('low_attempt_rate')
      severity += Math.min(20, (opts.lowAttemptThreshold - top.attemptPct) * 0.8 + 8)
      reasons.push(`Low attempt rate (${top.attemptPct.toFixed(1)}%).`)
    }
    if (
      top.avgSecondsPerAttempted !== null &&
      top.avgSecondsPerAttempted > opts.slowSpeedSecondsThreshold
    ) {
      types.push('slow_solving_speed')
      severity += 15
      reasons.push(`Slow solving speed (${top.avgSecondsPerAttempted.toFixed(1)}s/question).`)
    }
    if (mInfo.conceptual >= 2) {
      types.push('repeated_conceptual_mistakes')
      severity += Math.min(25, mInfo.conceptual * 7)
      reasons.push(`${mInfo.conceptual} unresolved conceptual mistake occurrence(s).`)
    }

    if (types.length === 0) continue

    severity = roundTo(Math.min(100, severity), 1)
    findings.push({
      id: `wk_top_${top.topicId}`,
      scope: 'topic',
      subjectId: top.subjectId,
      subjectName: top.subjectName,
      topicId: top.topicId,
      topicName: top.topicName,
      types,
      severityScore: severity,
      severityLabel:
        severity >= 70 ? 'critical' : severity >= 45 ? 'high' : severity >= 25 ? 'moderate' : 'watch',
      confidence,
      sampleSize: top.attempted,
      minThreshold: opts.minTopicQuestions,
      accuracyPct: top.accuracyPct,
      attemptPct: top.attemptPct,
      avgSecondsPerAttempted: top.avgSecondsPerAttempted,
      accuracyStdDev: top.accuracyStdDev,
      mistakeCount: mInfo.total,
      repeatedConceptualCount: mInfo.conceptual,
      reasons,
      recommendedAction: buildRecommendedAction(top.topicName, types),
    })
  }

  return findings.sort((a, b) => {
    if (a.severityLabel === 'insufficient' && b.severityLabel !== 'insufficient') return 1
    if (b.severityLabel === 'insufficient' && a.severityLabel !== 'insufficient') return -1
    return b.severityScore - a.severityScore
  })
}

function buildRecommendedAction(label: string, types: WeaknessType[]): string {
  if (types.includes('repeated_conceptual_mistakes')) {
    return `Review core concepts in ${label}, resolve open mistake log entries, then attempt a targeted 20-question untimed set.`
  }
  if (types.includes('low_accuracy') && types.includes('slow_solving_speed')) {
    return `Prioritize fundamentals in ${label} before speed drills — accurate solving lowers time pressure naturally.`
  }
  if (types.includes('low_accuracy')) {
    return `Run an error-focused revision session on ${label} and retest weak question patterns within 3 days.`
  }
  if (types.includes('slow_solving_speed')) {
    return `Practice timed 15-question micro-drills in ${label} focusing on shortcut recognition and skip discipline.`
  }
  if (types.includes('low_attempt_rate')) {
    return `Expand syllabus coverage in ${label} with basic-to-moderate practice sets to build attempt confidence.`
  }
  return `Stabilize ${label} performance with consistent spaced revision before every full mock test.`
}
