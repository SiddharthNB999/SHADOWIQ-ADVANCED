import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  History,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { computeExamMetrics } from '../../analytics/metrics'
import { EXAM_CATEGORIES } from '../../lib/constants'
import type { ExamEntryInput } from '../../lib/schemas'
import {
  formatNumber,
  formatPercent,
  formatSecondsPerQuestion,
  formatShortDate,
  todayDateString,
} from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import type { DifficultyLevel, ExamSubjectBreakdown, ExamTopicBreakdown } from '../../types/domain'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  InfoNote,
  inputClass,
  Modal,
  SectionHeader,
} from '../ui/Primitives'

interface FormState {
  name: string
  category: string
  date: string
  totalQuestions: string
  maxMarks: string
  durationMinutes: string
  negativeMarkingEnabled: boolean
  positiveMarks: string
  negativePenalty: string
  difficulty: DifficultyLevel
  correct: string
  incorrect: string
  unattempted: string
  timeConsumedMinutes: string
  notes: string
  subjectBreakdowns: ExamSubjectBreakdown[]
  topicBreakdowns: ExamTopicBreakdown[]
}

function num(v: string): number {
  if (v.trim() === '') return NaN
  return Number(v)
}

export function ExamsView() {
  const profiles = useAppStore((s) => s.profiles)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const subjects = useAppStore((s) => s.subjects)
  const topics = useAppStore((s) => s.topics)
  const examRecords = useAppStore((s) => s.examRecords)
  const historyLog = useAppStore((s) => s.historyLog)
  const saveExam = useAppStore((s) => s.saveExam)
  const deleteExam = useAppStore((s) => s.deleteExam)

  const activeProfile = profiles.find((p) => p.id === activeProfileId)

  const buildEmptyForm = (): FormState => {
    const scheme = activeProfile?.defaultMarkingScheme ?? {
      negativeMarkingEnabled: false,
      positiveMarks: 1,
      negativePenalty: 0,
    }
    return {
      name: '',
      category: activeProfile?.category || 'Maharashtra Police Bharti',
      date: todayDateString(),
      totalQuestions: '100',
      maxMarks: String(100 * scheme.positiveMarks),
      durationMinutes: String(activeProfile?.defaultDurationMinutes ?? 90),
      negativeMarkingEnabled: scheme.negativeMarkingEnabled,
      positiveMarks: String(scheme.positiveMarks),
      negativePenalty: String(scheme.negativePenalty),
      difficulty: 'moderate',
      correct: '',
      incorrect: '',
      unattempted: '0',
      timeConsumedMinutes: '',
      notes: '',
      subjectBreakdowns: [],
      topicBreakdowns: [],
    }
  }

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(buildEmptyForm)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formErrorBanner, setFormErrorBanner] = useState<string | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [showAudit, setShowAudit] = useState(false)

  const openCreateModal = () => {
    setEditingId(null)
    setForm(buildEmptyForm())
    setFieldErrors({})
    setFormErrorBanner(null)
    setFormOpen(true)
  }

  const openEditModal = (examId: string) => {
    const rec = examRecords.find((r) => r.exam.id === examId)
    if (!rec) return
    setEditingId(examId)
    setForm({
      name: rec.exam.name,
      category: rec.exam.category,
      date: rec.exam.date,
      totalQuestions: String(rec.exam.totalQuestions),
      maxMarks: String(rec.exam.maxMarks),
      durationMinutes: String(rec.exam.durationMinutes),
      negativeMarkingEnabled: rec.exam.markingScheme.negativeMarkingEnabled,
      positiveMarks: String(rec.exam.markingScheme.positiveMarks),
      negativePenalty: String(rec.exam.markingScheme.negativePenalty),
      difficulty: rec.exam.difficulty ?? 'moderate',
      correct: String(rec.result.correct),
      incorrect: String(rec.result.incorrect),
      unattempted: String(rec.result.unattempted),
      timeConsumedMinutes: String(rec.result.timeConsumedMinutes),
      notes: rec.result.notes,
      subjectBreakdowns: rec.result.subjectBreakdowns.map((b) => ({ ...b })),
      topicBreakdowns: rec.result.topicBreakdowns.map((b) => ({ ...b })),
    })
    setFieldErrors({})
    setFormErrorBanner(null)
    setFormOpen(true)
  }

  // Live preview without silently fixing invalid inputs!
  const countTotal = Number(form.totalQuestions)
  const countC = Number(form.correct || 0)
  const countI = Number(form.incorrect || 0)
  const countU = Number(form.unattempted || 0)
  const countSum = countC + countI + countU
  const countsMatch =
    Number.isInteger(countTotal) &&
    countTotal > 0 &&
    form.correct.trim() !== '' &&
    form.incorrect.trim() !== '' &&
    form.unattempted.trim() !== '' &&
    countSum === countTotal

  const previewNet = useMemo(() => {
    if (!countsMatch) return null
    const pos = Number(form.positiveMarks)
    const pen = form.negativeMarkingEnabled ? Number(form.negativePenalty) : 0
    if (!Number.isFinite(pos) || !Number.isFinite(pen)) return null
    const raw = countC * pos
    const ded = countI * pen
    const net = raw - ded
    const max = Number(form.maxMarks)
    const attempted = countC + countI
    return {
      raw,
      ded,
      net,
      accuracy: attempted > 0 ? (countC / attempted) * 100 : null,
      scorePct: max > 0 ? (net / max) * 100 : null,
    }
  }, [countsMatch, countC, countI, form.positiveMarks, form.negativeMarkingEnabled, form.negativePenalty, form.maxMarks])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFieldErrors({})
    setFormErrorBanner(null)

    const payload: ExamEntryInput = {
      name: form.name,
      category: form.category,
      date: form.date,
      totalQuestions: num(form.totalQuestions),
      maxMarks: num(form.maxMarks),
      durationMinutes: num(form.durationMinutes),
      markingScheme: {
        negativeMarkingEnabled: form.negativeMarkingEnabled,
        positiveMarks: num(form.positiveMarks),
        negativePenalty: form.negativeMarkingEnabled ? num(form.negativePenalty) : 0,
      },
      difficulty: form.difficulty,
      subjectIds: form.subjectBreakdowns.map((b) => b.subjectId),
      correct: num(form.correct),
      incorrect: num(form.incorrect),
      unattempted: num(form.unattempted),
      timeConsumedMinutes: num(form.timeConsumedMinutes),
      subjectBreakdowns: form.subjectBreakdowns,
      topicBreakdowns: form.topicBreakdowns,
      notes: form.notes,
    }

    const res = await saveExam(payload, editingId ?? undefined)
    if (!res.ok) {
      setFieldErrors(res.errors ?? {})
      setFormErrorBanner(res.message ?? 'Validation failed. Review highlighted errors.')
      return
    }
    setFormOpen(false)
    setEditingId(null)
  }

  const addSubjectRow = () => {
    const used = new Set(form.subjectBreakdowns.map((b) => b.subjectId))
    const nextSub = subjects.find((s) => !used.has(s.id)) ?? subjects[0]
    if (!nextSub) return
    setForm((f) => ({
      ...f,
      subjectBreakdowns: [
        ...f.subjectBreakdowns,
        {
          subjectId: nextSub.id,
          totalQuestions: 0,
          correct: 0,
          incorrect: 0,
          unattempted: 0,
          timeConsumedMinutes: 0,
        },
      ],
    }))
  }

  const addTopicRow = () => {
    const firstTopic = topics[0]
    if (!firstTopic) return
    setForm((f) => ({
      ...f,
      topicBreakdowns: [
        ...f.topicBreakdowns,
        {
          subjectId: firstTopic.subjectId,
          topicId: firstTopic.id,
          totalQuestions: 0,
          correct: 0,
          incorrect: 0,
          unattempted: 0,
          timeConsumedMinutes: 0,
        },
      ],
    }))
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return examRecords
    return examRecords.filter(
      (r) =>
        r.exam.name.toLowerCase().includes(q) ||
        r.exam.category.toLowerCase().includes(q) ||
        r.exam.date.includes(q),
    )
  }, [examRecords, search])

  const deleteTarget = examRecords.find((r) => r.exam.id === deleteTargetId)

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Examination Records"
        subtitle="Record exams with strict mathematical validation (Correct + Incorrect + Unattempted = Total)."
        action={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowAudit((v) => !v)}>
              <History className="h-4 w-4" />
              Audit Log ({historyLog.length})
            </Button>
            <Button variant="primary" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add Examination
            </Button>
          </>
        }
      />

      {showAudit ? (
        <Card className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-ink-dim">
            Examination Modification History
          </div>
          {historyLog.length === 0 ? (
            <p className="text-xs text-ink-muted">No actions logged yet.</p>
          ) : (
            <div className="divide-y divide-border-subtle max-h-60 overflow-y-auto">
              {historyLog.slice(0, 20).map((entry) => (
                <div key={entry.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-medium text-ink">{entry.snapshotName}</span>{' '}
                    <Badge
                      tone={
                        entry.action === 'deleted'
                          ? 'rose'
                          : entry.action === 'updated'
                            ? 'amber'
                            : 'emerald'
                      }
                    >
                      {entry.action}
                    </Badge>
                    <p className="text-[11px] text-ink-dim mt-0.5">{entry.summary}</p>
                  </div>
                  <span className="text-[10px] font-mono text-ink-dim shrink-0">
                    {formatShortDate(entry.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {examRecords.length > 0 ? (
        <div className="relative">
          <Search className="h-4 w-4 text-ink-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search examinations by name, category, or date..."
            aria-label="Search examinations"
            className={`${inputClass} pl-9`}
          />
        </div>
      ) : null}

      {filteredRecords.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title={examRecords.length === 0 ? 'No Examinations Recorded Yet' : 'No Matching Examinations'}
          description={
            examRecords.length === 0
              ? 'Log a mock test, sectional test, or previous year paper. Custom positive and negative marking rules are supported per exam.'
              : 'Try clearing your search filter.'
          }
          action={
            examRecords.length === 0 ? (
              <Button variant="primary" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Record Your First Exam
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredRecords.map(({ exam, result }) => {
            const m = computeExamMetrics(exam, result)
            return (
              <Card key={exam.id} className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-semibold text-ink">{exam.name}</h3>
                      <Badge tone="neutral">{exam.category}</Badge>
                      {exam.markingScheme.negativeMarkingEnabled ? (
                        <Badge tone="amber">
                          −{exam.markingScheme.negativePenalty} penalty
                        </Badge>
                      ) : (
                        <Badge tone="neutral">No negative marking</Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-dim mt-1">
                      {formatShortDate(exam.date)} · {exam.durationMinutes}m limit ·{' '}
                      {result.timeConsumedMinutes}m used · Rev {exam.revision}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Edit ${exam.name}`}
                      onClick={() => openEditModal(exam.id)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      aria-label={`Delete ${exam.name}`}
                      onClick={() => setDeleteTargetId(exam.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-border-subtle">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-dim">Net Score</div>
                    <div className="font-mono text-sm font-semibold text-violet-600 dark:text-violet-300 tabular-nums">
                      {formatNumber(m.netMarks)} / {m.maxMarks}
                    </div>
                    <div className="text-[10px] text-ink-dim">{formatPercent(m.scorePct)} score</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-dim">Accuracy</div>
                    <div className="font-mono text-sm font-semibold text-cyan-600 dark:text-cyan-300 tabular-nums">
                      {formatPercent(m.accuracyPct)}
                    </div>
                    <div className="text-[10px] text-ink-dim">
                      {m.correct} / {m.attempted} attempted
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-dim">Breakdown</div>
                    <div className="font-mono text-xs text-ink tabular-nums">
                      <span className="text-emerald-500">{m.correct}C</span> ·{' '}
                      <span className="text-rose-500">{m.incorrect}W</span> ·{' '}
                      <span className="text-ink-dim">{m.unattempted}S</span>
                    </div>
                    <div className="text-[10px] text-ink-dim">Attempt {formatPercent(m.attemptPct)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-ink-dim">Speed</div>
                    <div className="font-mono text-sm font-medium text-ink tabular-nums">
                      {formatSecondsPerQuestion(m.avgSecondsPerAttempted)}
                    </div>
                    <div className="text-[10px] text-ink-dim">per attempted Q</div>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <div className="text-[10px] uppercase tracking-wider text-ink-dim">Marking</div>
                    <div className="font-mono text-xs text-ink tabular-nums">
                      +{exam.markingScheme.positiveMarks} /{' '}
                      {m.negativePenaltyTotal > 0 ? `−${formatNumber(m.negativePenaltyTotal)}` : '0'}
                    </div>
                    <div className="text-[10px] text-ink-dim">Raw {formatNumber(m.rawMarks)}</div>
                  </div>
                </div>

                {result.notes ? (
                  <p className="text-xs text-ink-muted bg-surface-elevated rounded-xl px-3 py-2">
                    {result.notes}
                  </p>
                ) : null}
              </Card>
            )
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        title={editingId ? 'Edit Examination Record' : 'Record New Examination'}
        onClose={() => setFormOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formErrorBanner ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-3 py-2.5 text-xs text-rose-600 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formErrorBanner}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Examination Name *" htmlFor="exam-name" error={fieldErrors.name}>
              <input
                id="exam-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Police Bharti Full Mock #1"
                className={inputClass}
              />
            </Field>
            <Field label="Category *" htmlFor="exam-category" error={fieldErrors.category}>
              <select
                id="exam-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputClass}
              >
                {EXAM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Exam Date *" htmlFor="exam-date" error={fieldErrors.date}>
              <input
                id="exam-date"
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Difficulty" htmlFor="exam-difficulty">
              <select
                id="exam-difficulty"
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value as DifficultyLevel })}
                className={inputClass}
              >
                <option value="easy">Easy</option>
                <option value="moderate">Moderate</option>
                <option value="hard">Hard</option>
                <option value="mixed">Mixed</option>
              </select>
            </Field>
          </div>

          {/* Marking Scheme */}
          <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">Exam Configuration & Marking Rules</span>
              <label className="inline-flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.negativeMarkingEnabled}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      negativeMarkingEnabled: e.target.checked,
                      negativePenalty: e.target.checked ? form.negativePenalty || '0.25' : '0',
                    })
                  }
                  className="h-4 w-4 accent-cyan-500"
                />
                Negative marking
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Field
                label="Total Questions *"
                htmlFor="exam-total-q"
                error={fieldErrors.totalQuestions}
              >
                <input
                  id="exam-total-q"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={form.totalQuestions}
                  onChange={(e) => {
                    const tq = e.target.value
                    const pos = Number(form.positiveMarks)
                    const computedMax =
                      Number.isFinite(Number(tq)) && Number.isFinite(pos) && tq !== ''
                        ? String(Number((Number(tq) * pos).toFixed(4)))
                        : form.maxMarks
                    setForm({ ...form, totalQuestions: tq, maxMarks: computedMax })
                  }}
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field
                label="Marks / Correct *"
                htmlFor="exam-pos-marks"
                error={fieldErrors['markingScheme.positiveMarks']}
              >
                <input
                  id="exam-pos-marks"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0.01}
                  value={form.positiveMarks}
                  onChange={(e) => {
                    const pm = e.target.value
                    const tq = Number(form.totalQuestions)
                    const computedMax =
                      Number.isFinite(tq) && Number.isFinite(Number(pm)) && pm !== ''
                        ? String(Number((tq * Number(pm)).toFixed(4)))
                        : form.maxMarks
                    setForm({ ...form, positiveMarks: pm, maxMarks: computedMax })
                  }}
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field
                label="Negative Penalty"
                htmlFor="exam-neg-penalty"
                error={fieldErrors['markingScheme.negativePenalty']}
              >
                <input
                  id="exam-neg-penalty"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0}
                  disabled={!form.negativeMarkingEnabled}
                  value={form.negativeMarkingEnabled ? form.negativePenalty : '0'}
                  onChange={(e) => setForm({ ...form, negativePenalty: e.target.value })}
                  className={`${inputClass} font-mono disabled:opacity-50`}
                />
              </Field>
              <Field label="Maximum Marks *" htmlFor="exam-max-marks" error={fieldErrors.maxMarks}>
                <input
                  id="exam-max-marks"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={form.maxMarks}
                  onChange={(e) => setForm({ ...form, maxMarks: e.target.value })}
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field label="Duration (min) *" htmlFor="exam-duration" error={fieldErrors.durationMinutes}>
                <input
                  id="exam-duration"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  value={form.durationMinutes}
                  onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field
                label="Time Used (min) *"
                htmlFor="exam-time-used"
                error={fieldErrors.timeConsumedMinutes}
              >
                <input
                  id="exam-time-used"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={form.timeConsumedMinutes}
                  onChange={(e) => setForm({ ...form, timeConsumedMinutes: e.target.value })}
                  placeholder="e.g., 82"
                  className={`${inputClass} font-mono`}
                />
              </Field>
            </div>
          </div>

          {/* Result Entry */}
          <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold text-ink">Result Counts</span>
              <div className="flex items-center gap-2 flex-wrap">
                {Number.isInteger(countTotal) &&
                countTotal > 0 &&
                form.correct.trim() !== '' &&
                form.incorrect.trim() !== '' &&
                countC + countI <= countTotal &&
                countSum !== countTotal ? (
                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, unattempted: String(countTotal - countC - countI) })
                    }
                    className="text-[11px] font-medium text-cyan-600 dark:text-cyan-300 underline hover:opacity-80"
                  >
                    Fill remaining ({countTotal - countC - countI}) as unattempted
                  </button>
                ) : null}
                {form.correct !== '' && form.incorrect !== '' && form.unattempted !== '' ? (
                  <Badge tone={countsMatch ? 'emerald' : 'rose'}>
                    {countsMatch ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <AlertCircle className="h-3 w-3" />
                    )}
                    Sum: {countSum} / {Number.isFinite(countTotal) ? countTotal : '?'}
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <Field label="Correct *" htmlFor="exam-correct" error={fieldErrors.correct}>
                <input
                  id="exam-correct"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={form.correct}
                  onChange={(e) => setForm({ ...form, correct: e.target.value })}
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field label="Incorrect *" htmlFor="exam-incorrect" error={fieldErrors.incorrect}>
                <input
                  id="exam-incorrect"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={form.incorrect}
                  onChange={(e) => setForm({ ...form, incorrect: e.target.value })}
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field label="Unattempted *" htmlFor="exam-unattempted" error={fieldErrors.unattempted}>
                <input
                  id="exam-unattempted"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={form.unattempted}
                  onChange={(e) => setForm({ ...form, unattempted: e.target.value })}
                  className={`${inputClass} font-mono`}
                />
              </Field>
            </div>

            {previewNet ? (
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-border-subtle bg-surface p-2.5 text-center font-mono">
                <div>
                  <div className="text-[10px] text-ink-dim font-sans">Net Marks</div>
                  <div className="text-sm font-semibold text-violet-600 dark:text-violet-300">
                    {formatNumber(previewNet.net)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-dim font-sans">Score %</div>
                  <div className="text-sm font-semibold text-ink">
                    {formatPercent(previewNet.scorePct)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-dim font-sans">Accuracy %</div>
                  <div className="text-sm font-semibold text-cyan-600 dark:text-cyan-300">
                    {formatPercent(previewNet.accuracy)}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Optional Subject-wise Breakdown */}
          <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                Subject-wise Breakdown <span className="text-ink-dim font-normal">(optional)</span>
              </span>
              <Button size="sm" variant="outline" onClick={addSubjectRow}>
                <Plus className="h-3.5 w-3.5" /> Add Subject
              </Button>
            </div>
            {fieldErrors.subjectBreakdowns ? (
              <p role="alert" className="text-[11px] text-rose-500 font-medium">
                {fieldErrors.subjectBreakdowns}
              </p>
            ) : null}
            {form.subjectBreakdowns.length === 0 ? (
              <p className="text-[11px] text-ink-dim">
                Add per-subject question counts to unlock Subject Mastery and Weakness Detection.
              </p>
            ) : (
              <div className="space-y-2">
                {form.subjectBreakdowns.map((row, idx) => (
                  <div
                    key={`${row.subjectId}-${idx}`}
                    className="grid grid-cols-5 sm:grid-cols-[2.4fr_repeat(5,1fr)_36px] gap-1.5 items-end bg-surface rounded-xl p-2 border border-border-subtle"
                  >
                    <select
                      aria-label={`Breakdown subject ${idx + 1}`}
                      value={row.subjectId}
                      onChange={(e) => {
                        const next = [...form.subjectBreakdowns]
                        next[idx] = { ...row, subjectId: e.target.value }
                        setForm({ ...form, subjectBreakdowns: next })
                      }}
                      className="col-span-4 sm:col-span-1 min-h-[36px] rounded-lg border px-2 text-xs"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label={`Remove subject row ${idx + 1}`}
                      onClick={() =>
                        setForm({
                          ...form,
                          subjectBreakdowns: form.subjectBreakdowns.filter((_, i) => i !== idx),
                        })
                      }
                      className="sm:hidden text-rose-400 hover:text-rose-300 flex items-center justify-center min-h-[36px]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    {(
                      [
                        ['totalQuestions', 'Total'],
                        ['correct', 'C'],
                        ['incorrect', 'W'],
                        ['unattempted', 'S'],
                        ['timeConsumedMinutes', 'Min'],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field} className="flex flex-col">
                        <span className="text-[9px] text-ink-dim text-center mb-0.5">{label}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          aria-label={`${label} for subject row ${idx + 1}`}
                          value={row[field] ?? 0}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value || 0))
                            const next = [...form.subjectBreakdowns]
                            next[idx] = { ...row, [field]: val }
                            setForm({ ...form, subjectBreakdowns: next })
                          }}
                          className="min-h-[34px] w-full rounded-lg border px-1 text-center font-mono text-xs"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      aria-label={`Remove subject row ${idx + 1}`}
                      onClick={() =>
                        setForm({
                          ...form,
                          subjectBreakdowns: form.subjectBreakdowns.filter((_, i) => i !== idx),
                        })
                      }
                      className="hidden sm:flex text-rose-400 hover:text-rose-300 items-center justify-center min-h-[34px]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Topic-wise Breakdown */}
          <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                Topic-wise Breakdown <span className="text-ink-dim font-normal">(optional)</span>
              </span>
              <Button size="sm" variant="outline" onClick={addTopicRow}>
                <Plus className="h-3.5 w-3.5" /> Add Topic
              </Button>
            </div>
            {form.topicBreakdowns.length > 0 ? (
              <div className="space-y-2">
                {form.topicBreakdowns.map((row, idx) => (
                  <div
                    key={`${row.topicId}-${idx}`}
                    className="grid grid-cols-4 sm:grid-cols-[2.6fr_repeat(4,1fr)_36px] gap-1.5 items-end bg-surface rounded-xl p-2 border border-border-subtle"
                  >
                    <select
                      aria-label={`Breakdown topic ${idx + 1}`}
                      value={row.topicId}
                      onChange={(e) => {
                        const t = topics.find((x) => x.id === e.target.value)
                        const next = [...form.topicBreakdowns]
                        next[idx] = {
                          ...row,
                          topicId: e.target.value,
                          subjectId: t?.subjectId ?? row.subjectId,
                        }
                        setForm({ ...form, topicBreakdowns: next })
                      }}
                      className="col-span-3 sm:col-span-1 min-h-[36px] rounded-lg border px-2 text-xs"
                    >
                      {topics.map((t) => {
                        const s = subjects.find((x) => x.id === t.subjectId)
                        return (
                          <option key={t.id} value={t.id}>
                            {s ? `${s.code}: ` : ''}
                            {t.name}
                          </option>
                        )
                      })}
                    </select>
                    <button
                      type="button"
                      aria-label={`Remove topic row ${idx + 1}`}
                      onClick={() =>
                        setForm({
                          ...form,
                          topicBreakdowns: form.topicBreakdowns.filter((_, i) => i !== idx),
                        })
                      }
                      className="sm:hidden text-rose-400 hover:text-rose-300 flex items-center justify-center min-h-[36px]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    {(
                      [
                        ['totalQuestions', 'Total'],
                        ['correct', 'C'],
                        ['incorrect', 'W'],
                        ['unattempted', 'S'],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field} className="flex flex-col">
                        <span className="text-[9px] text-ink-dim text-center mb-0.5">{label}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={row[field]}
                          onChange={(e) => {
                            const next = [...form.topicBreakdowns]
                            next[idx] = {
                              ...row,
                              [field]: Math.max(0, Number(e.target.value || 0)),
                            }
                            setForm({ ...form, topicBreakdowns: next })
                          }}
                          className="min-h-[34px] w-full rounded-lg border px-1 text-center font-mono text-xs"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      aria-label={`Remove topic row ${idx + 1}`}
                      onClick={() =>
                        setForm({
                          ...form,
                          topicBreakdowns: form.topicBreakdowns.filter((_, i) => i !== idx),
                        })
                      }
                      className="hidden sm:flex text-rose-400 hover:text-rose-300 items-center justify-center min-h-[34px]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <Field label="Notes (optional)" htmlFor="exam-notes">
            <textarea
              id="exam-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Observations about pacing, tough sections, exam-day conditions..."
              className={`${inputClass} resize-y`}
            />
          </Field>

          <InfoNote>
            Records are saved directly to IndexedDB inside an atomic transaction. SHADOW IQ never
            silently modifies inconsistent counts — errors must be corrected explicitly.
          </InfoNote>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingId ? 'Save Changes' : 'Save Examination'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTargetId !== null}
        title="Delete Examination Record?"
        description={`This will permanently remove "${deleteTarget?.exam.name ?? ''}" and recalculate all analytics, forecasts, and weakness rankings. An audit entry will be preserved in the history log.`}
        confirmLabel="Delete Record"
        danger
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId) void deleteExam(deleteTargetId)
          setDeleteTargetId(null)
        }}
      />
    </div>
  )
}
