import { MISTAKE_CATEGORY_META } from '../lib/constants'
import { todayDateString } from '../lib/utils'
import type { ExamWithResult, Mistake, StudySession, Subject, Topic } from '../types/domain'
import { aggregateHistoryBuckets } from './history'
import { computeConsistencyIndex, computeMistakeRecurrence, computeSpeedEfficiency } from './intelligence'
import { computeAggregateMetrics, computeSubjectMetrics, computeTopicMetrics } from './metrics'
import { generateProgressForecast } from './prediction'
import { detectWeaknesses } from './weakness'

export interface CoachContext {
  profileName: string
  records: ExamWithResult[]
  subjects: Subject[]
  topics: Topic[]
  mistakes: Mistake[]
  sessions: StudySession[]
  minSubjectQuestions: number
  minTopicQuestions: number
  minExamsForForecast: number
}

export interface CoachResponse {
  answer: string
  evidence: string[]
  source: 'local_engine' | 'remote_proxy'
  dataSufficiency: 'sufficient' | 'limited' | 'none'
  generatedAt: string
}

export const SUGGESTED_COACH_QUESTIONS = [
  'Why is my score decreasing?',
  'Which subject should I prioritize?',
  'Which topics repeatedly cause mistakes?',
  'Am I improving consistently?',
  'Is my speed affecting my accuracy?',
  'What should I study tomorrow?',
  'How has my performance changed this month?',
] as const

/**
 * Provider-independent Local Analytical Coach.
 * Grounded exclusively in real database records — never invents scores,
 * exams, or statistics, and never modifies user records.
 */
export function askLocalPerformanceCoach(question: string, ctx: CoachContext): CoachResponse {
  const q = question.toLowerCase().trim()
  const ts = new Date().toISOString()

  const agg = computeAggregateMetrics(ctx.records)
  const subMetrics = computeSubjectMetrics(ctx.records, ctx.subjects)
  const topMetrics = computeTopicMetrics(ctx.records, ctx.subjects, ctx.topics)
  const weaknesses = detectWeaknesses(subMetrics, topMetrics, ctx.mistakes, {
    minSubjectQuestions: ctx.minSubjectQuestions,
    minTopicQuestions: ctx.minTopicQuestions,
  })
  const consistency = computeConsistencyIndex(ctx.records)
  const forecast = generateProgressForecast(ctx.records, ctx.subjects, ctx.minExamsForForecast)
  const speed = computeSpeedEfficiency(ctx.records)
  const recurrence = computeMistakeRecurrence(ctx.mistakes)

  if (agg.examCount === 0 && ctx.mistakes.length === 0) {
    return {
      answer: `There is no examination or mistake data recorded in "${ctx.profileName}" yet. I cannot evaluate trends or weaknesses without real evidence. Record your first mock test in the Examination Engine to unlock data-grounded coaching.`,
      evidence: ['Recorded examinations: 0', 'Recorded mistakes: 0'],
      source: 'local_engine',
      dataSufficiency: 'none',
      generatedAt: ts,
    }
  }

  // 1. Score decreasing / why dropping
  if (q.includes('decreas') || q.includes('drop') || q.includes('down') || q.includes('lower') || q.includes('worse')) {
    if (agg.examCount < 2) {
      return {
        answer: `Only ${agg.examCount} exam is recorded. At least 2 exams are needed to determine whether your score is decreasing or fluctuating.`,
        evidence: [`Exams recorded: ${agg.examCount}`, `Latest score: ${agg.latestScorePct?.toFixed(1) ?? '—'}%`],
        source: 'local_engine',
        dataSufficiency: 'limited',
        generatedAt: ts,
      }
    }
    const delta = agg.recentImprovementScore.percentagePointChange
    const negTotal = agg.examSeries.reduce((a, e) => a + e.negativePenaltyTotal, 0)
    const decliningSubs = subMetrics.filter((s) => (s.accuracyTrendDelta ?? 0) <= -3)
    const isActuallyDropping = (delta !== null && delta < 0) || forecast.trendDirection === 'declining'

    const lines = [
      isActuallyDropping
        ? `Yes — your latest score moved ${delta !== null ? `${delta.toFixed(1)} percentage points` : 'downward'} compared to the prior exam (latest: ${agg.latestScorePct?.toFixed(1)}%).`
        : `Your data does not show an overall decline right now. Latest score change is ${delta !== null ? `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} pts` : 'flat'} (trend: ${forecast.trendDirection.replace('_', ' ')}).`,
    ]
    if (decliningSubs.length > 0) {
      lines.push(
        `Declining subjects: ${decliningSubs.map((s) => `${s.subjectName} (${s.accuracyTrendDelta?.toFixed(1)} pts)`).join(', ')}.`,
      )
    }
    if (negTotal > 0) {
      lines.push(
        `Cumulative negative marking penalty across recorded exams: −${negTotal.toFixed(2)} marks. Reducing guesswork can recover lost marks immediately.`,
      )
    }
    return {
      answer: lines.join(' '),
      evidence: [
        `Latest score: ${agg.latestScorePct?.toFixed(1) ?? '—'}%`,
        `Average score: ${agg.averageScorePct?.toFixed(1) ?? '—'}%`,
        `Regression slope: ${forecast.regressionSlopePerExam !== null ? `${forecast.regressionSlopePerExam >= 0 ? '+' : ''}${forecast.regressionSlopePerExam.toFixed(2)} pts/exam` : 'Insufficient data'}`,
        `Negative penalties total: ${negTotal.toFixed(2)} marks`,
      ],
      source: 'local_engine',
      dataSufficiency: agg.examCount >= 3 ? 'sufficient' : 'limited',
      generatedAt: ts,
    }
  }

  // 2. Which subject should I prioritize?
  if (q.includes('subject') && (q.includes('priorit') || q.includes('focus') || q.includes('weak'))) {
    const actionable = weaknesses.filter((w) => w.scope === 'subject' && w.severityLabel !== 'insufficient')
    const insufficient = weaknesses.filter((w) => w.scope === 'subject' && w.severityLabel === 'insufficient')
    if (actionable.length === 0) {
      return {
        answer:
          insufficient.length > 0
            ? `No subject has enough attempted questions (minimum ${ctx.minSubjectQuestions}) to be flagged as weak with statistical confidence yet. ${insufficient[0].subjectName} has ${insufficient[0].sampleSize}/${ctx.minSubjectQuestions} attempts. Record subject breakdowns to unlock reliable prioritization.`
            : `All sufficiently tested subjects currently clear the 70% accuracy benchmark. Focus next on raising your lowest tested subject or expanding syllabus coverage.`,
        evidence: subMetrics.slice(0, 4).map((s) => `${s.subjectName}: ${s.accuracyPct?.toFixed(1) ?? '—'}% (${s.attempted} attempts)`),
        source: 'local_engine',
        dataSufficiency: 'limited',
        generatedAt: ts,
      }
    }
    const top = actionable[0]
    const secondary = actionable[1]
    return {
      answer: `Prioritize ${top.subjectName} first (${top.severityLabel.toUpperCase()} priority, ${top.confidence} confidence). ${top.reasons.join(' ')} ${secondary ? `Next in line: ${secondary.subjectName} (${secondary.accuracyPct?.toFixed(1) ?? '—'}% accuracy).` : ''} Action: ${top.recommendedAction}`,
      evidence: actionable
        .slice(0, 4)
        .map(
          (w) =>
            `${w.subjectName}: ${w.accuracyPct?.toFixed(1) ?? '—'}% accuracy across ${w.sampleSize} attempts (severity ${w.severityScore}/100)`,
        ),
      source: 'local_engine',
      dataSufficiency: 'sufficient',
      generatedAt: ts,
    }
  }

  // 3. Repeated mistakes / topics
  if (q.includes('mistake') || q.includes('repeat') || q.includes('topic') || q.includes('error')) {
    if (ctx.mistakes.length === 0) {
      return {
        answer: `No mistakes are logged in "${ctx.profileName}" yet. Record errors in Mistake Intelligence after each mock test to detect recurring conceptual or calculation traps.`,
        evidence: ['Logged mistakes: 0'],
        source: 'local_engine',
        dataSufficiency: 'none',
        generatedAt: ts,
      }
    }
    const topCat = recurrence[0]
    const open = ctx.mistakes.filter((m) => m.status !== 'resolved')
    const topCatLabel = topCat ? MISTAKE_CATEGORY_META[topCat.category].label : 'None'
    const topicCounts = new Map<string, number>()
    const tName = new Map(ctx.topics.map((t) => [t.id, t.name]))
    for (const m of open) {
      if (m.topicId) {
        const key = tName.get(m.topicId) ?? 'Topic'
        topicCounts.set(key, (topicCounts.get(key) ?? 0) + m.occurrenceCount)
      }
    }
    const topTopics = [...topicCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)

    return {
      answer: `Your most frequent mistake pattern is "${topCatLabel}" with ${topCat?.totalOccurrences ?? 0} total occurrence(s) (${topCat?.unresolvedCount ?? 0} unresolved). ${
        topTopics.length > 0
          ? `Topics repeating most often: ${topTopics.map(([n, c]) => `${n} (${c}×)`).join(', ')}.`
          : 'Assign topics to your logged mistakes to pinpoint specific sub-areas.'
      }`,
      evidence: [
        `Total mistake entries: ${ctx.mistakes.length}`,
        `Unresolved entries: ${open.length}`,
        ...recurrence
          .slice(0, 3)
          .map(
            (r) =>
              `${MISTAKE_CATEGORY_META[r.category].shortLabel}: ${r.totalOccurrences}× (${r.resolutionRatePct}% resolved)`,
          ),
      ],
      source: 'local_engine',
      dataSufficiency: 'sufficient',
      generatedAt: ts,
    }
  }

  // 4. Consistency / improving consistently
  if (q.includes('consisten') || q.includes('improv')) {
    if (agg.examCount < 3) {
      return {
        answer: `Only ${agg.examCount} exam(s) recorded. At least 3 exams are required to assess consistency and trend reliability.`,
        evidence: [`Exams recorded: ${agg.examCount}`],
        source: 'local_engine',
        dataSufficiency: 'limited',
        generatedAt: ts,
      }
    }
    return {
      answer: `Trend direction is "${forecast.trendDirection.replace('_', ' ')}" with a linear slope of ${
        forecast.regressionSlopePerExam !== null
          ? `${forecast.regressionSlopePerExam >= 0 ? '+' : ''}${forecast.regressionSlopePerExam.toFixed(2)} percentage points per exam`
          : 'N/A'
      }. Consistency Index is ${consistency.score?.toFixed(1) ?? '—'}/100 (${consistency.label}). ${consistency.explanation}`,
      evidence: [
        `Best score: ${agg.highestScorePct?.toFixed(1) ?? '—'}%`,
        `Average score: ${agg.averageScorePct?.toFixed(1) ?? '—'}%`,
        `Latest score: ${agg.latestScorePct?.toFixed(1) ?? '—'}%`,
        `Score SD: ±${agg.scoreStdDev?.toFixed(1) ?? '—'} pts`,
      ],
      source: 'local_engine',
      dataSufficiency: 'sufficient',
      generatedAt: ts,
    }
  }

  // 5. Speed vs accuracy
  if (q.includes('speed') || q.includes('time') || q.includes('fast') || q.includes('slow')) {
    return {
      answer: `${speed.insight} Your overall average solving speed is ${
        agg.avgSecondsPerAttempted !== null ? `${agg.avgSecondsPerAttempted.toFixed(1)}s per attempted question` : 'unavailable'
      } with overall accuracy of ${agg.overallAccuracyPct?.toFixed(1) ?? '—'}%.`,
      evidence: [
        `Avg time/attempted: ${agg.avgSecondsPerAttempted?.toFixed(1) ?? '—'}s`,
        `Overall accuracy: ${agg.overallAccuracyPct?.toFixed(1) ?? '—'}%`,
        `Speed-accuracy r: ${speed.speedAccuracyCorrelationR?.toFixed(2) ?? 'insufficient data'}`,
      ],
      source: 'local_engine',
      dataSufficiency: agg.examCount >= 3 ? 'sufficient' : 'limited',
      generatedAt: ts,
    }
  }

  // 6. Tomorrow's study suggestion
  if (q.includes('tomorrow') || q.includes('next') || q.includes('today') || q.includes('study')) {
    const topWeak = weaknesses.find((w) => w.severityLabel !== 'insufficient')
    const dueMistakes = ctx.mistakes.filter(
      (m) => m.status !== 'resolved' && (!m.reviewDate || m.reviewDate <= todayDateString()),
    )
    const unattemptedSubs = subMetrics.filter((s) => s.totalQuestions === 0).slice(0, 2)

    const items: string[] = []
    if (topWeak) {
      items.push(
        `1) Spend 45–60 min on ${topWeak.topicName ?? topWeak.subjectName} (${topWeak.recommendedAction})`,
      )
    }
    if (dueMistakes.length > 0) {
      items.push(
        `2) Review ${dueMistakes.length} open/due mistake log item(s) before solving new questions.`,
      )
    }
    if (unattemptedSubs.length > 0) {
      items.push(
        `3) Build coverage in untested subject(s): ${unattemptedSubs.map((s) => s.subjectName).join(', ')}.`,
      )
    }
    if (items.length === 0) {
      items.push('Take a timed mock test to refresh subject data and keep accuracy stable above target.')
    }
    return {
      answer: `Recommended plan for tomorrow based on your current records: ${items.join(' ')}`,
      evidence: [
        `Active weakness flags: ${weaknesses.filter((w) => w.severityLabel !== 'insufficient').length}`,
        `Due/open mistakes: ${dueMistakes.length}`,
        `Untested subjects: ${subMetrics.filter((s) => s.totalQuestions === 0).length}`,
      ],
      source: 'local_engine',
      dataSufficiency: agg.examCount >= 2 ? 'sufficient' : 'limited',
      generatedAt: ts,
    }
  }

  // 7. Monthly change / summary
  if (q.includes('month') || q.includes('changed') || q.includes('summary') || q.includes('progress')) {
    const monthly = aggregateHistoryBuckets(ctx.records, 'monthly')
    if (monthly.length === 0) {
      return {
        answer: 'No monthly exam history is available yet.',
        evidence: ['Exams recorded: 0'],
        source: 'local_engine',
        dataSufficiency: 'none',
        generatedAt: ts,
      }
    }
    const latest = monthly[0]
    const prev = monthly[1]
    const diff =
      prev && latest.avgScorePct !== null && prev.avgScorePct !== null
        ? latest.avgScorePct - prev.avgScorePct
        : null
    return {
      answer: `In ${latest.label}, you completed ${latest.examCount} exam(s) averaging ${
        latest.avgScorePct?.toFixed(1) ?? '—'
      }% score and ${latest.overallAccuracyPct?.toFixed(1) ?? '—'}% accuracy.${
        prev && diff !== null
          ? ` Compared to ${prev.label} (${prev.avgScorePct?.toFixed(1)}%), average score changed by ${diff >= 0 ? '+' : ''}${diff.toFixed(1)} percentage points.`
          : ' Record exams in more than one calendar month for month-over-month comparison.'
      }`,
      evidence: monthly
        .slice(0, 3)
        .map(
          (m) =>
            `${m.label}: ${m.examCount} exam(s), avg score ${m.avgScorePct?.toFixed(1) ?? '—'}%, accuracy ${m.overallAccuracyPct?.toFixed(1) ?? '—'}%`,
        ),
      source: 'local_engine',
      dataSufficiency: prev ? 'sufficient' : 'limited',
      generatedAt: ts,
    }
  }

  // Default comprehensive grounded snapshot
  return {
    answer: `Across ${agg.examCount} exam(s) (${agg.totalAttempted} attempted questions), your overall accuracy is ${
      agg.overallAccuracyPct?.toFixed(1) ?? '—'
    }% (distinct from average score ${agg.averageScorePct?.toFixed(1) ?? '—'}%, best ${
      agg.highestScorePct?.toFixed(1) ?? '—'
    }%). Current forecast trend is ${forecast.trendDirection.replace('_', ' ')}. Try asking about score drops, priority subjects, repeated mistakes, speed vs accuracy, or tomorrow's plan.`,
    evidence: [
      `Total exams: ${agg.examCount}`,
      `Overall accuracy: ${agg.overallAccuracyPct?.toFixed(1) ?? '—'}%`,
      `Average score: ${agg.averageScorePct?.toFixed(1) ?? '—'}%`,
      `Consistency: ${consistency.score !== null ? `${consistency.score.toFixed(0)}/100` : 'Insufficient data'}`,
    ],
    source: 'local_engine',
    dataSufficiency: agg.examCount >= 3 ? 'sufficient' : 'limited',
    generatedAt: ts,
  }
}

/**
 * Optional provider-independent remote AI proxy adapter.
 * NEVER stores API keys in frontend source code — expects a user-hosted authenticated backend URL.
 */
export async function askRemoteCoachProxy(
  proxyUrl: string,
  question: string,
  ctx: CoachContext,
): Promise<CoachResponse> {
  const agg = computeAggregateMetrics(ctx.records)
  const subMetrics = computeSubjectMetrics(ctx.records, ctx.subjects)
  const payload = {
    question,
    context: {
      profileName: ctx.profileName,
      examCount: agg.examCount,
      overallAccuracyPct: agg.overallAccuracyPct,
      averageScorePct: agg.averageScorePct,
      latestScorePct: agg.latestScorePct,
      subjects: subMetrics.map((s) => ({
        name: s.subjectName,
        attempted: s.attempted,
        accuracyPct: s.accuracyPct,
      })),
      mistakeCount: ctx.mistakes.length,
    },
  }

  const res = await fetch(proxyUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    throw new Error(`AI proxy responded with HTTP ${res.status}. Verify your backend endpoint configuration.`)
  }
  const data = (await res.json()) as { answer?: string; evidence?: string[] }
  if (!data.answer || typeof data.answer !== 'string') {
    throw new Error('AI proxy returned an invalid payload format (missing answer string).')
  }
  return {
    answer: data.answer,
    evidence: Array.isArray(data.evidence) ? data.evidence.slice(0, 6) : [],
    source: 'remote_proxy',
    dataSufficiency: agg.examCount >= 3 ? 'sufficient' : 'limited',
    generatedAt: new Date().toISOString(),
  }
}
