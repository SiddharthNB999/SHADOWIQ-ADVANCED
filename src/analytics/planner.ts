import { addDays, generateId, nowIso, todayDateString } from '../lib/utils'
import type {
  ExamWithResult,
  Mistake,
  StudyPlan,
  StudySession,
  Subject,
  SubjectAllocation,
  Topic,
  TopicPriorityItem,
} from '../types/domain'
import { computeSubjectMetrics, computeTopicMetrics } from './metrics'
import { detectWeaknesses } from './weakness'

export interface GeneratedStudyPlanBundle {
  plan: StudyPlan
  dailyBreakdown: Array<{
    dayLabel: string
    date: string
    focus: string
    minutes: number
    type: 'study' | 'revision' | 'mistake_review' | 'practice_test'
  }>
  groundedSummary: string
}

/**
 * Generates an editable study plan grounded strictly in recorded exams, mistakes,
 * and subjects. Never invents study hours that the user has not recorded.
 */
export function generateAdaptiveStudyPlan(
  profileId: string,
  records: ExamWithResult[],
  subjects: Subject[],
  topics: Topic[],
  mistakes: Mistake[],
  sessions: StudySession[],
  dailyTargetMinutes = 120,
  minSubjectQuestions = 15,
  minTopicQuestions = 8,
): GeneratedStudyPlanBundle {
  const subMetrics = computeSubjectMetrics(records, subjects)
  const topMetrics = computeTopicMetrics(records, subjects, topics)
  const weaknesses = detectWeaknesses(subMetrics, topMetrics, mistakes, {
    minSubjectQuestions,
    minTopicQuestions,
  })

  const openMistakes = mistakes.filter((m) => m.status !== 'resolved')
  const weeklyTargetMinutes = dailyTargetMinutes * 7
  const mistakeReviewMinutesPerDay = openMistakes.length > 0 ? Math.min(40, Math.max(15, openMistakes.length * 5)) : 10
  const allocatableWeekly = Math.max(weeklyTargetMinutes - mistakeReviewMinutesPerDay * 7, 120)

  const weaknessBySubject = new Map(
    weaknesses.filter((w) => w.scope === 'subject').map((w) => [w.subjectId, w]),
  )

  const weights = subjects.map((s) => {
    const m = subMetrics.find((x) => x.subjectId === s.id)
    const wk = weaknessBySubject.get(s.id)
    const baseWeight = Math.max(5, s.weightage ?? 10)
    if (!m || m.totalQuestions === 0) {
      return { subject: s, weight: baseWeight * 1.15, priority: 'high' as const, reason: 'No exam data yet — establish a baseline.' }
    }
    if (wk && wk.severityLabel === 'critical') {
      return { subject: s, weight: baseWeight * 1.85, priority: 'critical' as const, reason: wk.reasons[0] ?? 'Critical weakness detected.' }
    }
    if (wk && wk.severityLabel === 'high') {
      return { subject: s, weight: baseWeight * 1.45, priority: 'high' as const, reason: wk.reasons[0] ?? 'Needs focused accuracy work.' }
    }
    if (wk && (wk.severityLabel === 'moderate' || wk.severityLabel === 'watch')) {
      return { subject: s, weight: baseWeight * 1.15, priority: 'medium' as const, reason: wk.reasons[0] ?? 'Moderate weakness to stabilize.' }
    }
    if (m.accuracyPct !== null && m.accuracyPct >= 85) {
      return { subject: s, weight: baseWeight * 0.7, priority: 'maintenance' as const, reason: `Strong accuracy (${m.accuracyPct.toFixed(1)}%) — maintain with spaced revision.` }
    }
    return { subject: s, weight: baseWeight, priority: 'medium' as const, reason: `Current accuracy ${m.accuracyPct !== null ? `${m.accuracyPct.toFixed(1)}%` : '—'} — steady practice.` }
  })

  const totalWeight = weights.reduce((a, w) => a + w.weight, 0) || 1
  const subjectAllocations: SubjectAllocation[] = weights
    .map((w) => ({
      subjectId: w.subject.id,
      weeklyMinutes: Math.round((w.weight / totalWeight) * allocatableWeekly / 5) * 5,
      priority: w.priority,
      reason: w.reason,
    }))
    .sort((a, b) => b.weeklyMinutes - a.weeklyMinutes)

  const topicPriorities: TopicPriorityItem[] = weaknesses
    .filter((w) => w.scope === 'topic' && w.topicId && w.severityLabel !== 'insufficient')
    .slice(0, 8)
    .map((w) => ({
      subjectId: w.subjectId,
      topicId: w.topicId!,
      priority: w.severityLabel === 'critical' ? 'critical' : w.severityLabel === 'high' ? 'high' : 'medium',
      reason: w.reasons[0] ?? 'Topic flagged by weakness engine.',
      suggestedMinutes: w.severityLabel === 'critical' ? 60 : w.severityLabel === 'high' ? 45 : 30,
    }))

  const practiceTestsPerWeek = records.length < 3 ? 2 : records.length < 8 ? 2 : 3
  const ts = nowIso()
  const plan: StudyPlan = {
    id: generateId('plan'),
    profileId,
    title:
      records.length === 0
        ? 'Baseline Foundation Plan'
        : 'Adaptive Performance Improvement Plan',
    dailyTargetMinutes,
    weeklyTargetMinutes,
    practiceTestsPerWeek,
    subjectAllocations,
    topicPriorities,
    mistakeReviewMinutesPerDay,
    notes:
      records.length === 0
        ? 'No examinations recorded yet. This starter plan balances default subject weightage. Record your first mock test to unlock adaptive targeting.'
        : `Generated from ${records.length} exam(s) and ${openMistakes.length} open mistake(s).`,
    isCustom: false,
    createdAt: ts,
    updatedAt: ts,
  }

  const today = todayDateString()
  const subName = new Map(subjects.map((s) => [s.id, s.name]))
  const topSubjects = subjectAllocations.slice(0, 4)

  const dailyBreakdown: GeneratedStudyPlanBundle['dailyBreakdown'] = Array.from(
    { length: 7 },
    (_, i) => {
      const date = addDays(today, i)
      const d = new Date(`${date}T00:00:00`)
      const dayLabel = d.toLocaleDateString('en-IN', { weekday: 'short' })
      if (i === 2 || i === 6) {
        return {
          dayLabel,
          date,
          focus: `Timed Practice Mock + Error Audit`,
          minutes: dailyTargetMinutes,
          type: 'practice_test',
        }
      }
      if (i === 4 && openMistakes.length > 0) {
        return {
          dayLabel,
          date,
          focus: `Mistake Log Review (${openMistakes.length} open items)`,
          minutes: dailyTargetMinutes,
          type: 'mistake_review',
        }
      }
      const chosen = topSubjects[i % Math.max(1, topSubjects.length)]
      return {
        dayLabel,
        date,
        focus: chosen ? `${subName.get(chosen.subjectId) ?? 'Core Subject'} Deep Focus` : 'Core Study',
        minutes: dailyTargetMinutes,
        type: i === 5 ? 'revision' : 'study',
      }
    },
  )

  const actualLast7Mins = sessions
    .filter((s) => s.date >= addDays(today, -6))
    .reduce((a, s) => a + s.durationMinutes, 0)

  const groundedSummary = `Target: ${dailyTargetMinutes}m/day (${weeklyTargetMinutes}m/week). Recorded study in last 7 days: ${actualLast7Mins}m. ${openMistakes.length} open mistake(s) scheduled for active review.`

  return { plan, dailyBreakdown, groundedSummary }
}
