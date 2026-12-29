import type { ExamWithResult } from '../types/domain'
import { mean, roundTo, safePercent } from './math'
import { computeExamMetrics, sortExamsChronologically } from './metrics'

export type HistoryBucketMode = 'daily' | 'weekly' | 'monthly'

export interface HistorySummaryBucket {
  key: string
  label: string
  examCount: number
  totalQuestions: number
  attempted: number
  correct: number
  incorrect: number
  unattempted: number
  avgScorePct: number | null
  overallAccuracyPct: number | null
  bestScorePct: number | null
  lowestScorePct: number | null
  totalTimeMinutes: number
}

function getIsoWeekKey(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`)
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const dayNum = tmp.getUTCDay() || 7
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

export function filterExamsByDateRange(
  records: ExamWithResult[],
  startDate?: string,
  endDate?: string,
): ExamWithResult[] {
  return records.filter(({ exam }) => {
    if (startDate && exam.date < startDate) return false
    if (endDate && exam.date > endDate) return false
    return true
  })
}

export function aggregateHistoryBuckets(
  records: ExamWithResult[],
  mode: HistoryBucketMode,
): HistorySummaryBucket[] {
  const ordered = sortExamsChronologically(records)
  const groups = new Map<string, Array<ReturnType<typeof computeExamMetrics>>>()

  for (const { exam, result } of ordered) {
    const m = computeExamMetrics(exam, result)
    let key = exam.date
    if (mode === 'weekly') key = getIsoWeekKey(exam.date)
    else if (mode === 'monthly') key = exam.date.slice(0, 7)
    const list = groups.get(key) ?? []
    list.push(m)
    groups.set(key, list)
  }

  const buckets: HistorySummaryBucket[] = []
  for (const [key, list] of groups) {
    const totalQuestions = list.reduce((a, x) => a + x.totalQuestions, 0)
    const attempted = list.reduce((a, x) => a + x.attempted, 0)
    const correct = list.reduce((a, x) => a + x.correct, 0)
    const incorrect = list.reduce((a, x) => a + x.incorrect, 0)
    const unattempted = list.reduce((a, x) => a + x.unattempted, 0)
    const scores = list.map((x) => x.scorePct).filter((v): v is number => v !== null)
    const avgScore = mean(scores)
    const totalTimeMinutes = roundTo(list.reduce((a, x) => a + x.timeConsumedMinutes, 0), 2)

    let label = key
    if (mode === 'monthly') {
      const d = new Date(`${key}-01T00:00:00`)
      label = d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
    } else if (mode === 'daily') {
      const d = new Date(`${key}T00:00:00`)
      label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    }

    buckets.push({
      key,
      label,
      examCount: list.length,
      totalQuestions,
      attempted,
      correct,
      incorrect,
      unattempted,
      avgScorePct: avgScore === null ? null : roundTo(avgScore, 2),
      overallAccuracyPct: safePercent(correct, attempted, 2),
      bestScorePct: scores.length > 0 ? roundTo(Math.max(...scores), 2) : null,
      lowestScorePct: scores.length > 0 ? roundTo(Math.min(...scores), 2) : null,
      totalTimeMinutes,
    })
  }

  return buckets.sort((a, b) => b.key.localeCompare(a.key))
}
