import type {
  Exam,
  ExamResult,
  ExamWithResult,
  Subject,
  Topic,
} from '../types/domain'
import {
  coefficientOfVariation,
  maxVal,
  mean,
  median,
  minVal,
  rollingAverage,
  roundTo,
  safeDivide,
  safePercent,
  standardDeviation,
} from './math'

export interface ExamComputedMetrics {
  examId: string
  date: string
  name: string
  totalQuestions: number
  attempted: number
  correct: number
  incorrect: number
  unattempted: number
  maxMarks: number
  rawMarks: number
  negativePenaltyTotal: number
  netMarks: number
  /** Accuracy % = Correct / Attempted × 100 (distinct from Score %) */
  accuracyPct: number | null
  /** Attempt % = Attempted / Total Questions × 100 */
  attemptPct: number | null
  /** Score % = Net Marks / Max Marks × 100 (can be negative when penalties exceed correct marks) */
  scorePct: number | null
  correctRatePct: number | null
  incorrectRatePct: number | null
  unattemptedRatePct: number | null
  timeConsumedMinutes: number
  avgSecondsPerQuestion: number | null
  avgSecondsPerAttempted: number | null
  timeUtilizationPct: number | null
}

export interface ImprovementMetrics {
  /** Absolute change in percentage points (current - previous) */
  percentagePointChange: number | null
  /** Relative change % = ((current - previous) / |previous|) × 100 */
  relativePercentChange: number | null
  direction: 'up' | 'down' | 'flat' | 'insufficient'
}

export interface AggregateMetrics {
  examCount: number
  totalQuestions: number
  totalAttempted: number
  totalCorrect: number
  totalIncorrect: number
  totalUnattempted: number
  totalTimeMinutes: number
  overallAccuracyPct: number | null
  overallAttemptPct: number | null
  averageScorePct: number | null
  medianScorePct: number | null
  highestScorePct: number | null
  lowestScorePct: number | null
  latestScorePct: number | null
  bestExam: ExamComputedMetrics | null
  lowestExam: ExamComputedMetrics | null
  latestExam: ExamComputedMetrics | null
  scoreStdDev: number | null
  accuracyStdDev: number | null
  /** Coefficient of variation (%) of score percentages */
  performanceVariabilityPct: number | null
  avgSecondsPerAttempted: number | null
  recentImprovementScore: ImprovementMetrics
  recentImprovementAccuracy: ImprovementMetrics
  rollingScoreAvg3: Array<number | null>
  rollingAccuracyAvg3: Array<number | null>
  examSeries: ExamComputedMetrics[]
}

export interface SubjectComparisonMetric {
  subjectId: string
  subjectName: string
  subjectCode: string
  color: string
  weightage: number
  examsCovered: number
  totalQuestions: number
  attempted: number
  correct: number
  incorrect: number
  unattempted: number
  totalTimeMinutes: number
  accuracyPct: number | null
  attemptPct: number | null
  recentAccuracyPct: number | null
  historicalAccuracyPct: number | null
  accuracyTrendDelta: number | null
  avgSecondsPerAttempted: number | null
  scoreContributionPct: number | null
  accuracyStdDev: number | null
}

export interface TopicComparisonMetric {
  subjectId: string
  subjectName: string
  topicId: string
  topicName: string
  examsCovered: number
  totalQuestions: number
  attempted: number
  correct: number
  incorrect: number
  unattempted: number
  totalTimeMinutes: number
  accuracyPct: number | null
  attemptPct: number | null
  recentAccuracyPct: number | null
  avgSecondsPerAttempted: number | null
  accuracyStdDev: number | null
}

/**
 * Computes exact metrics for a single exam record from verified raw counts.
 * Formula: Net Score = (Correct × Positive Marks) - (NegativeEnabled ? Incorrect × Negative Penalty : 0)
 */
export function computeExamMetrics(exam: Exam, result: ExamResult): ExamComputedMetrics {
  const attempted = result.correct + result.incorrect
  const { negativeMarkingEnabled, positiveMarks, negativePenalty } = exam.markingScheme

  const rawMarks = roundTo(result.correct * positiveMarks, 4)
  const negativePenaltyTotal = negativeMarkingEnabled
    ? roundTo(result.incorrect * negativePenalty, 4)
    : 0
  const netMarks = roundTo(rawMarks - negativePenaltyTotal, 4)

  const accuracyPct = safePercent(result.correct, attempted, 2)
  const attemptPct = safePercent(attempted, exam.totalQuestions, 2)
  const scorePct = safePercent(netMarks, exam.maxMarks, 2)
  const correctRatePct = safePercent(result.correct, exam.totalQuestions, 2)
  const incorrectRatePct = safePercent(result.incorrect, exam.totalQuestions, 2)
  const unattemptedRatePct = safePercent(result.unattempted, exam.totalQuestions, 2)

  const timeSeconds = result.timeConsumedMinutes * 60
  const rawAvgQ = safeDivide(timeSeconds, exam.totalQuestions)
  const rawAvgAttempted = safeDivide(timeSeconds, attempted)

  return {
    examId: exam.id,
    date: exam.date,
    name: exam.name,
    totalQuestions: exam.totalQuestions,
    attempted,
    correct: result.correct,
    incorrect: result.incorrect,
    unattempted: result.unattempted,
    maxMarks: exam.maxMarks,
    rawMarks,
    negativePenaltyTotal,
    netMarks,
    accuracyPct,
    attemptPct,
    scorePct,
    correctRatePct,
    incorrectRatePct,
    unattemptedRatePct,
    timeConsumedMinutes: roundTo(result.timeConsumedMinutes, 2),
    avgSecondsPerQuestion: rawAvgQ === null ? null : roundTo(rawAvgQ, 2),
    avgSecondsPerAttempted: rawAvgAttempted === null ? null : roundTo(rawAvgAttempted, 2),
    timeUtilizationPct: safePercent(result.timeConsumedMinutes, exam.durationMinutes, 2),
  }
}

export function computeImprovement(
  previous: number | null,
  current: number | null,
): ImprovementMetrics {
  if (previous === null || current === null || !Number.isFinite(previous) || !Number.isFinite(current)) {
    return {
      percentagePointChange: null,
      relativePercentChange: null,
      direction: 'insufficient',
    }
  }
  const pp = roundTo(current - previous, 2)
  const rel = previous === 0 ? null : roundTo(((current - previous) / Math.abs(previous)) * 100, 2)
  return {
    percentagePointChange: pp,
    relativePercentChange: rel,
    direction: Math.abs(pp) < 0.01 ? 'flat' : pp > 0 ? 'up' : 'down',
  }
}

/** Sorts exams chronologically (oldest -> newest) for consistent trend/rolling computation */
export function sortExamsChronologically(records: ExamWithResult[]): ExamWithResult[] {
  return [...records].sort((a, b) => {
    const cmp = a.exam.date.localeCompare(b.exam.date)
    if (cmp !== 0) return cmp
    return a.exam.createdAt.localeCompare(b.exam.createdAt)
  })
}

export function computeAggregateMetrics(records: ExamWithResult[]): AggregateMetrics {
  const ordered = sortExamsChronologically(records)
  const examSeries = ordered.map(({ exam, result }) => computeExamMetrics(exam, result))

  if (examSeries.length === 0) {
    return {
      examCount: 0,
      totalQuestions: 0,
      totalAttempted: 0,
      totalCorrect: 0,
      totalIncorrect: 0,
      totalUnattempted: 0,
      totalTimeMinutes: 0,
      overallAccuracyPct: null,
      overallAttemptPct: null,
      averageScorePct: null,
      medianScorePct: null,
      highestScorePct: null,
      lowestScorePct: null,
      latestScorePct: null,
      bestExam: null,
      lowestExam: null,
      latestExam: null,
      scoreStdDev: null,
      accuracyStdDev: null,
      performanceVariabilityPct: null,
      avgSecondsPerAttempted: null,
      recentImprovementScore: computeImprovement(null, null),
      recentImprovementAccuracy: computeImprovement(null, null),
      rollingScoreAvg3: [],
      rollingAccuracyAvg3: [],
      examSeries: [],
    }
  }

  const totalQuestions = examSeries.reduce((a, e) => a + e.totalQuestions, 0)
  const totalAttempted = examSeries.reduce((a, e) => a + e.attempted, 0)
  const totalCorrect = examSeries.reduce((a, e) => a + e.correct, 0)
  const totalIncorrect = examSeries.reduce((a, e) => a + e.incorrect, 0)
  const totalUnattempted = examSeries.reduce((a, e) => a + e.unattempted, 0)
  const totalTimeMinutes = roundTo(
    examSeries.reduce((a, e) => a + e.timeConsumedMinutes, 0),
    2,
  )

  const scoreValues = examSeries.map((e) => e.scorePct).filter((v): v is number => v !== null)
  const accuracyValues = examSeries.map((e) => e.accuracyPct).filter((v): v is number => v !== null)

  let bestExam: ExamComputedMetrics | null = null
  let lowestExam: ExamComputedMetrics | null = null
  for (const e of examSeries) {
    if (e.scorePct !== null) {
      if (!bestExam || (bestExam.scorePct !== null && e.scorePct > bestExam.scorePct)) {
        bestExam = e
      }
      if (!lowestExam || (lowestExam.scorePct !== null && e.scorePct < lowestExam.scorePct)) {
        lowestExam = e
      }
    }
  }

  const latestExam = examSeries[examSeries.length - 1]
  const prevExam = examSeries.length >= 2 ? examSeries[examSeries.length - 2] : null

  const rawAvgSec = safeDivide(totalTimeMinutes * 60, totalAttempted)

  return {
    examCount: examSeries.length,
    totalQuestions,
    totalAttempted,
    totalCorrect,
    totalIncorrect,
    totalUnattempted,
    totalTimeMinutes,
    overallAccuracyPct: safePercent(totalCorrect, totalAttempted, 2),
    overallAttemptPct: safePercent(totalAttempted, totalQuestions, 2),
    averageScorePct: mean(scoreValues) === null ? null : roundTo(mean(scoreValues)!, 2),
    medianScorePct: median(scoreValues) === null ? null : roundTo(median(scoreValues)!, 2),
    highestScorePct: maxVal(scoreValues) === null ? null : roundTo(maxVal(scoreValues)!, 2),
    lowestScorePct: minVal(scoreValues) === null ? null : roundTo(minVal(scoreValues)!, 2),
    latestScorePct: latestExam.scorePct,
    bestExam,
    lowestExam,
    latestExam,
    scoreStdDev: standardDeviation(scoreValues, false) === null ? null : roundTo(standardDeviation(scoreValues, false)!, 2),
    accuracyStdDev:
      standardDeviation(accuracyValues, false) === null
        ? null
        : roundTo(standardDeviation(accuracyValues, false)!, 2),
    performanceVariabilityPct: coefficientOfVariation(scoreValues),
    avgSecondsPerAttempted: rawAvgSec === null ? null : roundTo(rawAvgSec, 2),
    recentImprovementScore: computeImprovement(prevExam?.scorePct ?? null, latestExam.scorePct),
    recentImprovementAccuracy: computeImprovement(prevExam?.accuracyPct ?? null, latestExam.accuracyPct),
    rollingScoreAvg3: rollingAverage(
      examSeries.map((e) => e.scorePct ?? 0),
      3,
    ).map((v) => (v === null ? null : roundTo(v, 2))),
    rollingAccuracyAvg3: rollingAverage(
      examSeries.map((e) => e.accuracyPct ?? 0),
      3,
    ).map((v) => (v === null ? null : roundTo(v, 2))),
    examSeries,
  }
}

export function computeSubjectMetrics(
  records: ExamWithResult[],
  subjects: Subject[],
): SubjectComparisonMetric[] {
  const ordered = sortExamsChronologically(records)
  const subjectMap = new Map(subjects.map((s) => [s.id, s]))

  interface AccBucket {
    exams: Array<{ date: string; totalQ: number; attempted: number; correct: number; incorrect: number; unattempted: number; timeMin: number }>
  }

  const buckets = new Map<string, AccBucket>()
  for (const s of subjects) {
    buckets.set(s.id, { exams: [] })
  }

  for (const { exam, result } of ordered) {
    for (const bd of result.subjectBreakdowns) {
      if (!buckets.has(bd.subjectId)) continue
      const attempted = bd.correct + bd.incorrect
      buckets.get(bd.subjectId)!.exams.push({
        date: exam.date,
        totalQ: bd.totalQuestions,
        attempted,
        correct: bd.correct,
        incorrect: bd.incorrect,
        unattempted: bd.unattempted,
        timeMin: bd.timeConsumedMinutes ?? 0,
      })
    }
  }

  const metrics: SubjectComparisonMetric[] = []
  for (const [subjectId, bucket] of buckets) {
    const sub = subjectMap.get(subjectId)
    if (!sub) continue
    const entries = bucket.exams
    const totalQuestions = entries.reduce((a, e) => a + e.totalQ, 0)
    const attempted = entries.reduce((a, e) => a + e.attempted, 0)
    const correct = entries.reduce((a, e) => a + e.correct, 0)
    const incorrect = entries.reduce((a, e) => a + e.incorrect, 0)
    const unattempted = entries.reduce((a, e) => a + e.unattempted, 0)
    const totalTimeMinutes = roundTo(entries.reduce((a, e) => a + e.timeMin, 0), 2)

    const perExamAcc = entries
      .map((e) => safePercent(e.correct, e.attempted, 2))
      .filter((v): v is number => v !== null)

    // Recent vs historical split (last 3 exams vs earlier)
    const recentSlice = entries.slice(-3)
    const olderSlice = entries.slice(0, Math.max(0, entries.length - 3))
    const recentAcc = safePercent(
      recentSlice.reduce((a, e) => a + e.correct, 0),
      recentSlice.reduce((a, e) => a + e.attempted, 0),
      2,
    )
    const histAcc =
      olderSlice.length > 0
        ? safePercent(
            olderSlice.reduce((a, e) => a + e.correct, 0),
            olderSlice.reduce((a, e) => a + e.attempted, 0),
            2,
          )
        : null

    const rawSec =
      totalTimeMinutes > 0 && attempted > 0 ? safeDivide(totalTimeMinutes * 60, attempted) : null

    metrics.push({
      subjectId,
      subjectName: sub.name,
      subjectCode: sub.code,
      color: sub.color,
      weightage: sub.weightage ?? 0,
      examsCovered: entries.length,
      totalQuestions,
      attempted,
      correct,
      incorrect,
      unattempted,
      totalTimeMinutes,
      accuracyPct: safePercent(correct, attempted, 2),
      attemptPct: safePercent(attempted, totalQuestions, 2),
      recentAccuracyPct: recentAcc,
      historicalAccuracyPct: histAcc,
      accuracyTrendDelta:
        recentAcc !== null && histAcc !== null ? roundTo(recentAcc - histAcc, 2) : null,
      avgSecondsPerAttempted: rawSec === null ? null : roundTo(rawSec, 2),
      scoreContributionPct: safePercent(correct, totalQuestions, 2),
      accuracyStdDev:
        standardDeviation(perExamAcc, false) === null
          ? null
          : roundTo(standardDeviation(perExamAcc, false)!, 2),
    })
  }

  return metrics.sort((a, b) => {
    if (a.totalQuestions === 0 && b.totalQuestions === 0) return a.subjectName.localeCompare(b.subjectName)
    if (a.totalQuestions === 0) return 1
    if (b.totalQuestions === 0) return -1
    return (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0)
  })
}

export function computeTopicMetrics(
  records: ExamWithResult[],
  subjects: Subject[],
  topics: Topic[],
): TopicComparisonMetric[] {
  const ordered = sortExamsChronologically(records)
  const sMap = new Map(subjects.map((s) => [s.id, s]))
  const tMap = new Map(topics.map((t) => [t.id, t]))

  const buckets = new Map<
    string,
    Array<{ totalQ: number; attempted: number; correct: number; incorrect: number; unattempted: number; timeMin: number }>
  >()

  for (const { result } of ordered) {
    for (const tb of result.topicBreakdowns) {
      if (!tMap.has(tb.topicId)) continue
      const list = buckets.get(tb.topicId) ?? []
      list.push({
        totalQ: tb.totalQuestions,
        attempted: tb.correct + tb.incorrect,
        correct: tb.correct,
        incorrect: tb.incorrect,
        unattempted: tb.unattempted,
        timeMin: tb.timeConsumedMinutes ?? 0,
      })
      buckets.set(tb.topicId, list)
    }
  }

  const out: TopicComparisonMetric[] = []
  for (const [topicId, entries] of buckets) {
    const topic = tMap.get(topicId)
    if (!topic) continue
    const subject = sMap.get(topic.subjectId)
    if (!subject) continue
    const totalQuestions = entries.reduce((a, e) => a + e.totalQ, 0)
    const attempted = entries.reduce((a, e) => a + e.attempted, 0)
    const correct = entries.reduce((a, e) => a + e.correct, 0)
    const incorrect = entries.reduce((a, e) => a + e.incorrect, 0)
    const unattempted = entries.reduce((a, e) => a + e.unattempted, 0)
    const totalTimeMinutes = roundTo(entries.reduce((a, e) => a + e.timeMin, 0), 2)
    const recentSlice = entries.slice(-2)
    const perExamAcc = entries
      .map((e) => safePercent(e.correct, e.attempted, 2))
      .filter((v): v is number => v !== null)
    const rawSec =
      totalTimeMinutes > 0 && attempted > 0 ? safeDivide(totalTimeMinutes * 60, attempted) : null

    out.push({
      subjectId: subject.id,
      subjectName: subject.name,
      topicId,
      topicName: topic.name,
      examsCovered: entries.length,
      totalQuestions,
      attempted,
      correct,
      incorrect,
      unattempted,
      totalTimeMinutes,
      accuracyPct: safePercent(correct, attempted, 2),
      attemptPct: safePercent(attempted, totalQuestions, 2),
      recentAccuracyPct: safePercent(
        recentSlice.reduce((a, e) => a + e.correct, 0),
        recentSlice.reduce((a, e) => a + e.attempted, 0),
        2,
      ),
      avgSecondsPerAttempted: rawSec === null ? null : roundTo(rawSec, 2),
      accuracyStdDev:
        standardDeviation(perExamAcc, false) === null
          ? null
          : roundTo(standardDeviation(perExamAcc, false)!, 2),
    })
  }

  return out.sort((a, b) => (a.accuracyPct ?? 101) - (b.accuracyPct ?? 101))
}
