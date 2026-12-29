import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  ClipboardPlus,
  Clock,
  FlaskConical,
  Minus,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react'
import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { computeConsistencyIndex, computeExamReadiness } from '../../analytics/intelligence'
import {
  computeAggregateMetrics,
  computeSubjectMetrics,
  computeTopicMetrics,
} from '../../analytics/metrics'
import { detectWeaknesses } from '../../analytics/weakness'
import {
  addDays,
  formatDayMonth,
  formatDuration,
  formatPercent,
  formatShortDate,
  formatSigned,
  todayDateString,
} from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  InfoNote,
  ProgressBar,
  SectionHeader,
  StatCard,
} from '../ui/Primitives'

export function CommandCenterView() {
  const profiles = useAppStore((s) => s.profiles)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const subjects = useAppStore((s) => s.subjects)
  const topics = useAppStore((s) => s.topics)
  const examRecords = useAppStore((s) => s.examRecords)
  const mistakes = useAppStore((s) => s.mistakes)
  const studySessions = useAppStore((s) => s.studySessions)
  const preferences = useAppStore((s) => s.preferences)
  const setRoute = useAppStore((s) => s.setRoute)
  const loadDemoWorkspace = useAppStore((s) => s.loadDemoWorkspace)

  const activeProfile = profiles.find((p) => p.id === activeProfileId)

  const analytics = useMemo(() => {
    const agg = computeAggregateMetrics(examRecords)
    const subMetrics = computeSubjectMetrics(examRecords, subjects)
    const topMetrics = computeTopicMetrics(examRecords, subjects, topics)
    const weaknesses = detectWeaknesses(subMetrics, topMetrics, mistakes, {
      minSubjectQuestions: preferences?.minSubjectQuestions ?? 15,
      minTopicQuestions: preferences?.minTopicQuestions ?? 8,
    })
    const consistency = computeConsistencyIndex(examRecords)
    const readiness = computeExamReadiness(
      examRecords,
      subjects,
      activeProfile?.targetScorePercentage ?? 85,
    )
    const last7Cutoff = addDays(todayDateString(), -6)
    const studyLast7Minutes = studySessions
      .filter((s) => s.date >= last7Cutoff)
      .reduce((acc, s) => acc + s.durationMinutes, 0)
    const openMistakes = mistakes.filter((m) => m.status !== 'resolved').length
    const chartData = agg.examSeries.map((e, i) => ({
      idx: i + 1,
      date: formatDayMonth(e.date),
      name: e.name,
      score: e.scorePct ?? 0,
      accuracy: e.accuracyPct ?? 0,
    }))
    return {
      agg,
      subMetrics,
      weaknesses,
      consistency,
      readiness,
      studyLast7Minutes,
      openMistakes,
      chartData,
    }
  }, [examRecords, subjects, topics, mistakes, studySessions, preferences, activeProfile])

  if (examRecords.length === 0) {
    return (
      <div className="space-y-5">
        <Card className="bg-surface border-border-subtle">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-accent-cyan">
                SHADOW IQ Command Center
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-ink mt-1 tracking-tight">
                Know Your Performance. Master Your Progress.
              </h2>
              <p className="text-sm text-ink-muted mt-1.5 max-w-xl leading-relaxed">
                Workspace <strong className="text-ink">{activeProfile?.name}</strong> is ready with{' '}
                {subjects.length} subjects configured and zero fabricated statistics. Record your first
                exam to activate real-time analytical intelligence.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <Button variant="primary" size="lg" onClick={() => setRoute('exams')}>
                <ClipboardPlus className="h-4 w-4" />
                Record First Exam
              </Button>
              <Button variant="outline" size="lg" onClick={() => void loadDemoWorkspace()}>
                <FlaskConical className="h-4 w-4" />
                Try Demo Workspace
              </Button>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Total Examinations" value="0" subtext="Awaiting real records" />
          <StatCard label="Questions Attempted" value="0" subtext="No data recorded yet" />
          <StatCard label="Overall Accuracy" value="—" subtext="Correct ÷ Attempted" tone="cyan" />
          <StatCard label="Average Score" value="—" subtext="Net Marks ÷ Max Marks" tone="violet" />
        </div>

        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="No Examination Data Recorded"
          description="SHADOW IQ never displays fake charts or simulated progress in your real workspace. Log an actual mock test in Examination Engine, or launch the clearly-labeled isolated [DEMO] workspace to explore every chart."
          action={
            <>
              <Button variant="primary" onClick={() => setRoute('exams')}>
                Open Examination Engine
              </Button>
              <Button variant="secondary" onClick={() => setRoute('profiles')}>
                Customize Subjects ({subjects.length})
              </Button>
            </>
          }
        />
      </div>
    )
  }

  const { agg, subMetrics, weaknesses, consistency, readiness, studyLast7Minutes, openMistakes, chartData } =
    analytics
  const scoreImp = agg.recentImprovementScore
  const actionableWeaknesses = weaknesses
    .filter((w) => w.severityLabel !== 'insufficient')
    .slice(0, 4)

  const TrendIcon =
    scoreImp.direction === 'up'
      ? ArrowUpRight
      : scoreImp.direction === 'down'
        ? ArrowDownRight
        : Minus

  return (
    <div className="space-y-5">
      {/* Hero Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Examinations"
          value={String(agg.examCount)}
          subtext={`${agg.totalQuestions.toLocaleString()} total questions`}
          icon={<Activity className="h-4 w-4" />}
        />
        <StatCard
          label="Questions Attempted"
          value={agg.totalAttempted.toLocaleString()}
          subtext={`Attempt rate ${formatPercent(agg.overallAttemptPct)}`}
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          label="Overall Accuracy"
          value={formatPercent(agg.overallAccuracyPct)}
          subtext={`${agg.totalCorrect} correct ÷ ${agg.totalAttempted} attempted`}
          tone="cyan"
        />
        <StatCard
          label="Average Score"
          value={formatPercent(agg.averageScorePct)}
          subtext={`Median ${formatPercent(agg.medianScorePct)} · Net ÷ Max`}
          tone="violet"
        />
        <StatCard
          label="Best Score"
          value={formatPercent(agg.highestScorePct)}
          subtext={agg.bestExam?.name ?? '—'}
          tone="emerald"
          icon={<Award className="h-4 w-4" />}
        />
        <StatCard
          label="Latest Score"
          value={formatPercent(agg.latestScorePct)}
          subtext={agg.latestExam ? formatShortDate(agg.latestExam.date) : '—'}
          badge={
            scoreImp.percentagePointChange !== null ? (
              <Badge
                tone={
                  scoreImp.direction === 'up'
                    ? 'emerald'
                    : scoreImp.direction === 'down'
                      ? 'rose'
                      : 'neutral'
                }
              >
                <TrendIcon className="h-3 w-3" />
                {formatSigned(scoreImp.percentagePointChange, 1, ' pts')}
              </Badge>
            ) : null
          }
        />
        <StatCard
          label="Recent Improvement"
          value={
            scoreImp.percentagePointChange !== null
              ? formatSigned(scoreImp.percentagePointChange, 1, ' pp')
              : '—'
          }
          subtext={
            scoreImp.relativePercentChange !== null
              ? `Relative: ${formatSigned(scoreImp.relativePercentChange, 1, '%')}`
              : 'Need ≥ 2 exams'
          }
          tone={
            scoreImp.direction === 'up'
              ? 'emerald'
              : scoreImp.direction === 'down'
                ? 'rose'
                : 'default'
          }
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Study Activity (7d)"
          value={formatDuration(studyLast7Minutes)}
          subtext={`${studySessions.length} logged session(s) total`}
          icon={<Clock className="h-4 w-4" />}
        />
      </div>

      {/* Trend Chart + Preparation Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 min-w-0">
          <SectionHeader
            title="Score vs Accuracy Trajectory"
            subtitle="Distinct metrics: Score % reflects Net Marks ÷ Max Marks (including negative penalties). Accuracy % reflects Correct ÷ Attempted."
            action={
              <Button size="sm" variant="outline" onClick={() => setRoute('lab')}>
                Open Lab
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            }
          />
          <div className="h-[240px] sm:h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  stroke="var(--siq-chart-text)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="var(--siq-chart-text)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--siq-chart-tooltip-bg)',
                    borderColor: 'var(--siq-border-strong)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--siq-ink)',
                  }}
                  formatter={(value, name) => [
                    `${Number(value).toFixed(1)}%`,
                    name === 'score' ? 'Score %' : 'Accuracy %',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="accuracy"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="url(#accGrad)"
                  animationDuration={250}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  fill="url(#scoreGrad)"
                  animationDuration={250}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex items-center gap-4 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#22d3ee]" /> Accuracy %
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#8b5cf6]" /> Score %
            </span>
          </div>
        </Card>

        {/* Preparation Status / Readiness Card */}
        <Card className="flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-dim inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-accent-cyan" />
                Preparation Status
              </span>
              <Badge tone={readiness.sufficientData ? 'cyan' : 'amber'}>
                {readiness.label}
              </Badge>
            </div>
            {readiness.sufficientData && readiness.readinessScore !== null ? (
              <div className="space-y-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-4xl font-bold text-ink tabular-nums">
                    {readiness.readinessScore.toFixed(0)}
                  </span>
                  <span className="text-sm text-ink-dim">/ 100 Readiness Index</span>
                </div>
                <ProgressBar value={readiness.readinessScore} color="#22d3ee" label="Readiness index" />
                <div className="space-y-2 pt-1">
                  {readiness.factors.map((f) => (
                    <div key={f.label} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-ink-muted">
                          {f.label} <span className="text-ink-dim">({Math.round(f.weight * 100)}%)</span>
                        </span>
                        <span className="font-mono text-ink font-medium">{f.score.toFixed(0)}</span>
                      </div>
                      <ProgressBar value={f.score} color="#8b5cf6" label={f.label} />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <InfoNote tone="warning">
                Record at least 2 examinations to calculate the explainable Readiness Indicator.
              </InfoNote>
            )}
          </div>
          <div className="space-y-2 pt-2 border-t border-border-subtle">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-muted">Consistency Index</span>
              <span className="font-mono font-medium text-ink">
                {consistency.score !== null ? `${consistency.score.toFixed(0)}/100` : 'Need ≥ 3 exams'}
              </span>
            </div>
            <p className="text-[10px] text-ink-dim leading-snug">
              Indicator is strictly analytical — never a guaranteed selection probability.
            </p>
          </div>
        </Card>
      </div>

      {/* Subject Overview + Weaknesses & Next Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <SectionHeader
            title="Subject Performance Overview"
            subtitle="Aggregated across recorded subject breakdowns."
            action={
              <Button size="sm" variant="ghost" onClick={() => setRoute('lab')}>
                Compare →
              </Button>
            }
          />
          {subMetrics.some((s) => s.totalQuestions > 0) ? (
            <div className="space-y-3">
              {subMetrics
                .filter((s) => s.totalQuestions > 0)
                .slice(0, 7)
                .map((s) => (
                  <div key={s.subjectId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-ink truncate">{s.subjectName}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-ink-dim text-[11px] font-mono">
                          {s.correct}/{s.attempted}
                        </span>
                        <span className="font-mono font-semibold text-ink w-12 text-right tabular-nums">
                          {formatPercent(s.accuracyPct)}
                        </span>
                      </div>
                    </div>
                    <ProgressBar value={s.accuracyPct ?? 0} color={s.color} label={s.subjectName} />
                  </div>
                ))}
            </div>
          ) : (
            <InfoNote>
              Add subject-wise breakdowns when recording examinations to unlock subject mastery rankings.
            </InfoNote>
          )}
        </Card>

        <Card className="space-y-4">
          <SectionHeader
            title="Priority Weaknesses & Next Actions"
            subtitle="Evidence-backed flags meeting minimum sample thresholds."
            action={
              <Button size="sm" variant="ghost" onClick={() => setRoute('planner')}>
                Study Plan →
              </Button>
            }
          />

          {actionableWeaknesses.length > 0 ? (
            <div className="space-y-2.5">
              {actionableWeaknesses.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl border border-border-subtle bg-surface-elevated p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      {w.topicName ? `${w.topicName} · ${w.subjectName}` : w.subjectName}
                    </span>
                    <Badge
                      tone={
                        w.severityLabel === 'critical'
                          ? 'rose'
                          : w.severityLabel === 'high'
                            ? 'amber'
                            : 'neutral'
                      }
                    >
                      {w.severityLabel}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-ink-muted leading-snug">{w.recommendedAction}</p>
                </div>
              ))}
            </div>
          ) : (
            <InfoNote>
              No high-confidence weaknesses flagged yet. Keep recording subject/topic breakdowns and
              mistakes to surface targeted actions.
            </InfoNote>
          )}

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border-subtle">
            <Button variant="secondary" size="sm" onClick={() => setRoute('mistakes')}>
              Review Mistakes ({openMistakes})
            </Button>
            <Button variant="primary" size="sm" onClick={() => setRoute('exams')}>
              <ClipboardPlus className="h-3.5 w-3.5" />
              Add Exam
            </Button>
          </div>
        </Card>
      </div>

      {/* Recent Exam History */}
      <Card>
        <SectionHeader
          title="Recent Examination History"
          subtitle="Click any record in Examination Engine to inspect breakdowns or edit."
          action={
            <Button size="sm" variant="outline" onClick={() => setRoute('history')}>
              Full History →
            </Button>
          }
        />
        <div className="divide-y divide-border-subtle">
          {agg.examSeries
            .slice()
            .reverse()
            .slice(0, 5)
            .map((e) => (
              <div
                key={e.examId}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink truncate">{e.name}</div>
                  <div className="text-[11px] text-ink-dim mt-0.5">
                    {formatShortDate(e.date)} · {e.correct}C / {e.incorrect}W / {e.unattempted}S of{' '}
                    {e.totalQuestions}
                    {e.negativePenaltyTotal > 0 ? ` · Penalty −${e.negativePenaltyTotal}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                  <div className="text-right">
                    <div className="text-violet-600 dark:text-violet-300 font-semibold">
                      {formatPercent(e.scorePct)}
                    </div>
                    <div className="text-[10px] text-ink-dim">
                      {e.netMarks}/{e.maxMarks}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-cyan-600 dark:text-cyan-300 font-semibold">
                      {formatPercent(e.accuracyPct)}
                    </div>
                    <div className="text-[10px] text-ink-dim">accuracy</div>
                  </div>
                </div>
              </div>
            ))}
        </div>
      </Card>
    </div>
  )
}
