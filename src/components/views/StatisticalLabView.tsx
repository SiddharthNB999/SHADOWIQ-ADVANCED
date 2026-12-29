import { AlertTriangle, BarChart3, Gauge, Layers, Zap } from 'lucide-react'
import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import {
  computeConsistencyIndex,
  computeRetentionAnalysis,
  computeSpeedEfficiency,
  computeStudyEfficiency,
  computeSubjectMastery,
} from '../../analytics/intelligence'
import {
  computeAggregateMetrics,
  computeSubjectMetrics,
  computeTopicMetrics,
} from '../../analytics/metrics'
import { detectWeaknesses, WEAKNESS_TYPE_LABELS } from '../../analytics/weakness'
import { formatDayMonth, formatPercent, formatSecondsPerQuestion, formatSigned } from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import {
  Badge,
  Card,
  EmptyState,
  InfoNote,
  ProgressBar,
  SectionHeader,
  StatCard,
} from '../ui/Primitives'

function buildBins(values: number[], labels: string[], edges: number[]) {
  const counts = labels.map((label) => ({ range: label, count: 0 }))
  for (const v of values) {
    let placed = false
    for (let i = 0; i < edges.length; i++) {
      if (v <= edges[i]) {
        counts[i].count += 1
        placed = true
        break
      }
    }
    if (!placed) counts[counts.length - 1].count += 1
  }
  return counts
}

export function StatisticalLabView() {
  const examRecords = useAppStore((s) => s.examRecords)
  const subjects = useAppStore((s) => s.subjects)
  const topics = useAppStore((s) => s.topics)
  const mistakes = useAppStore((s) => s.mistakes)
  const revisions = useAppStore((s) => s.revisions)
  const studySessions = useAppStore((s) => s.studySessions)
  const preferences = useAppStore((s) => s.preferences)

  const minSub = preferences?.minSubjectQuestions ?? 15
  const minTop = preferences?.minTopicQuestions ?? 8

  const data = useMemo(() => {
    const agg = computeAggregateMetrics(examRecords)
    const subMetrics = computeSubjectMetrics(examRecords, subjects)
    const topMetrics = computeTopicMetrics(examRecords, subjects, topics)
    const weaknesses = detectWeaknesses(subMetrics, topMetrics, mistakes, {
      minSubjectQuestions: minSub,
      minTopicQuestions: minTop,
    })
    const consistency = computeConsistencyIndex(examRecords)
    const mastery = computeSubjectMastery(examRecords, subjects, minSub)
    const speed = computeSpeedEfficiency(examRecords)
    const retention = computeRetentionAnalysis(revisions, subjects)
    const studyEff = computeStudyEfficiency(examRecords, studySessions)

    const trendData = agg.examSeries.map((e, i) => ({
      date: formatDayMonth(e.date),
      name: e.name,
      score: e.scorePct ?? 0,
      accuracy: e.accuracyPct ?? 0,
      rollingScore: agg.rollingScoreAvg3[i] ?? null,
    }))

    const scoreDist = buildBins(
      agg.examSeries.map((e) => e.scorePct ?? 0),
      ['<40%', '40–55%', '55–70%', '70–85%', '85–100%'],
      [39.99, 55, 70, 85],
    )
    const accDist = buildBins(
      agg.examSeries.map((e) => e.accuracyPct ?? 0),
      ['<50%', '50–65%', '65–80%', '80–90%', '90–100%'],
      [49.99, 65, 80, 90],
    )

    const subjectBarData = subMetrics
      .filter((s) => s.totalQuestions > 0)
      .map((s) => ({
        name: s.subjectCode,
        fullName: s.subjectName,
        accuracy: s.accuracyPct ?? 0,
        attempt: s.attemptPct ?? 0,
        color: s.color,
      }))

    return {
      agg,
      subMetrics,
      topMetrics,
      weaknesses,
      consistency,
      mastery,
      speed,
      retention,
      studyEff,
      trendData,
      scoreDist,
      accDist,
      subjectBarData,
    }
  }, [examRecords, subjects, topics, mistakes, revisions, studySessions, minSub, minTop])

  if (examRecords.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-6 w-6" />}
        title="Statistical Lab Needs Examination Data"
        description="Record at least one exam to inspect distributions, trends, rolling averages, subject comparisons, speed-accuracy scatter plots, and threshold-gated weakness analysis."
      />
    )
  }

  const {
    agg,
    subMetrics,
    topMetrics,
    weaknesses,
    consistency,
    mastery,
    speed,
    retention,
    studyEff,
    trendData,
    scoreDist,
    accDist,
    subjectBarData,
  } = data

  const activeWeaknesses = weaknesses.filter((w) => w.severityLabel !== 'insufficient')
  const insufficientWeaknesses = weaknesses.filter((w) => w.severityLabel === 'insufficient')

  return (
    <div className="space-y-5">
      {/* Statistical Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Mean / Median Score"
          value={formatPercent(agg.averageScorePct)}
          subtext={`Median: ${formatPercent(agg.medianScorePct)}`}
          tone="violet"
        />
        <StatCard
          label="Score Range"
          value={`${agg.lowestScorePct?.toFixed(0) ?? '—'}–${agg.highestScorePct?.toFixed(0) ?? '—'}%`}
          subtext={`SD: ±${agg.scoreStdDev?.toFixed(1) ?? '—'} pts`}
        />
        <StatCard
          label="Consistency Index"
          value={consistency.score !== null ? `${consistency.score.toFixed(0)}/100` : '—'}
          subtext={consistency.label}
          tone="cyan"
          icon={<Gauge className="h-4 w-4" />}
        />
        <StatCard
          label="Variability (CV%)"
          value={formatPercent(agg.performanceVariabilityPct)}
          subtext={
            agg.avgSecondsPerAttempted !== null
              ? `Avg speed: ${formatSecondsPerQuestion(agg.avgSecondsPerAttempted)}/Q`
              : 'Need ≥ 2 exams'
          }
          icon={<Zap className="h-4 w-4" />}
        />
      </div>

      {/* Rolling Trend Chart */}
      <Card>
        <SectionHeader
          title="Performance Trend & 3-Exam Rolling Average"
          subtitle="Tracks net score %, accuracy %, and smoothed rolling mean to filter single-exam noise."
        />
        <div className="h-[250px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" stroke="var(--siq-chart-text)" fontSize={11} tickLine={false} />
              <YAxis
                stroke="var(--siq-chart-text)"
                fontSize={11}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--siq-chart-tooltip-bg)',
                  borderColor: 'var(--siq-border-strong)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: 'var(--siq-ink)',
                }}
              />
              <Line type="monotone" dataKey="score" name="Score %" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 3 }} animationDuration={250} />
              <Line type="monotone" dataKey="accuracy" name="Accuracy %" stroke="#22d3ee" strokeWidth={2} dot={{ r: 3 }} animationDuration={250} />
              <Line
                type="monotone"
                dataKey="rollingScore"
                name="3-Exam Rolling Score %"
                stroke="#10b981"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                animationDuration={250}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <InfoNote className="mt-3">
          <strong>What this chart shows:</strong> Purple tracks net score percentage per test (after
          negative penalties). Cyan tracks answer accuracy on attempted questions. The dashed green
          line smooths short-term swings over a 3-exam window so true upward or downward drift stands out.
        </InfoNote>
      </Card>

      {/* Distributions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <SectionHeader title="Score Distribution" subtitle="Count of examinations falling in each net score band." />
          <div className="h-[200px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreDist} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="range" stroke="var(--siq-chart-text)" fontSize={10} tickLine={false} />
                <YAxis stroke="var(--siq-chart-text)" fontSize={11} allowDecimals={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--siq-chart-tooltip-bg)',
                    borderColor: 'var(--siq-border-strong)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--siq-ink)',
                  }}
                />
                <Bar dataKey="count" name="Exams" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-ink-muted mt-2">
            A tight cluster in higher bands signals repeatable readiness. Wide spread means exam
            difficulty or guessing strongly moves your net score.
          </p>
        </Card>

        <Card>
          <SectionHeader title="Accuracy Distribution" subtitle="Count of exams by correct-to-attempted ratio." />
          <div className="h-[200px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={accDist} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="range" stroke="var(--siq-chart-text)" fontSize={10} tickLine={false} />
                <YAxis stroke="var(--siq-chart-text)" fontSize={11} allowDecimals={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--siq-chart-tooltip-bg)',
                    borderColor: 'var(--siq-border-strong)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--siq-ink)',
                  }}
                />
                <Bar dataKey="count" name="Exams" fill="#22d3ee" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-ink-muted mt-2">
            High accuracy with a lower score distribution indicates conservative skipping — you may
            safely gain marks by expanding syllabus coverage.
          </p>
        </Card>
      </div>

      {/* Subject Comparison & Mastery */}
      <Card>
        <SectionHeader
          title="Subject Comparison & Mastery Index"
          subtitle={`Weighted mastery index requires ≥ ${minSub} attempted questions per subject.`}
        />
        {subjectBarData.length > 0 ? (
          <>
            <div className="h-[230px] w-full min-w-0 mb-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectBarData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--siq-chart-text)" fontSize={11} tickLine={false} />
                  <YAxis
                    stroke="var(--siq-chart-text)"
                    fontSize={11}
                    tickLine={false}
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--siq-chart-tooltip-bg)',
                      borderColor: 'var(--siq-border-strong)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--siq-ink)',
                    }}
                    formatter={(value, _name, item) => [
                      `${Number(value).toFixed(1)}%`,
                      (item.payload as { fullName: string }).fullName,
                    ]}
                  />
                  <Bar dataKey="accuracy" radius={[6, 6, 0, 0]}>
                    {subjectBarData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {mastery
                .filter((m) => m.attempted > 0)
                .map((m) => {
                  const subRow = subMetrics.find((s) => s.subjectId === m.subjectId)
                  return (
                    <div
                      key={m.subjectId}
                      className="rounded-xl border border-border-subtle bg-surface-elevated p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink truncate">{m.subjectName}</span>
                        <Badge
                          tone={
                            m.level === 'Mastered'
                              ? 'emerald'
                              : m.level === 'Strong'
                                ? 'cyan'
                                : m.level === 'Developing'
                                  ? 'amber'
                                  : m.level === 'Needs Work'
                                    ? 'rose'
                                    : 'neutral'
                          }
                        >
                          {m.level}
                        </Badge>
                      </div>
                      <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
                        <span className="text-ink-dim">Mastery:</span>
                        <span className="text-ink font-semibold">
                          {m.masteryIndex !== null ? `${m.masteryIndex.toFixed(1)}/100` : 'Insufficient data'}
                        </span>
                      </div>
                      <ProgressBar value={m.masteryIndex ?? 0} color={m.color} label={m.subjectName} />
                      <div className="flex items-center justify-between text-[10px] text-ink-dim font-mono">
                        <span>Acc: {formatPercent(m.accuracyPct)}</span>
                        <span>n={m.attempted}</span>
                        <span>
                          Δ {subRow?.accuracyTrendDelta !== null && subRow?.accuracyTrendDelta !== undefined
                            ? formatSigned(subRow.accuracyTrendDelta, 1, 'pp')
                            : '—'}
                        </span>
                      </div>
                    </div>
                  )
                })}
            </div>
          </>
        ) : (
          <InfoNote>
            No subject-wise breakdown data yet. Edit an exam or record a new one with per-subject counts.
          </InfoNote>
        )}
      </Card>

      {/* Speed vs Accuracy */}
      <Card>
        <SectionHeader
          title="Speed vs Accuracy Analysis"
          subtitle="Evaluates solving pace alongside accuracy rather than rewarding speed alone."
        />
        {speed.items.length > 0 ? (
          <>
            <div className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: -16, bottom: 8 }}>
                  <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="avgSecondsPerAttempted"
                    name="Sec/Q"
                    unit="s"
                    stroke="var(--siq-chart-text)"
                    fontSize={11}
                  />
                  <YAxis
                    type="number"
                    dataKey="accuracyPct"
                    name="Accuracy"
                    unit="%"
                    domain={[0, 100]}
                    stroke="var(--siq-chart-text)"
                    fontSize={11}
                  />
                  <ZAxis range={[70, 70]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    contentStyle={{
                      backgroundColor: 'var(--siq-chart-tooltip-bg)',
                      borderColor: 'var(--siq-border-strong)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--siq-ink)',
                    }}
                  />
                  <Scatter name="Exams" data={speed.items} fill="#22d3ee" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <InfoNote className="mt-3">
              <strong>Speed Insight:</strong> {speed.insight} Ideal quadrant is upper-left (low
              seconds per question, high accuracy).
            </InfoNote>
          </>
        ) : (
          <InfoNote>Record time consumed per exam to view speed-vs-accuracy clustering.</InfoNote>
        )}
      </Card>

      {/* Weakness Detection Engine */}
      <Card>
        <SectionHeader
          title="Weakness Detection Engine"
          subtitle={`Minimum thresholds: ${minSub} attempts/subject, ${minTop} attempts/topic. Insufficient samples are explicitly flagged.`}
        />
        {activeWeaknesses.length > 0 ? (
          <div className="space-y-2.5 mb-4">
            {activeWeaknesses.map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                    <span className="text-sm font-semibold text-ink">
                      {w.topicName ? `${w.topicName} (${w.subjectName})` : w.subjectName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge
                      tone={
                        w.severityLabel === 'critical'
                          ? 'rose'
                          : w.severityLabel === 'high'
                            ? 'amber'
                            : 'neutral'
                      }
                    >
                      Severity {w.severityScore}
                    </Badge>
                    <Badge tone="cyan">{w.confidence} confidence (n={w.sampleSize})</Badge>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {w.types.map((t) => (
                    <Badge key={t} tone="violet">
                      {WEAKNESS_TYPE_LABELS[t]}
                    </Badge>
                  ))}
                </div>
                <ul className="text-xs text-ink-muted list-disc pl-4 space-y-0.5">
                  {w.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
                <p className="text-xs font-medium text-cyan-600 dark:text-cyan-300">
                  → {w.recommendedAction}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <InfoNote className="mb-3">
            No weakness flags currently meet both error criteria and minimum sample thresholds.
          </InfoNote>
        )}

        {insufficientWeaknesses.length > 0 ? (
          <InfoNote tone="warning">
            <strong>Insufficient Data Warnings ({insufficientWeaknesses.length}):</strong>{' '}
            {insufficientWeaknesses
              .slice(0, 5)
              .map((w) => `${w.topicName ?? w.subjectName} (${w.sampleSize}/${w.minThreshold})`)
              .join(', ')}
            . More attempts required before labeling these weak.
          </InfoNote>
        ) : null}
      </Card>

      {/* Topic Table + Retention + Study Efficiency */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <SectionHeader
            title="Topic-wise Breakdown"
            subtitle="Granular accuracy across recorded topics."
          />
          {topMetrics.length > 0 ? (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-xs text-left">
                <thead className="text-[10px] uppercase tracking-wider text-ink-dim border-b border-border-subtle">
                  <tr>
                    <th className="py-2 px-1">Topic</th>
                    <th className="py-2 px-1 text-right">Attempts</th>
                    <th className="py-2 px-1 text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {topMetrics.map((t) => (
                    <tr key={t.topicId}>
                      <td className="py-2 px-1">
                        <div className="font-medium text-ink">{t.topicName}</div>
                        <div className="text-[10px] text-ink-dim">{t.subjectName}</div>
                      </td>
                      <td className="py-2 px-1 text-right font-mono text-ink-muted">{t.attempted}</td>
                      <td className="py-2 px-1 text-right font-mono font-semibold text-cyan-600 dark:text-cyan-300">
                        {formatPercent(t.accuracyPct)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <InfoNote>
              Add topic-wise breakdowns inside Examination Engine to compare individual topics.
            </InfoNote>
          )}
        </Card>

        <Card className="space-y-4">
          <SectionHeader
            title="Retention & Study Efficiency"
            subtitle="Requires repeated revision observations and logged study sessions."
          />

          <div className="space-y-2">
            <div className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-accent-cyan" /> Retention Analysis
            </div>
            {retention.length > 0 ? (
              <div className="space-y-2">
                {retention.map((r) => (
                  <div
                    key={`${r.subjectId}-${r.topicId ?? 'g'}`}
                    className="rounded-xl border border-border-subtle bg-surface-elevated p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-ink truncate">{r.subjectName}</div>
                      <div className="text-[10px] text-ink-dim">
                        {r.observations} observations · {r.firstAccuracy}% → {r.latestAccuracy}%
                      </div>
                    </div>
                    <Badge
                      tone={
                        r.status === 'retained_improved'
                          ? 'emerald'
                          : r.status === 'declining'
                            ? 'rose'
                            : r.status === 'insufficient_data'
                              ? 'amber'
                              : 'neutral'
                      }
                    >
                      {formatSigned(r.delta, 1, 'pp')}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <InfoNote>
                No completed multi-revision observations yet. Log revisions in Study Planner to
                measure retention without guessing.
              </InfoNote>
            )}
          </div>

          <div className="space-y-2 pt-3 border-t border-border-subtle">
            <div className="text-xs font-semibold text-ink">Study Efficiency Correlation</div>
            <p className="text-xs text-ink-muted leading-relaxed">{studyEff.interpretation}</p>
            <p className="text-[11px] text-ink-dim">
              Total logged study time: <span className="font-mono">{studyEff.totalRecordedMinutes}m</span>
              {studyEff.correlationR !== null ? ` · r = ${studyEff.correlationR.toFixed(2)}` : ''}
            </p>
            <InfoNote tone="warning">{studyEff.caveat}</InfoNote>
          </div>
        </Card>
      </div>
    </div>
  )
}
