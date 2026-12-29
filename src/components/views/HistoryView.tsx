import { History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  aggregateHistoryBuckets,
  filterExamsByDateRange,
  type HistoryBucketMode,
} from '../../analytics/history'
import { computeAggregateMetrics, computeSubjectMetrics } from '../../analytics/metrics'
import { formatDuration, formatPercent } from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import { Badge, Card, EmptyState, InfoNote, inputClass, SectionHeader, StatCard } from '../ui/Primitives'

export function HistoryView() {
  const examRecords = useAppStore((s) => s.examRecords)
  const subjects = useAppStore((s) => s.subjects)

  const [mode, setMode] = useState<HistoryBucketMode>('monthly')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const filtered = useMemo(
    () => filterExamsByDateRange(examRecords, startDate || undefined, endDate || undefined),
    [examRecords, startDate, endDate],
  )
  const agg = useMemo(() => computeAggregateMetrics(filtered), [filtered])
  const buckets = useMemo(() => aggregateHistoryBuckets(filtered, mode), [filtered, mode])
  const subHistory = useMemo(
    () => computeSubjectMetrics(filtered, subjects).filter((s) => s.totalQuestions > 0),
    [filtered, subjects],
  )

  const chartData = [...buckets].reverse().map((b) => ({
    label: b.label,
    score: b.avgScorePct ?? 0,
    accuracy: b.overallAccuracyPct ?? 0,
  }))

  if (examRecords.length === 0) {
    return (
      <EmptyState
        icon={<History className="h-6 w-6" />}
        title="No Historical Records Yet"
        description="Daily, weekly, monthly, and custom date-range comparisons appear automatically as you record examinations."
      />
    )
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Historical Intelligence"
        subtitle="Filter across custom date ranges and compare daily, weekly, or monthly progress."
      />

      <Card className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="hist-mode" className="text-xs font-medium text-ink-muted">
            Summary Grouping
          </label>
          <select
            id="hist-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as HistoryBucketMode)}
            className={inputClass}
          >
            <option value="daily">Daily Summaries</option>
            <option value="weekly">Weekly Summaries (ISO)</option>
            <option value="monthly">Monthly Summaries</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="hist-start" className="text-xs font-medium text-ink-muted">
            Start Date (optional)
          </label>
          <input
            id="hist-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="hist-end" className="text-xs font-medium text-ink-muted">
            End Date (optional)
          </label>
          <input
            id="hist-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={inputClass}
          />
        </div>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Exams in Range" value={String(agg.examCount)} subtext={`${agg.totalQuestions} questions`} />
        <StatCard label="Avg Score" value={formatPercent(agg.averageScorePct)} tone="violet" />
        <StatCard label="Overall Accuracy" value={formatPercent(agg.overallAccuracyPct)} tone="cyan" />
        <StatCard label="Total Exam Time" value={formatDuration(agg.totalTimeMinutes)} />
      </div>

      {chartData.length > 0 ? (
        <Card>
          <SectionHeader
            title={`Period Comparison (${mode})`}
            subtitle="Average Score % vs Overall Accuracy % across grouped periods."
          />
          <div className="h-[230px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="var(--siq-chart-text)" fontSize={10} tickLine={false} />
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
                />
                <Bar dataKey="accuracy" name="Accuracy %" fill="#22d3ee" radius={[5, 5, 0, 0]} />
                <Bar dataKey="score" name="Avg Score %" fill="#8b5cf6" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <InfoNote className="mt-3">
            All historical aggregations are computed live from verified raw exam records, so editing,
            deleting, or restoring exams always keeps summaries consistent.
          </InfoNote>
        </Card>
      ) : null}

      <Card>
        <SectionHeader title="Historical Period Breakdown" />
        <div className="overflow-x-auto -mx-1">
          <table className="w-full text-xs text-left">
            <thead className="text-[10px] uppercase tracking-wider text-ink-dim border-b border-border-subtle">
              <tr>
                <th className="py-2 px-1.5">Period</th>
                <th className="py-2 px-1.5 text-right">Exams</th>
                <th className="py-2 px-1.5 text-right">Avg Score</th>
                <th className="py-2 px-1.5 text-right">Accuracy</th>
                <th className="py-2 px-1.5 text-right hidden sm:table-cell">Best / Low</th>
                <th className="py-2 px-1.5 text-right hidden sm:table-cell">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {buckets.map((b) => (
                <tr key={b.key}>
                  <td className="py-2.5 px-1.5 font-medium text-ink">{b.label}</td>
                  <td className="py-2.5 px-1.5 text-right font-mono">{b.examCount}</td>
                  <td className="py-2.5 px-1.5 text-right font-mono text-violet-600 dark:text-violet-300 font-semibold">
                    {formatPercent(b.avgScorePct)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-mono text-cyan-600 dark:text-cyan-300 font-semibold">
                    {formatPercent(b.overallAccuracyPct)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-mono text-ink-dim hidden sm:table-cell">
                    {formatPercent(b.bestScorePct, 0)} / {formatPercent(b.lowestScorePct, 0)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-mono text-ink-muted hidden sm:table-cell">
                    {formatDuration(b.totalTimeMinutes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {subHistory.length > 0 ? (
        <Card>
          <SectionHeader title="Subject-wise Performance in Selected Range" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {subHistory.map((s) => (
              <div
                key={s.subjectId}
                className="rounded-xl border border-border-subtle bg-surface-elevated p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-ink truncate">{s.subjectName}</div>
                  <div className="text-[10px] text-ink-dim">
                    {s.examsCovered} exam(s) · {s.attempted} attempts
                  </div>
                </div>
                <Badge tone="cyan">{formatPercent(s.accuracyPct)}</Badge>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  )
}
