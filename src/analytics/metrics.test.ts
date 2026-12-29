import { describe, expect, it } from 'vitest'
import { askLocalPerformanceCoach } from './coach'
import { computeConsistencyIndex, computeExamReadiness, computeMistakeRecurrence } from './intelligence'
import { linearRegression, mean, median, roundTo, standardDeviation } from './math'
import {
  computeAggregateMetrics,
  computeExamMetrics,
  computeImprovement,
  computeSubjectMetrics,
} from './metrics'
import { generateProgressForecast } from './prediction'
import { detectWeaknesses } from './weakness'
import { examEntrySchema } from '../lib/schemas'
import type { Exam, ExamResult, ExamWithResult, Mistake, Subject } from '../types/domain'

function makeRecord(overrides: {
  id?: string
  date?: string
  name?: string
  totalQuestions: number
  correct: number
  incorrect: number
  unattempted: number
  pos?: number
  neg?: boolean
  penalty?: number
  timeMin?: number
  subjectBreakdowns?: ExamResult['subjectBreakdowns']
}): ExamWithResult {
  const pos = overrides.pos ?? 1
  const id = overrides.id ?? 'exam_1'
  const exam: Exam = {
    id,
    profileId: 'prof_1',
    name: overrides.name ?? 'Test Exam',
    category: 'Maharashtra Police Bharti',
    date: overrides.date ?? '2026-12-01',
    totalQuestions: overrides.totalQuestions,
    maxMarks: roundTo(overrides.totalQuestions * pos, 4),
    durationMinutes: 90,
    markingScheme: {
      negativeMarkingEnabled: overrides.neg ?? false,
      positiveMarks: pos,
      negativePenalty: overrides.penalty ?? 0,
    },
    subjectIds: [],
    revision: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  }
  const result: ExamResult = {
    id: `res_${id}`,
    examId: id,
    profileId: 'prof_1',
    correct: overrides.correct,
    incorrect: overrides.incorrect,
    unattempted: overrides.unattempted,
    timeConsumedMinutes: overrides.timeMin ?? 45,
    subjectBreakdowns: overrides.subjectBreakdowns ?? [],
    topicBreakdowns: [],
    notes: '',
    recordedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  }
  return { exam, result }
}

describe('SHADOW IQ Required Mathematical Verification Suite', () => {
  it('Test 1: Total=50, Correct=44, Incorrect=6, Unattempted=0 => Accuracy = 88%', () => {
    const { exam, result } = makeRecord({
      totalQuestions: 50,
      correct: 44,
      incorrect: 6,
      unattempted: 0,
    })
    const m = computeExamMetrics(exam, result)
    expect(m.accuracyPct).toBe(88)
    expect(m.attemptPct).toBe(100)
    expect(m.scorePct).toBe(88)
    expect(m.netMarks).toBe(44)
  })

  it('Test 2: 44/50 (88%) -> 49/50 (98%) => +10 percentage points, ~11.36% relative improvement', () => {
    const first = makeRecord({
      id: 'e1',
      date: '2026-11-01',
      totalQuestions: 50,
      correct: 44,
      incorrect: 6,
      unattempted: 0,
    })
    const second = makeRecord({
      id: 'e2',
      date: '2026-11-10',
      totalQuestions: 50,
      correct: 49,
      incorrect: 1,
      unattempted: 0,
    })
    const agg = computeAggregateMetrics([first, second])
    expect(agg.examSeries[0].accuracyPct).toBe(88)
    expect(agg.examSeries[1].accuracyPct).toBe(98)
    expect(agg.recentImprovementAccuracy.percentagePointChange).toBe(10)
    expect(agg.recentImprovementAccuracy.relativePercentChange).toBeCloseTo(11.36, 2)
    expect(agg.recentImprovementAccuracy.direction).toBe('up')
  })

  it('Test 3: Negative marking — Correct=40, Incorrect=8, Unattempted=2, +1, -0.25 => Net score = 38/50', () => {
    const { exam, result } = makeRecord({
      totalQuestions: 50,
      correct: 40,
      incorrect: 8,
      unattempted: 2,
      pos: 1,
      neg: true,
      penalty: 0.25,
    })
    const m = computeExamMetrics(exam, result)
    expect(m.rawMarks).toBe(40)
    expect(m.negativePenaltyTotal).toBe(2)
    expect(m.netMarks).toBe(38)
    expect(m.maxMarks).toBe(50)
    expect(m.scorePct).toBe(76)
    // Crucial check: accuracy (40/48 = 83.33%) MUST remain distinct from score % (76%)
    expect(m.accuracyPct).toBeCloseTo(83.33, 2)
    expect(m.accuracyPct).not.toBe(m.scorePct)
  })

  it('Test 4: Correct=49, Incorrect=1, Unattempted=1, Total=50 => Zod validation error', () => {
    const parsed = examEntrySchema.safeParse({
      name: 'Invalid Exam',
      category: 'Maharashtra Police Bharti',
      date: '2026-12-01',
      totalQuestions: 50,
      maxMarks: 50,
      durationMinutes: 60,
      markingScheme: { negativeMarkingEnabled: false, positiveMarks: 1, negativePenalty: 0 },
      subjectIds: [],
      correct: 49,
      incorrect: 1,
      unattempted: 1,
      timeConsumedMinutes: 40,
      subjectBreakdowns: [],
      topicBreakdowns: [],
      notes: '',
    })
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.message.includes('Question count mismatch'))).toBe(true)
    }
  })

  it('Test 5: Zero attempted questions => No division-by-zero / NaN / Infinity', () => {
    const { exam, result } = makeRecord({
      totalQuestions: 50,
      correct: 0,
      incorrect: 0,
      unattempted: 50,
      timeMin: 5,
    })
    const m = computeExamMetrics(exam, result)
    expect(m.attempted).toBe(0)
    expect(m.accuracyPct).toBeNull()
    expect(m.avgSecondsPerAttempted).toBeNull()
    expect(m.attemptPct).toBe(0)
    expect(m.netMarks).toBe(0)
    expect(Number.isNaN(m.scorePct ?? 0)).toBe(false)
  })

  it('handles negative net scores, decimal penalties, and custom positive marks safely', () => {
    const { exam, result } = makeRecord({
      totalQuestions: 10,
      correct: 1,
      incorrect: 9,
      unattempted: 0,
      pos: 2,
      neg: true,
      penalty: 0.66,
    })
    const m = computeExamMetrics(exam, result)
    // 1*2 - 9*0.66 = 2 - 5.94 = -3.94 / 20 = -19.7%
    expect(m.netMarks).toBe(-3.94)
    expect(m.scorePct).toBe(-19.7)
    expect(m.accuracyPct).toBe(10)
  })

  it('rejects invalid marking schemes (negative positiveMarks, negative penalty > 2x positive)', () => {
    const badPos = examEntrySchema.safeParse({
      name: 'Bad Scheme',
      category: 'Other',
      date: '2026-12-01',
      totalQuestions: 10,
      maxMarks: 0,
      durationMinutes: 30,
      markingScheme: { negativeMarkingEnabled: false, positiveMarks: 0, negativePenalty: 0 },
      subjectIds: [],
      correct: 5,
      incorrect: 5,
      unattempted: 0,
      timeConsumedMinutes: 20,
      subjectBreakdowns: [],
      topicBreakdowns: [],
      notes: '',
    })
    expect(badPos.success).toBe(false)

    const badPen = examEntrySchema.safeParse({
      name: 'Extreme Penalty',
      category: 'Other',
      date: '2026-12-01',
      totalQuestions: 10,
      maxMarks: 10,
      durationMinutes: 30,
      markingScheme: { negativeMarkingEnabled: true, positiveMarks: 1, negativePenalty: 5 },
      subjectIds: [],
      correct: 5,
      incorrect: 5,
      unattempted: 0,
      timeConsumedMinutes: 20,
      subjectBreakdowns: [],
      topicBreakdowns: [],
      notes: '',
    })
    expect(badPen.success).toBe(false)
  })

  it('handles empty datasets cleanly across aggregates, forecasts, consistency, and coach', () => {
    const agg = computeAggregateMetrics([])
    expect(agg.examCount).toBe(0)
    expect(agg.overallAccuracyPct).toBeNull()
    expect(agg.averageScorePct).toBeNull()
    expect(agg.medianScorePct).toBeNull()
    expect(agg.scoreStdDev).toBeNull()

    const forecast = generateProgressForecast([], [], 3)
    expect(forecast.sufficientData).toBe(false)
    expect(forecast.confidenceLevel).toBe('insufficient_data')
    expect(forecast.scoreForecast).toBeNull()

    const consistency = computeConsistencyIndex([])
    expect(consistency.score).toBeNull()
    expect(consistency.label).toBe('Insufficient Data')

    const readiness = computeExamReadiness([], [], 85)
    expect(readiness.sufficientData).toBe(false)

    const coachReply = askLocalPerformanceCoach('Why is my score decreasing?', {
      profileName: 'Empty',
      records: [],
      subjects: [],
      topics: [],
      mistakes: [],
      sessions: [],
      minSubjectQuestions: 15,
      minTopicQuestions: 8,
      minExamsForForecast: 3,
    })
    expect(coachReply.dataSufficiency).toBe('none')
    expect(coachReply.source).toBe('local_engine')
  })

  it('computes accurate median, SD, OLS linear regression, and improvement edge cases', () => {
    expect(mean([60, 70, 80])).toBe(70)
    expect(median([80, 60, 70])).toBe(70)
    expect(median([60, 70, 80, 90])).toBe(75)
    expect(standardDeviation([10, 10, 10], false)).toBe(0)
    expect(standardDeviation([10, 20, 30], false)).toBe(10)

    const reg = linearRegression([
      { x: 0, y: 60 },
      { x: 1, y: 65 },
      { x: 2, y: 70 },
      { x: 3, y: 75 },
    ])
    expect(reg).not.toBeNull()
    expect(reg!.slope).toBe(5)
    expect(reg!.intercept).toBe(60)
    expect(reg!.rSquared).toBe(1)
    expect(reg!.predict(4)).toBe(80)

    const zeroBase = computeImprovement(0, 20)
    expect(zeroBase.percentagePointChange).toBe(20)
    expect(zeroBase.relativePercentChange).toBeNull()
  })

  it('enforces minimum sample thresholds in Weakness Detection and generates explainable forecasts', () => {
    const subjects: Subject[] = [
      { id: 's_math', profileId: 'prof_1', name: 'Mathematics', code: 'MATH', isDefault: true, color: '#8b5cf6', createdAt: '', updatedAt: '' },
      { id: 's_mr', profileId: 'prof_1', name: 'Marathi Grammar', code: 'MR', isDefault: true, color: '#22d3ee', createdAt: '', updatedAt: '' },
    ]
    const records: ExamWithResult[] = [
      makeRecord({
        id: 'r1',
        date: '2026-10-01',
        totalQuestions: 50,
        correct: 30,
        incorrect: 18,
        unattempted: 2,
        subjectBreakdowns: [
          { subjectId: 's_math', totalQuestions: 25, correct: 10, incorrect: 14, unattempted: 1, timeConsumedMinutes: 30 },
          { subjectId: 's_mr', totalQuestions: 25, correct: 20, incorrect: 4, unattempted: 1, timeConsumedMinutes: 12 },
        ],
      }),
      makeRecord({
        id: 'r2',
        date: '2026-10-10',
        totalQuestions: 50,
        correct: 34,
        incorrect: 14,
        unattempted: 2,
        subjectBreakdowns: [
          { subjectId: 's_math', totalQuestions: 25, correct: 12, incorrect: 12, unattempted: 1, timeConsumedMinutes: 28 },
          { subjectId: 's_mr', totalQuestions: 25, correct: 22, incorrect: 2, unattempted: 1, timeConsumedMinutes: 12 },
        ],
      }),
      makeRecord({
        id: 'r3',
        date: '2026-10-20',
        totalQuestions: 50,
        correct: 38,
        incorrect: 10,
        unattempted: 2,
        subjectBreakdowns: [
          { subjectId: 's_math', totalQuestions: 25, correct: 15, incorrect: 9, unattempted: 1, timeConsumedMinutes: 26 },
          { subjectId: 's_mr', totalQuestions: 25, correct: 23, incorrect: 1, unattempted: 1, timeConsumedMinutes: 11 },
        ],
      }),
    ]
    const mistakes: Mistake[] = [
      {
        id: 'm1',
        profileId: 'prof_1',
        subjectId: 's_math',
        questionRef: 'CI formula',
        incorrectResponse: 'SI',
        correctResponse: 'CI',
        category: 'conceptual_misunderstanding',
        explanation: '',
        correctionStrategy: '',
        status: 'open',
        occurrenceCount: 3,
        createdAt: '',
        updatedAt: '',
      },
    ]

    const subMetrics = computeSubjectMetrics(records, subjects)
    const weaknesses = detectWeaknesses(subMetrics, [], mistakes, { minSubjectQuestions: 15 })
    const mathWeak = weaknesses.find((w) => w.subjectId === 's_math')
    expect(mathWeak).toBeDefined()
    expect(mathWeak!.types).toContain('low_accuracy')
    expect(mathWeak!.types).toContain('repeated_conceptual_mistakes')
    expect(mathWeak!.confidence).not.toBe('insufficient_data')

    const insufficientSub = detectWeaknesses(subMetrics, [], [], { minSubjectQuestions: 200 })
    expect(insufficientSub.every((w) => w.severityLabel === 'insufficient')).toBe(true)

    const forecast = generateProgressForecast(records, subjects, 3)
    expect(forecast.sufficientData).toBe(true)
    expect(forecast.isEstimate).toBe(true)
    expect(forecast.trendDirection).toBe('improving')
    expect(forecast.scoreForecast!.low).toBeLessThanOrEqual(forecast.scoreForecast!.pointEstimate)
    expect(forecast.scoreForecast!.high).toBeGreaterThanOrEqual(forecast.scoreForecast!.pointEstimate)

    const rec = computeMistakeRecurrence(mistakes)
    expect(rec[0].category).toBe('conceptual_misunderstanding')
    expect(rec[0].totalOccurrences).toBe(3)
  })
})
