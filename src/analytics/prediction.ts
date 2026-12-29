import type { ExamWithResult, Subject } from '../types/domain'
import { clamp, linearRegression, mean, roundTo, standardDeviation } from './math'
import {
  computeAggregateMetrics,
  computeSubjectMetrics,
  sortExamsChronologically,
} from './metrics'

export interface ForecastRange {
  pointEstimate: number
  low: number
  high: number
}

export interface ProgressForecast {
  sufficientData: boolean
  isEstimate: true
  examCount: number
  minExamsRequired: number
  dataSufficiencyNote: string
  trendDirection: 'improving' | 'declining' | 'stable' | 'insufficient_data'
  confidenceLevel: 'high' | 'moderate' | 'low' | 'insufficient_data'
  scoreForecast: ForecastRange | null
  accuracyForecast: ForecastRange | null
  regressionSlopePerExam: number | null
  regressionRSquared: number | null
  recentMeanScore: number | null
  rollingAvgScore: number | null
  scoreVolatilitySD: number | null
  factors: string[]
  subjectTrends: Array<{
    subjectId: string
    subjectName: string
    trendDelta: number | null
    direction: 'improving' | 'declining' | 'stable' | 'insufficient_data'
    recentAccuracyPct: number | null
  }>
  disclaimer: string
}

const DISCLAIMER =
  'Estimate only: Statistical projection derived from your historical exam records. It does not guarantee future examination results, and actual scores depend on difficulty, syllabus coverage, and exam-day execution.'

export function generateProgressForecast(
  records: ExamWithResult[],
  subjects: Subject[],
  minExamsRequired = 3,
): ProgressForecast {
  const ordered = sortExamsChronologically(records)
  const agg = computeAggregateMetrics(ordered)
  const subMetrics = computeSubjectMetrics(ordered, subjects)

  const subjectTrends: ProgressForecast['subjectTrends'] = subMetrics
    .filter((s) => s.totalQuestions > 0)
    .map((s) => ({
      subjectId: s.subjectId,
      subjectName: s.subjectName,
      trendDelta: s.accuracyTrendDelta,
      recentAccuracyPct: s.recentAccuracyPct,
      direction:
        s.accuracyTrendDelta === null
          ? 'insufficient_data'
          : s.accuracyTrendDelta >= 2
            ? 'improving'
            : s.accuracyTrendDelta <= -2
              ? 'declining'
              : 'stable',
    }))

  if (agg.examCount < minExamsRequired) {
    return {
      sufficientData: false,
      isEstimate: true,
      examCount: agg.examCount,
      minExamsRequired,
      dataSufficiencyNote: `Insufficient history (${agg.examCount}/${minExamsRequired} exams recorded). Record at least ${minExamsRequired - agg.examCount} more exam(s) before relying on statistical forecasts.`,
      trendDirection: 'insufficient_data',
      confidenceLevel: 'insufficient_data',
      scoreForecast: null,
      accuracyForecast: null,
      regressionSlopePerExam: null,
      regressionRSquared: null,
      recentMeanScore: agg.averageScorePct,
      rollingAvgScore:
        agg.rollingScoreAvg3.length > 0
          ? agg.rollingScoreAvg3[agg.rollingScoreAvg3.length - 1]
          : null,
      scoreVolatilitySD: agg.scoreStdDev,
      factors: [
        `Only ${agg.examCount} examination record(s) available; minimum ${minExamsRequired} needed to detect a reliable trend.`,
      ],
      subjectTrends,
      disclaimer: DISCLAIMER,
    }
  }

  const scorePoints = agg.examSeries
    .map((e, i) => (e.scorePct !== null ? { x: i, y: e.scorePct } : null))
    .filter((p): p is { x: number; y: number } => p !== null)

  const accPoints = agg.examSeries
    .map((e, i) => (e.accuracyPct !== null ? { x: i, y: e.accuracyPct } : null))
    .filter((p): p is { x: number; y: number } => p !== null)

  const scoreReg = linearRegression(scorePoints)
  const accReg = linearRegression(accPoints)

  const nextX = agg.examSeries.length
  const recentScores = scorePoints.slice(-3).map((p) => p.y)
  const recentAccs = accPoints.slice(-3).map((p) => p.y)
  const recentMeanScore = mean(recentScores)
  const recentMeanAcc = mean(recentAccs)
  const rollingLast = agg.rollingScoreAvg3[agg.rollingScoreAvg3.length - 1] ?? recentMeanScore
  const scoreSD = standardDeviation(scorePoints.map((p) => p.y), false) ?? 0
  const accSD = standardDeviation(accPoints.map((p) => p.y), false) ?? 0

  // Blend OLS projection (60%) with recent rolling mean (40%) to prevent wild extrapolation
  const regScorePred = scoreReg ? clamp(scoreReg.predict(nextX), -25, 100) : (recentMeanScore ?? 0)
  const blendedScore = roundTo(
    clamp(regScorePred * 0.6 + (rollingLast ?? regScorePred) * 0.4, -25, 100),
    1,
  )
  const scoreBand = roundTo(
    Math.max(2.5, (scoreReg ? scoreReg.residualStdError : scoreSD) * 1.15 + scoreSD * 0.25),
    1,
  )

  const regAccPred = accReg ? clamp(accReg.predict(nextX), 0, 100) : (recentMeanAcc ?? 0)
  const blendedAcc = roundTo(
    clamp(regAccPred * 0.6 + (recentMeanAcc ?? regAccPred) * 0.4, 0, 100),
    1,
  )
  const accBand = roundTo(
    Math.max(2.0, (accReg ? accReg.residualStdError : accSD) * 1.15 + accSD * 0.2),
    1,
  )

  const slope = scoreReg?.slope ?? 0
  const trendDirection: ProgressForecast['trendDirection'] =
    slope >= 0.8 ? 'improving' : slope <= -0.8 ? 'declining' : 'stable'

  const r2 = scoreReg?.rSquared ?? 0
  const confidenceLevel: ProgressForecast['confidenceLevel'] =
    agg.examCount >= 8 && r2 >= 0.55 && scoreSD <= 10
      ? 'high'
      : agg.examCount >= 5 && scoreSD <= 14
        ? 'moderate'
        : 'low'

  const factors: string[] = []
  if (scoreReg) {
    factors.push(
      `Linear trend slope: ${slope >= 0 ? '+' : ''}${slope.toFixed(2)} percentage points/exam (R² = ${r2.toFixed(2)}).`,
    )
  }
  if (recentMeanScore !== null) {
    factors.push(`Recent 3-exam average score: ${recentMeanScore.toFixed(1)}%.`)
  }
  factors.push(
    `Score variability (SD): ±${scoreSD.toFixed(1)} pts — ${scoreSD <= 6 ? 'high consistency tightens forecast range.' : scoreSD <= 12 ? 'moderate swing widens range.' : 'high volatility lowers forecast certainty.'}`,
  )
  const improvingSubs = subjectTrends.filter((t) => t.direction === 'improving')
  const decliningSubs = subjectTrends.filter((t) => t.direction === 'declining')
  if (improvingSubs.length > 0) {
    factors.push(`Improving subjects: ${improvingSubs.map((s) => s.subjectName).join(', ')}.`)
  }
  if (decliningSubs.length > 0) {
    factors.push(`Declining subjects: ${decliningSubs.map((s) => s.subjectName).join(', ')}.`)
  }

  return {
    sufficientData: true,
    isEstimate: true,
    examCount: agg.examCount,
    minExamsRequired,
    dataSufficiencyNote:
      agg.examCount < 6
        ? `Based on ${agg.examCount} exams. Adding more exams will tighten the forecast interval.`
        : `Based on ${agg.examCount} exams using blended OLS regression and 3-exam rolling average.`,
    trendDirection,
    confidenceLevel,
    scoreForecast: {
      pointEstimate: blendedScore,
      low: roundTo(clamp(blendedScore - scoreBand, -25, 100), 1),
      high: roundTo(clamp(blendedScore + scoreBand, -25, 100), 1),
    },
    accuracyForecast: {
      pointEstimate: blendedAcc,
      low: roundTo(clamp(blendedAcc - accBand, 0, 100), 1),
      high: roundTo(clamp(blendedAcc + accBand, 0, 100), 1),
    },
    regressionSlopePerExam: scoreReg?.slope ?? null,
    regressionRSquared: scoreReg?.rSquared ?? null,
    recentMeanScore: recentMeanScore === null ? null : roundTo(recentMeanScore, 1),
    rollingAvgScore: rollingLast === null ? null : roundTo(rollingLast, 1),
    scoreVolatilitySD: roundTo(scoreSD, 1),
    factors,
    subjectTrends,
    disclaimer: DISCLAIMER,
  }
}
