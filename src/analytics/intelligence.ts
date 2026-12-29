import type {
  ExamWithResult,
  Mistake,
  MistakeCategory,
  RevisionRecord,
  StudySession,
  Subject,
} from '../types/domain'
import { clamp, pearsonCorrelation, roundTo } from './math'
import { computeAggregateMetrics, computeSubjectMetrics, sortExamsChronologically } from './metrics'

export interface ConsistencyIndexResult {
  score: number | null // 0–100
  label: 'High Stability' | 'Moderate Stability' | 'Volatile' | 'Insufficient Data'
  scoreStdDev: number | null
  variabilityPct: number | null
  explanation: string
}

export interface SubjectMasteryItem {
  subjectId: string
  subjectName: string
  subjectCode: string
  color: string
  masteryIndex: number | null // 0–100
  level: 'Mastered' | 'Strong' | 'Developing' | 'Needs Work' | 'Insufficient Data'
  accuracyPct: number | null
  sampleConfidencePct: number
  trendDelta: number | null
  attempted: number
}

export type SpeedQuadrant =
  | 'fast_accurate'
  | 'slow_accurate'
  | 'fast_careless'
  | 'slow_struggling'
  | 'no_data'

export interface SpeedEfficiencyItem {
  examId: string
  name: string
  date: string
  avgSecondsPerAttempted: number
  accuracyPct: number
  quadrant: SpeedQuadrant
}

export interface RetentionObservation {
  subjectId: string
  subjectName: string
  topicId?: string
  observations: number
  firstAccuracy: number
  latestAccuracy: number
  delta: number
  status: 'retained_improved' | 'stable' | 'declining' | 'insufficient_data'
}

export interface MistakeRecurrenceItem {
  category: MistakeCategory
  mistakeEntries: number
  totalOccurrences: number
  unresolvedCount: number
  resolvedCount: number
  resolutionRatePct: number
  trend: 'recurring' | 'improving' | 'contained'
}

export interface StudyEfficiencyResult {
  sufficientData: boolean
  pairedObservations: number
  totalRecordedMinutes: number
  correlationR: number | null
  interpretation: string
  caveat: string
}

export interface ReadinessFactor {
  label: string
  score: number // 0–100
  weight: number
  detail: string
}

export interface ExamReadinessResult {
  sufficientData: boolean
  readinessScore: number | null // 0–100
  label: 'Exam Ready' | 'Progressing Well' | 'Building Foundation' | 'Early Stage' | 'Insufficient Data'
  targetScorePct: number
  factors: ReadinessFactor[]
  disclaimer: string
}

export function computeConsistencyIndex(records: ExamWithResult[]): ConsistencyIndexResult {
  const agg = computeAggregateMetrics(records)
  if (agg.examCount < 3 || agg.scoreStdDev === null) {
    return {
      score: null,
      label: 'Insufficient Data',
      scoreStdDev: agg.scoreStdDev,
      variabilityPct: agg.performanceVariabilityPct,
      explanation: `Need at least 3 exams (${agg.examCount} recorded) to compute reliable consistency.`,
    }
  }
  // Map SD from 0..25 percentage points onto 100..0 stability score
  const score = roundTo(clamp(100 - agg.scoreStdDev * 4, 0, 100), 1)
  const label: ConsistencyIndexResult['label'] =
    score >= 75 ? 'High Stability' : score >= 50 ? 'Moderate Stability' : 'Volatile'
  return {
    score,
    label,
    scoreStdDev: agg.scoreStdDev,
    variabilityPct: agg.performanceVariabilityPct,
    explanation: `Score standard deviation is ±${agg.scoreStdDev.toFixed(1)} pts across ${agg.examCount} exams. Higher consistency indicates more predictable exam-day performance.`,
  }
}

export function computeSubjectMastery(
  records: ExamWithResult[],
  subjects: Subject[],
  minQuestions = 15,
): SubjectMasteryItem[] {
  const subMetrics = computeSubjectMetrics(records, subjects)
  return subMetrics.map((s) => {
    const sampleConfidence = clamp(s.attempted / (minQuestions * 2), 0, 1)
    if (s.attempted < minQuestions || s.accuracyPct === null) {
      return {
        subjectId: s.subjectId,
        subjectName: s.subjectName,
        subjectCode: s.subjectCode,
        color: s.color,
        masteryIndex: null,
        level: 'Insufficient Data',
        accuracyPct: s.accuracyPct,
        sampleConfidencePct: roundTo(sampleConfidence * 100, 0),
        trendDelta: s.accuracyTrendDelta,
        attempted: s.attempted,
      }
    }
    const recent = s.recentAccuracyPct ?? s.accuracyPct
    const attemptFactor = s.attemptPct ?? 80
    // Weighted: 50% overall accuracy, 30% recent accuracy, 15% attempt coverage, 5% sample depth
    const rawIndex =
      s.accuracyPct * 0.5 + recent * 0.3 + attemptFactor * 0.15 + sampleConfidence * 100 * 0.05
    const masteryIndex = roundTo(clamp(rawIndex, 0, 100), 1)
    const level: SubjectMasteryItem['level'] =
      masteryIndex >= 85
        ? 'Mastered'
        : masteryIndex >= 72
          ? 'Strong'
          : masteryIndex >= 55
            ? 'Developing'
            : 'Needs Work'
    return {
      subjectId: s.subjectId,
      subjectName: s.subjectName,
      subjectCode: s.subjectCode,
      color: s.color,
      masteryIndex,
      level,
      accuracyPct: s.accuracyPct,
      sampleConfidencePct: roundTo(sampleConfidence * 100, 0),
      trendDelta: s.accuracyTrendDelta,
      attempted: s.attempted,
    }
  })
}

export function computeSpeedEfficiency(
  records: ExamWithResult[],
  targetSecondsPerQuestion = 54,
  targetAccuracyPct = 75,
): {
  items: SpeedEfficiencyItem[]
  speedAccuracyCorrelationR: number | null
  insight: string
} {
  const agg = computeAggregateMetrics(records)
  const items: SpeedEfficiencyItem[] = []
  const xs: number[] = []
  const ys: number[] = []

  for (const e of agg.examSeries) {
    if (e.avgSecondsPerAttempted === null || e.accuracyPct === null) continue
    xs.push(e.avgSecondsPerAttempted)
    ys.push(e.accuracyPct)
    const fast = e.avgSecondsPerAttempted <= targetSecondsPerQuestion
    const accurate = e.accuracyPct >= targetAccuracyPct
    const quadrant: SpeedQuadrant =
      fast && accurate
        ? 'fast_accurate'
        : !fast && accurate
          ? 'slow_accurate'
          : fast && !accurate
            ? 'fast_careless'
            : 'slow_struggling'
    items.push({
      examId: e.examId,
      name: e.name,
      date: e.date,
      avgSecondsPerAttempted: e.avgSecondsPerAttempted,
      accuracyPct: e.accuracyPct,
      quadrant,
    })
  }

  const r = pearsonCorrelation(xs, ys)
  let insight = 'Record at least 3 exams with time consumed to measure how solving speed relates to accuracy.'
  if (r !== null) {
    if (r >= 0.45) {
      insight = `Positive speed-accuracy correlation (r = ${r.toFixed(2)}): taking slightly more time per question is associated with higher accuracy. Avoid rushing.`
    } else if (r <= -0.45) {
      insight = `Negative speed-accuracy correlation (r = ${r.toFixed(2)}): faster exams are also your more accurate exams, suggesting growing fluency.`
    } else {
      insight = `Weak speed-accuracy correlation (r = ${r.toFixed(2)}): accuracy appears driven more by conceptual mastery than pacing alone.`
    }
  }

  return { items, speedAccuracyCorrelationR: r, insight }
}

export function computeRetentionAnalysis(
  revisions: RevisionRecord[],
  subjects: Subject[],
): RetentionObservation[] {
  const sMap = new Map(subjects.map((s) => [s.id, s.name]))
  const completed = revisions
    .filter((r) => r.status === 'completed' && r.accuracyAfter !== undefined)
    .sort((a, b) => (a.completedDate ?? a.scheduledDate).localeCompare(b.completedDate ?? b.scheduledDate))

  const groups = new Map<string, RevisionRecord[]>()
  for (const rev of completed) {
    const key = `${rev.subjectId}|${rev.topicId ?? 'general'}`
    const list = groups.get(key) ?? []
    list.push(rev)
    groups.set(key, list)
  }

  const results: RetentionObservation[] = []
  for (const [key, list] of groups) {
    const [subjectId, topicKey] = key.split('|')
    const first = list[0].accuracyBefore ?? list[0].accuracyAfter ?? 0
    const latest = list[list.length - 1].accuracyAfter ?? first
    const delta = roundTo(latest - first, 1)
    const status: RetentionObservation['status'] =
      list.length < 2
        ? 'insufficient_data'
        : delta >= 5
          ? 'retained_improved'
          : delta <= -5
            ? 'declining'
            : 'stable'
    results.push({
      subjectId,
      subjectName: sMap.get(subjectId) ?? 'Unknown',
      topicId: topicKey === 'general' ? undefined : topicKey,
      observations: list.length,
      firstAccuracy: roundTo(first, 1),
      latestAccuracy: roundTo(latest, 1),
      delta,
      status,
    })
  }
  return results
}

export function computeMistakeRecurrence(mistakes: Mistake[]): MistakeRecurrenceItem[] {
  const map = new Map<MistakeCategory, { entries: number; occ: number; open: number; resolved: number }>()
  for (const m of mistakes) {
    const cur = map.get(m.category) ?? { entries: 0, occ: 0, open: 0, resolved: 0 }
    cur.entries += 1
    cur.occ += m.occurrenceCount
    if (m.status === 'resolved') cur.resolved += 1
    else cur.open += 1
    map.set(m.category, cur)
  }

  const list: MistakeRecurrenceItem[] = []
  for (const [category, stats] of map) {
    const resRate = roundTo((stats.resolved / Math.max(1, stats.entries)) * 100, 1)
    const trend: MistakeRecurrenceItem['trend'] =
      stats.open >= 2 || (stats.occ >= 3 && resRate < 50)
        ? 'recurring'
        : resRate >= 70
          ? 'improving'
          : 'contained'
    list.push({
      category,
      mistakeEntries: stats.entries,
      totalOccurrences: stats.occ,
      unresolvedCount: stats.open,
      resolvedCount: stats.resolved,
      resolutionRatePct: resRate,
      trend,
    })
  }
  return list.sort((a, b) => b.totalOccurrences - a.totalOccurrences)
}

export function computeStudyEfficiency(
  records: ExamWithResult[],
  sessions: StudySession[],
): StudyEfficiencyResult {
  const totalRecordedMinutes = roundTo(
    sessions.reduce((acc, s) => acc + s.durationMinutes, 0),
    0,
  )
  const ordered = sortExamsChronologically(records)
  const agg = computeAggregateMetrics(ordered)
  const caveat =
    'Correlation is not causation: other factors such as paper difficulty, fatigue, and prior familiarity affect score changes.'

  if (agg.examSeries.length < 4 || sessions.length < 3) {
    return {
      sufficientData: false,
      pairedObservations: 0,
      totalRecordedMinutes,
      correlationR: null,
      interpretation:
        'Log at least 3 study sessions and 4 exams to examine the relationship between study time and subsequent score deltas.',
      caveat,
    }
  }

  // Pair each exam transition (prev -> current) with recorded study minutes between their dates
  const studyMinsBetween: number[] = []
  const scoreDeltas: number[] = []
  for (let i = 1; i < agg.examSeries.length; i++) {
    const prev = agg.examSeries[i - 1]
    const curr = agg.examSeries[i]
    if (prev.scorePct === null || curr.scorePct === null) continue
    const mins = sessions
      .filter((s) => s.date > prev.date && s.date <= curr.date)
      .reduce((a, s) => a + s.durationMinutes, 0)
    studyMinsBetween.push(mins)
    scoreDeltas.push(curr.scorePct - prev.scorePct)
  }

  const r = pearsonCorrelation(studyMinsBetween, scoreDeltas)
  let interpretation = 'Not enough paired exam intervals to compute correlation.'
  if (r !== null) {
    if (r >= 0.4) {
      interpretation = `Moderate positive correlation (r = ${r.toFixed(2)}): intervals with more recorded study minutes coincided with larger score gains.`
    } else if (r <= -0.3) {
      interpretation = `Negative correlation observed (r = ${r.toFixed(2)}): higher logged hours did not coincide with higher score jumps — consider shifting toward mistake review and active recall.`
    } else {
      interpretation = `Weak linear correlation (r = ${r.toFixed(2)}): study quality and topic targeting matter more than raw logged minutes.`
    }
  }

  return {
    sufficientData: r !== null,
    pairedObservations: studyMinsBetween.length,
    totalRecordedMinutes,
    correlationR: r,
    interpretation,
    caveat,
  }
}

export function computeExamReadiness(
  records: ExamWithResult[],
  subjects: Subject[],
  targetScorePct = 85,
): ExamReadinessResult {
  const agg = computeAggregateMetrics(records)
  const consistency = computeConsistencyIndex(records)
  const subMetrics = computeSubjectMetrics(records, subjects)
  const disclaimer =
    'Explainable readiness indicator derived from score level, consistency, syllabus coverage, and subject floor. Never a guaranteed probability of selection.'

  if (agg.examCount < 2 || agg.averageScorePct === null) {
    return {
      sufficientData: false,
      readinessScore: null,
      label: 'Insufficient Data',
      targetScorePct,
      factors: [],
      disclaimer,
    }
  }

  const recentScores = agg.examSeries
    .slice(-3)
    .map((e) => e.scorePct)
    .filter((v): v is number => v !== null)
  const recentAvg =
    recentScores.length > 0
      ? recentScores.reduce((a, b) => a + b, 0) / recentScores.length
      : agg.averageScorePct

  const scoreRatio = clamp((recentAvg / Math.max(1, targetScorePct)) * 100, 0, 100)
  const consistencyScore = consistency.score ?? 50
  const coveredSubjects = subMetrics.filter((s) => s.totalQuestions >= 5).length
  const coverageScore =
    subjects.length > 0 ? clamp((coveredSubjects / subjects.length) * 100, 0, 100) : 0

  const testedAccs = subMetrics
    .filter((s) => s.attempted >= 10 && s.accuracyPct !== null)
    .map((s) => s.accuracyPct!)
  const weakestFloor = testedAccs.length > 0 ? Math.min(...testedAccs) : recentAvg
  const floorScore = clamp(weakestFloor, 0, 100)

  const factors: ReadinessFactor[] = [
    {
      label: 'Score vs Target',
      score: roundTo(scoreRatio, 1),
      weight: 0.4,
      detail: `Recent 3-exam average ${recentAvg.toFixed(1)}% vs target ${targetScorePct}%.`,
    },
    {
      label: 'Consistency',
      score: roundTo(consistencyScore, 1),
      weight: 0.2,
      detail:
        consistency.score !== null
          ? `Stability index ${consistency.score.toFixed(0)}/100 (SD ±${consistency.scoreStdDev?.toFixed(1)}).`
          : 'Neutral baseline until 3+ exams are logged.',
    },
    {
      label: 'Subject Coverage',
      score: roundTo(coverageScore, 1),
      weight: 0.2,
      detail: `${coveredSubjects}/${subjects.length} subjects practiced (≥5 questions each).`,
    },
    {
      label: 'Weakest Subject Floor',
      score: roundTo(floorScore, 1),
      weight: 0.2,
      detail: `Lowest tested subject accuracy is ${weakestFloor.toFixed(1)}%.`,
    },
  ]

  const total = roundTo(
    factors.reduce((acc, f) => acc + f.score * f.weight, 0),
    1,
  )
  const label: ExamReadinessResult['label'] =
    total >= 82
      ? 'Exam Ready'
      : total >= 68
        ? 'Progressing Well'
        : total >= 50
          ? 'Building Foundation'
          : 'Early Stage'

  return {
    sufficientData: true,
    readinessScore: total,
    label,
    targetScorePct,
    factors,
    disclaimer,
  }
}
