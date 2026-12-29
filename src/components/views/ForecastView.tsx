import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp } from 'lucide-react'
import { useMemo } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { computeAggregateMetrics } from '../../analytics/metrics'
import { generateProgressForecast } from '../../analytics/prediction'
import { formatDayMonth, formatPercent, formatSigned } from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import { Badge, Card, EmptyState, InfoNote, SectionHeader, StatCard } from '../ui/Primitives'

export function ForecastView() {
  const examRecords = useAppStore((s) => s.examRecords)
  const subjects = useAppStore((s) => s.subjects)
  const preferences = useAppStore((s) => s.preferences)
  const minExams = preferences?.minExamsForForecast ?? 3

  const { agg, forecast, chartData } = useMemo(() => {
    const agg = computeAggregateMetrics(examRecords)
    const forecast = generateProgressForecast(examRecords, subjects, minExams)
    const historyPts = agg.examSeries.map((e) => ({
      label: formatDayMonth(e.date),
      actual: e.scorePct ?? 0,
      forecast: null as number | null,
      band: null as [number, number] | null,
    }))
    if (forecast.sufficientData && forecast.scoreForecast && historyPts.length > 0) {
      historyPts.push({
        label: 'Next (Est.)',
        actual: null as unknown as number,
        forecast: forecast.scoreForecast.pointEstimate,
        band: [forecast.scoreForecast.low, forecast.scoreForecast.high],
      })
    }
    return { agg, forecast, chartData: historyPts }
  }, [examRecords, subjects, minExams])

  if (!forecast.sufficientData) {
    return (
      <div className="space-y-4">
        <InfoNote tone="warning">
          <strong>Estimate Disclosure:</strong> {forecast.disclaimer}
        </InfoNote>
        <EmptyState
          icon={<TrendingUp className="h-6 w-6" />}
          title="Insufficient History for Confident Forecasting"
          description={forecast.dataSufficiencyNote}
        />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-ink">Explainable Progress Forecast</h2>
          <p className="text-xs text-ink-muted">{forecast.dataSufficiencyNote}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="amber">ESTIMATE ONLY</Badge>
          <Badge
            tone={
              forecast.confidenceLevel === 'high'
                ? 'emerald'
                : forecast.confidenceLevel === 'moderate'
                  ? 'cyan'
                  : 'amber'
            }
          >
            {forecast.confidenceLevel} confidence
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Estimated Next Score"
          value={
            forecast.scoreForecast
              ? `${forecast.scoreForecast.low.toFixed(0)}–${forecast.scoreForecast.high.toFixed(0)}%`
              : '—'
          }
          subtext={`Point estimate: ${formatPercent(forecast.scoreForecast?.pointEstimate)}`}
          tone="violet"
        />
        <StatCard
          label="Expected Accuracy"
          value={
            forecast.accuracyForecast
              ? `${forecast.accuracyForecast.low.toFixed(0)}–${forecast.accuracyForecast.high.toFixed(0)}%`
              : '—'
          }
          subtext={`Point estimate: ${formatPercent(forecast.accuracyForecast?.pointEstimate)}`}
          tone="cyan"
        />
        <StatCard
          label="Trend Slope"
          value={
            forecast.regressionSlopePerExam !== null
              ? formatSigned(forecast.regressionSlopePerExam, 2, ' pp')
              : '—'
          }
          subtext={`per exam · R² = ${forecast.regressionRSquared?.toFixed(2) ?? '—'}`}
          tone={
            forecast.trendDirection === 'improving'
              ? 'emerald'
              : forecast.trendDirection === 'declining'
                ? 'rose'
                : 'default'
          }
        />
        <StatCard
          label="Score Volatility"
          value={forecast.scoreVolatilitySD !== null ? `±${forecast.scoreVolatilitySD.toFixed(1)}` : '—'}
          subtext={`Based on ${agg.examCount} recorded exams`}
        />
      </div>

      <Card>
        <SectionHeader
          title="Historical Scores & Next-Exam Estimate Range"
          subtitle="Blends 60% linear regression projection with 40% 3-exam rolling mean, buffered by residual error."
        />
        <div className="h-[250px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" stroke="var(--siq-chart-text)" fontSize={11} tickLine={false} />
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
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: 'var(--siq-ink)',
                }}
              />
              <Area type="monotone" dataKey="band" name="Estimate Range %" fill="#8b5cf6" fillOpacity={0.2} stroke="#8b5cf6" strokeOpacity={0.4} animationDuration={250} />
              <Line type="monotone" dataKey="actual" name="Actual Score %" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 3.5 }} connectNulls={false} animationDuration={250} />
              <Line type="monotone" dataKey="forecast" name="Forecast Point %" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 5 }} connectNulls={false} animationDuration={250} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <InfoNote className="mt-3" tone="warning">
          {forecast.disclaimer}
        </InfoNote>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-3">
          <SectionHeader title="Main Factors Affecting Forecast" />
          <ul className="space-y-2 text-xs text-ink-muted list-disc pl-4">
            {forecast.factors.map((f, i) => (
              <li key={i} className="leading-relaxed">
                {f}
              </li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-3">
          <SectionHeader title="Subject-wise Trend Direction" subtitle="Recent vs earlier accuracy delta." />
          {forecast.subjectTrends.length > 0 ? (
            <div className="space-y-2">
              {forecast.subjectTrends.map((t) => {
                const Icon =
                  t.direction === 'improving'
                    ? ArrowUpRight
                    : t.direction === 'declining'
                      ? ArrowDownRight
                      : Minus
                return (
                  <div
                    key={t.subjectId}
                    className="rounded-xl border border-border-subtle bg-surface-elevated px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-medium text-ink truncate">{t.subjectName}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-ink-dim">{formatPercent(t.recentAccuracyPct)}</span>
                      <Badge
                        tone={
                          t.direction === 'improving'
                            ? 'emerald'
                            : t.direction === 'declining'
                              ? 'rose'
                              : 'neutral'
                        }
                      >
                        <Icon className="h-3 w-3" />
                        {t.trendDelta !== null ? formatSigned(t.trendDelta, 1, 'pp') : 'Low data'}
                      </Badge>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <InfoNote>Add subject breakdowns to examine subject-level trajectory.</InfoNote>
          )}
        </Card>
      </div>
    </div>
  )
}
