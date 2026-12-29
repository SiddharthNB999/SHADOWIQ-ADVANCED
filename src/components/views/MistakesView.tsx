import { AlertCircle, CheckCircle2, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { computeMistakeRecurrence } from '../../analytics/intelligence'
import { MISTAKE_CATEGORY_META, MISTAKE_STATUS_META } from '../../lib/constants'
import { formatShortDate, todayDateString } from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import {
  MISTAKE_CATEGORIES,
  MISTAKE_STATUSES,
  type MistakeCategory,
  type MistakeStatus,
} from '../../types/domain'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  InfoNote,
  inputClass,
  Modal,
  SectionHeader,
} from '../ui/Primitives'

export function MistakesView() {
  const subjects = useAppStore((s) => s.subjects)
  const topics = useAppStore((s) => s.topics)
  const examRecords = useAppStore((s) => s.examRecords)
  const mistakes = useAppStore((s) => s.mistakes)
  const saveMistake = useAppStore((s) => s.saveMistake)
  const updateMistakeStatus = useAppStore((s) => s.updateMistakeStatus)
  const incrementMistakeOccurrence = useAppStore((s) => s.incrementMistakeOccurrence)
  const deleteMistake = useAppStore((s) => s.deleteMistake)

  const [modalOpen, setModalOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterCategory, setFilterCategory] = useState<string>('all')

  const [form, setForm] = useState({
    examId: '',
    subjectId: subjects[0]?.id ?? '',
    topicId: '',
    questionRef: '',
    incorrectResponse: '',
    correctResponse: '',
    category: 'conceptual_misunderstanding' as MistakeCategory,
    explanation: '',
    correctionStrategy: '',
    reviewDate: todayDateString(),
    status: 'open' as MistakeStatus,
    occurrenceCount: 1,
  })

  const openModal = () => {
    setFormError(null)
    setForm({
      examId: examRecords[0]?.exam.id ?? '',
      subjectId: subjects[0]?.id ?? '',
      topicId: '',
      questionRef: '',
      incorrectResponse: '',
      correctResponse: '',
      category: 'conceptual_misunderstanding',
      explanation: '',
      correctionStrategy: '',
      reviewDate: todayDateString(),
      status: 'open',
      occurrenceCount: 1,
    })
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const res = await saveMistake({
      ...form,
      examId: form.examId || undefined,
      topicId: form.topicId || undefined,
      occurrenceCount: Math.max(1, Number(form.occurrenceCount || 1)),
    })
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save mistake.')
      return
    }
    setModalOpen(false)
  }

  const recurrence = useMemo(() => computeMistakeRecurrence(mistakes), [mistakes])
  const chartData = useMemo(
    () =>
      recurrence.map((r) => ({
        name: MISTAKE_CATEGORY_META[r.category].shortLabel,
        occurrences: r.totalOccurrences,
        color: MISTAKE_CATEGORY_META[r.category].color,
      })),
    [recurrence],
  )

  const subMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects])
  const topMap = useMemo(() => new Map(topics.map((t) => [t.id, t.name])), [topics])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return mistakes.filter((m) => {
      if (filterStatus !== 'all' && m.status !== filterStatus) return false
      if (filterCategory !== 'all' && m.category !== filterCategory) return false
      if (q) {
        const sub = (subMap.get(m.subjectId) ?? '').toLowerCase()
        const top = m.topicId ? (topMap.get(m.topicId) ?? '').toLowerCase() : ''
        return (
          m.questionRef.toLowerCase().includes(q) ||
          m.explanation.toLowerCase().includes(q) ||
          sub.includes(q) ||
          top.includes(q)
        )
      }
      return true
    })
  }, [mistakes, search, filterStatus, filterCategory, subMap, topMap])

  const filteredTopics = topics.filter((t) => t.subjectId === form.subjectId)

  const openCount = mistakes.filter((m) => m.status === 'open').length
  const reviewingCount = mistakes.filter((m) => m.status === 'reviewing').length
  const resolvedCount = mistakes.filter((m) => m.status === 'resolved').length

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Mistake Intelligence"
        subtitle="Categorize errors, track recurrence patterns, and confirm whether weaknesses are truly resolving."
        action={
          <Button variant="primary" onClick={openModal}>
            <Plus className="h-4 w-4" />
            Log Mistake
          </Button>
        }
      />

      {mistakes.length > 0 ? (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Card className="p-3 text-center">
              <div className="text-[11px] text-ink-dim">Open</div>
              <div className="font-mono text-xl font-bold text-rose-500 mt-0.5">{openCount}</div>
            </Card>
            <Card className="p-3 text-center">
              <div className="text-[11px] text-ink-dim">Reviewing</div>
              <div className="font-mono text-xl font-bold text-amber-500 mt-0.5">{reviewingCount}</div>
            </Card>
            <Card className="p-3 text-center">
              <div className="text-[11px] text-ink-dim">Resolved</div>
              <div className="font-mono text-xl font-bold text-emerald-500 mt-0.5">{resolvedCount}</div>
            </Card>
          </div>

          <Card>
            <SectionHeader
              title="Recurring Mistake Categories"
              subtitle="Total occurrences across all logged mistake entries."
            />
            <div className="h-[200px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="var(--siq-chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--siq-chart-text)" fontSize={10} tickLine={false} />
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
                  <Bar dataKey="occurrences" name="Occurrences" radius={[6, 6, 0, 0]}>
                    {chartData.map((c) => (
                      <Cell key={c.name} fill={c.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <InfoNote className="mt-3">
              Categories with 2+ unresolved entries or 3+ repeated occurrences are flagged as
              recurring patterns and prioritized inside Weakness Detection and Study Planner.
            </InfoNote>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative sm:col-span-1">
              <Search className="h-4 w-4 text-ink-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search mistakes..."
                aria-label="Search mistakes"
                className={`${inputClass} pl-9`}
              />
            </div>
            <select
              aria-label="Filter by status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className={inputClass}
            >
              <option value="all">All statuses</option>
              {MISTAKE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {MISTAKE_STATUS_META[s].label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className={inputClass}
            >
              <option value="all">All categories</option>
              {MISTAKE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {MISTAKE_CATEGORY_META[c].label}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title={mistakes.length === 0 ? 'No Mistakes Logged Yet' : 'No Matching Mistakes'}
          description="Recording wrong answers with category, explanation, and correction strategy converts errors into measurable score recovery."
          action={
            mistakes.length === 0 ? (
              <Button variant="primary" onClick={openModal}>
                <Plus className="h-4 w-4" /> Log First Mistake
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const catMeta = MISTAKE_CATEGORY_META[m.category]
            const statusMeta = MISTAKE_STATUS_META[m.status]
            return (
              <Card key={m.id} className="space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      <Badge tone="violet">{catMeta.shortLabel}</Badge>
                      <Badge tone="neutral">{subMap.get(m.subjectId) ?? 'Subject'}</Badge>
                      {m.topicId ? <Badge tone="neutral">{topMap.get(m.topicId)}</Badge> : null}
                      {m.occurrenceCount > 1 ? (
                        <Badge tone="amber">{m.occurrenceCount}× repeated</Badge>
                      ) : null}
                    </div>
                    <h3 className="text-sm font-semibold text-ink">{m.questionRef}</h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete mistake"
                    onClick={() => void deleteMistake(m.id)}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-ink-dim hover:text-rose-400 hover:bg-surface-elevated"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-rose-500/8 border border-rose-500/20 px-3 py-2">
                    <span className="text-[10px] uppercase tracking-wider text-rose-500 block font-semibold">
                      Your Incorrect Response
                    </span>
                    <span className="text-ink">{m.incorrectResponse || '—'}</span>
                  </div>
                  <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2">
                    <span className="text-[10px] uppercase tracking-wider text-emerald-500 block font-semibold">
                      Correct Response
                    </span>
                    <span className="text-ink">{m.correctResponse}</span>
                  </div>
                </div>

                {m.explanation ? <p className="text-xs text-ink-muted">{m.explanation}</p> : null}
                {m.correctionStrategy ? (
                  <p className="text-xs text-cyan-600 dark:text-cyan-300 font-medium">
                    Fix strategy: {m.correctionStrategy}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                  <span className="text-[11px] text-ink-dim">
                    {m.reviewDate ? `Review: ${formatShortDate(m.reviewDate)}` : 'No review date set'}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void incrementMistakeOccurrence(m.id)}
                    >
                      <RefreshCw className="h-3 w-3" /> Repeated (+1)
                    </Button>
                    {m.status !== 'resolved' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void updateMistakeStatus(m.id, 'resolved')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Resolve
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void updateMistakeStatus(m.id, 'open')}
                      >
                        Reopen
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Modal open={modalOpen} title="Log Mistake Entry" onClose={() => setModalOpen(false)} maxWidthClass="max-w-xl">
        <form onSubmit={handleSave} className="space-y-3.5">
          {formError ? (
            <div role="alert" className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Subject *" htmlFor="m-sub">
              <select
                id="m-sub"
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value, topicId: '' })}
                className={inputClass}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Topic (optional)" htmlFor="m-top">
              <select
                id="m-top"
                value={form.topicId}
                onChange={(e) => setForm({ ...form, topicId: e.target.value })}
                className={inputClass}
              >
                <option value="">General / Unspecified</option>
                {filteredTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Mistake Category *" htmlFor="m-cat">
              <select
                id="m-cat"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as MistakeCategory })}
                className={inputClass}
              >
                {MISTAKE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {MISTAKE_CATEGORY_META[c].label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Linked Exam (optional)" htmlFor="m-exam">
              <select
                id="m-exam"
                value={form.examId}
                onChange={(e) => setForm({ ...form, examId: e.target.value })}
                className={inputClass}
              >
                <option value="">None</option>
                {examRecords.map((r) => (
                  <option key={r.exam.id} value={r.exam.id}>
                    {r.exam.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Question / Reference *" htmlFor="m-ref">
            <input
              id="m-ref"
              type="text"
              value={form.questionRef}
              onChange={(e) => setForm({ ...form, questionRef: e.target.value })}
              placeholder="e.g., Q42: Train speed km/h to m/s conversion"
              className={inputClass}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Incorrect Response" htmlFor="m-inc">
              <input
                id="m-inc"
                type="text"
                value={form.incorrectResponse}
                onChange={(e) => setForm({ ...form, incorrectResponse: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Correct Response *" htmlFor="m-cor">
              <input
                id="m-cor"
                type="text"
                value={form.correctResponse}
                onChange={(e) => setForm({ ...form, correctResponse: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="Explanation" htmlFor="m-exp">
            <textarea
              id="m-exp"
              rows={2}
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
              className={inputClass}
            />
          </Field>

          <Field label="Correction Strategy" htmlFor="m-strat">
            <input
              id="m-strat"
              type="text"
              value={form.correctionStrategy}
              onChange={(e) => setForm({ ...form, correctionStrategy: e.target.value })}
              placeholder="Concrete habit or drill to prevent repeating this error"
              className={inputClass}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Review Date" htmlFor="m-rev">
              <input
                id="m-rev"
                type="date"
                value={form.reviewDate}
                onChange={(e) => setForm({ ...form, reviewDate: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Occurrences" htmlFor="m-occ">
              <input
                id="m-occ"
                type="number"
                min={1}
                value={form.occurrenceCount}
                onChange={(e) => setForm({ ...form, occurrenceCount: Number(e.target.value || 1) })}
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Save Mistake
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
