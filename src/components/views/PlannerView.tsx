import { CalendarClock, CheckCircle2, Clock, Plus, Save, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { generateAdaptiveStudyPlan } from '../../analytics/planner'
import { SESSION_TYPE_LABELS } from '../../lib/constants'
import { formatDuration, formatShortDate, todayDateString } from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import { SESSION_TYPES, type SessionType } from '../../types/domain'
import {
  Badge,
  Button,
  Card,
  Field,
  InfoNote,
  inputClass,
  Modal,
  SectionHeader,
  StatCard,
} from '../ui/Primitives'

export function PlannerView() {
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const subjects = useAppStore((s) => s.subjects)
  const topics = useAppStore((s) => s.topics)
  const examRecords = useAppStore((s) => s.examRecords)
  const mistakes = useAppStore((s) => s.mistakes)
  const studySessions = useAppStore((s) => s.studySessions)
  const studyPlans = useAppStore((s) => s.studyPlans)
  const revisions = useAppStore((s) => s.revisions)
  const preferences = useAppStore((s) => s.preferences)
  const addStudySession = useAppStore((s) => s.addStudySession)
  const deleteStudySession = useAppStore((s) => s.deleteStudySession)
  const saveStudyPlan = useAppStore((s) => s.saveStudyPlan)
  const addRevision = useAppStore((s) => s.addRevision)
  const completeRevision = useAppStore((s) => s.completeRevision)
  const deleteRevision = useAppStore((s) => s.deleteRevision)

  const latestSavedPlan = studyPlans[0]
  const [dailyTarget, setDailyTarget] = useState(latestSavedPlan?.dailyTargetMinutes ?? 120)
  const [sessionModalOpen, setSessionModalOpen] = useState(false)
  const [revModalOpen, setRevModalOpen] = useState(false)

  const [sessionForm, setSessionForm] = useState({
    subjectId: subjects[0]?.id ?? '',
    date: todayDateString(),
    durationMinutes: '60',
    sessionType: 'study' as SessionType,
    notes: '',
  })
  const [sessionError, setSessionError] = useState<string | null>(null)

  const [revForm, setRevForm] = useState({
    subjectId: subjects[0]?.id ?? '',
    topicId: '',
    scheduledDate: todayDateString(),
    accuracyBefore: '',
    notes: '',
  })

  const generated = useMemo(
    () =>
      generateAdaptiveStudyPlan(
        activeProfileId ?? '',
        examRecords,
        subjects,
        topics,
        mistakes,
        studySessions,
        dailyTarget,
        preferences?.minSubjectQuestions ?? 15,
        preferences?.minTopicQuestions ?? 8,
      ),
    [activeProfileId, examRecords, subjects, topics, mistakes, studySessions, dailyTarget, preferences],
  )

  const subMap = new Map(subjects.map((s) => [s.id, s.name]))
  const topMap = new Map(topics.map((t) => [t.id, t.name]))

  const totalLoggedMinutes = studySessions.reduce((a, s) => a + s.durationMinutes, 0)
  const pendingRevisions = revisions.filter((r) => r.status === 'scheduled')

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault()
    setSessionError(null)
    const res = await addStudySession({
      subjectId: sessionForm.subjectId || undefined,
      date: sessionForm.date,
      durationMinutes: Number(sessionForm.durationMinutes),
      sessionType: sessionForm.sessionType,
      notes: sessionForm.notes,
    })
    if (!res.ok) {
      setSessionError(res.error ?? 'Invalid session.')
      return
    }
    setSessionModalOpen(false)
    setSessionForm((f) => ({ ...f, notes: '' }))
  }

  const handleSaveRevision = async (e: React.FormEvent) => {
    e.preventDefault()
    await addRevision({
      subjectId: revForm.subjectId || subjects[0]?.id || '',
      topicId: revForm.topicId || undefined,
      scheduledDate: revForm.scheduledDate,
      accuracyBefore: revForm.accuracyBefore ? Number(revForm.accuracyBefore) : undefined,
      notes: revForm.notes,
      status: 'scheduled',
    })
    setRevModalOpen(false)
    setRevForm((f) => ({ ...f, notes: '', accuracyBefore: '' }))
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Adaptive Study Planner"
        subtitle="Allocations adapt to real exam weaknesses and open mistakes. Unrecorded study hours are never assumed."
        action={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRevModalOpen(true)}>
              <CalendarClock className="h-4 w-4" /> Schedule Revision
            </Button>
            <Button variant="primary" size="sm" onClick={() => setSessionModalOpen(true)}>
              <Plus className="h-4 w-4" /> Log Study Session
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Daily Target"
          value={formatDuration(dailyTarget)}
          subtext={`${dailyTarget * 7}m weekly goal`}
          tone="cyan"
        />
        <StatCard
          label="Actual Logged Time"
          value={formatDuration(totalLoggedMinutes)}
          subtext={`${studySessions.length} recorded session(s)`}
          icon={<Clock className="h-4 w-4" />}
        />
        <StatCard
          label="Practice Tests / Wk"
          value={String(generated.plan.practiceTestsPerWeek)}
          subtext="Adaptive cadence"
          tone="violet"
        />
        <StatCard
          label="Mistake Review / Day"
          value={`${generated.plan.mistakeReviewMinutesPerDay}m`}
          subtext={`${mistakes.filter((m) => m.status !== 'resolved').length} open mistake(s)`}
        />
      </div>

      {/* Adjustable Daily Target */}
      <Card className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-ink">{generated.plan.title}</div>
            <p className="text-xs text-ink-muted mt-0.5">{generated.groundedSummary}</p>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() =>
              void saveStudyPlan({
                ...generated.plan,
                id: latestSavedPlan?.id ?? generated.plan.id,
                isCustom: true,
              })
            }
          >
            <Save className="h-3.5 w-3.5" /> Save Plan Snapshot
          </Button>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-border-subtle">
          <div className="flex justify-between text-xs">
            <label htmlFor="daily-target-slider" className="text-ink-muted font-medium">
              Adjust Daily Study Target
            </label>
            <span className="font-mono text-accent-cyan font-semibold">{dailyTarget} min / day</span>
          </div>
          <input
            id="daily-target-slider"
            type="range"
            min={30}
            max={480}
            step={15}
            value={dailyTarget}
            onChange={(e) => setDailyTarget(Number(e.target.value))}
            className="w-full accent-cyan-500"
          />
        </div>
      </Card>

      {/* Weekly Subject Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <SectionHeader
            title="Weekly Subject Allocation"
            subtitle="Weighted by exam weightage and detected weakness severity."
          />
          <div className="space-y-2">
            {generated.plan.subjectAllocations.map((alloc) => (
              <div
                key={alloc.subjectId}
                className="rounded-xl border border-border-subtle bg-surface-elevated p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-ink">
                      {subMap.get(alloc.subjectId) ?? 'Subject'}
                    </span>
                    <Badge
                      tone={
                        alloc.priority === 'critical'
                          ? 'rose'
                          : alloc.priority === 'high'
                            ? 'amber'
                            : alloc.priority === 'maintenance'
                              ? 'emerald'
                              : 'neutral'
                      }
                    >
                      {alloc.priority}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-ink-dim mt-1">{alloc.reason}</p>
                </div>
                <span className="font-mono text-xs font-semibold text-accent-cyan shrink-0">
                  {formatDuration(alloc.weeklyMinutes)}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <SectionHeader title="7-Day Action Schedule" subtitle="Balanced study, mistake review, revision, and mock tests." />
          <div className="space-y-2">
            {generated.dailyBreakdown.map((day) => (
              <div
                key={day.date}
                className="rounded-xl border border-border-subtle bg-surface-elevated px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] font-semibold text-ink-dim w-9 shrink-0">
                    {day.dayLabel}
                  </span>
                  <div className="min-w-0">
                    <div className="font-medium text-ink truncate">{day.focus}</div>
                    <div className="text-[10px] text-ink-dim">{formatShortDate(day.date)}</div>
                  </div>
                </div>
                <Badge
                  tone={
                    day.type === 'practice_test'
                      ? 'violet'
                      : day.type === 'mistake_review'
                        ? 'amber'
                        : 'cyan'
                  }
                >
                  {formatDuration(day.minutes)}
                </Badge>
              </div>
            ))}
          </div>
          {generated.plan.topicPriorities.length > 0 ? (
            <div className="pt-2 border-t border-border-subtle space-y-1.5">
              <div className="text-xs font-semibold text-ink">Priority Topics</div>
              {generated.plan.topicPriorities.map((tp) => (
                <div key={tp.topicId} className="text-[11px] text-ink-muted flex justify-between gap-2">
                  <span className="truncate">
                    • {topMap.get(tp.topicId) ?? 'Topic'} ({subMap.get(tp.subjectId)})
                  </span>
                  <span className="font-mono shrink-0">{tp.suggestedMinutes}m</span>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      </div>

      {/* Revision Schedule & Study Session Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <SectionHeader
            title={`Revision Schedule (${pendingRevisions.length} pending)`}
            subtitle="Record accuracy after revision to power Retention Analysis."
          />
          {revisions.length === 0 ? (
            <InfoNote>No revisions scheduled yet. Add revision checkpoints for weak topics.</InfoNote>
          ) : (
            <div className="space-y-2">
              {revisions.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-border-subtle bg-surface-elevated p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-ink truncate">
                      {subMap.get(r.subjectId) ?? 'Subject'}
                      {r.topicId ? ` · ${topMap.get(r.topicId)}` : ''}
                    </div>
                    <div className="text-[10px] text-ink-dim">
                      {formatShortDate(r.scheduledDate)} · {r.status}
                      {r.accuracyBefore !== undefined ? ` · Before: ${r.accuracyBefore}%` : ''}
                      {r.accuracyAfter !== undefined ? ` → After: ${r.accuracyAfter}%` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {r.status !== 'completed' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void completeRevision(r.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Delete revision"
                      onClick={() => void deleteRevision(r.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <SectionHeader
            title="Recorded Study Sessions"
            subtitle="Only sessions you explicitly log are counted."
          />
          {studySessions.length === 0 ? (
            <InfoNote>No study sessions logged yet. Click "Log Study Session" to track actual study time.</InfoNote>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {studySessions.map((ses) => (
                <div
                  key={ses.id}
                  className="rounded-xl border border-border-subtle bg-surface-elevated p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-ink truncate">
                      {ses.subjectId ? (subMap.get(ses.subjectId) ?? 'General') : 'General'} ·{' '}
                      <span className="text-ink-muted font-normal">
                        {SESSION_TYPE_LABELS[ses.sessionType]}
                      </span>
                    </div>
                    <div className="text-[10px] text-ink-dim">
                      {formatShortDate(ses.date)}
                      {ses.notes ? ` · ${ses.notes}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-accent-cyan font-semibold">
                      {formatDuration(ses.durationMinutes)}
                    </span>
                    <button
                      type="button"
                      aria-label="Delete study session"
                      onClick={() => void deleteStudySession(ses.id)}
                      className="text-ink-dim hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Log Study Session Modal */}
      <Modal open={sessionModalOpen} title="Log Study Session" onClose={() => setSessionModalOpen(false)} maxWidthClass="max-w-md">
        <form onSubmit={handleSaveSession} className="space-y-3.5">
          {sessionError ? (
            <div role="alert" className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
              {sessionError}
            </div>
          ) : null}
          <Field label="Subject" htmlFor="ses-sub">
            <select
              id="ses-sub"
              value={sessionForm.subjectId}
              onChange={(e) => setSessionForm({ ...sessionForm, subjectId: e.target.value })}
              className={inputClass}
            >
              <option value="">General / Multi-subject</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" htmlFor="ses-date">
              <input
                id="ses-date"
                type="date"
                value={sessionForm.date}
                onChange={(e) => setSessionForm({ ...sessionForm, date: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Duration (min)" htmlFor="ses-dur">
              <input
                id="ses-dur"
                type="number"
                inputMode="numeric"
                min={1}
                value={sessionForm.durationMinutes}
                onChange={(e) => setSessionForm({ ...sessionForm, durationMinutes: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
          <Field label="Session Type" htmlFor="ses-type">
            <select
              id="ses-type"
              value={sessionForm.sessionType}
              onChange={(e) => setSessionForm({ ...sessionForm, sessionType: e.target.value as SessionType })}
              className={inputClass}
            >
              {SESSION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SESSION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Notes (optional)" htmlFor="ses-notes">
            <input
              id="ses-notes"
              type="text"
              value={sessionForm.notes}
              onChange={(e) => setSessionForm({ ...sessionForm, notes: e.target.value })}
              placeholder="e.g., Completed 40 percentage PYQs"
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSessionModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Save Session
            </Button>
          </div>
        </form>
      </Modal>

      {/* Schedule Revision Modal */}
      <Modal open={revModalOpen} title="Schedule Revision Checkpoint" onClose={() => setRevModalOpen(false)} maxWidthClass="max-w-md">
        <form onSubmit={handleSaveRevision} className="space-y-3.5">
          <Field label="Subject" htmlFor="rev-sub">
            <select
              id="rev-sub"
              value={revForm.subjectId}
              onChange={(e) => setRevForm({ ...revForm, subjectId: e.target.value, topicId: '' })}
              className={inputClass}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Topic (optional)" htmlFor="rev-top">
            <select
              id="rev-top"
              value={revForm.topicId}
              onChange={(e) => setRevForm({ ...revForm, topicId: e.target.value })}
              className={inputClass}
            >
              <option value="">General Subject Revision</option>
              {topics
                .filter((t) => t.subjectId === revForm.subjectId)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Scheduled Date" htmlFor="rev-date">
              <input
                id="rev-date"
                type="date"
                value={revForm.scheduledDate}
                onChange={(e) => setRevForm({ ...revForm, scheduledDate: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Accuracy Before (%)" htmlFor="rev-acc">
              <input
                id="rev-acc"
                type="number"
                min={0}
                max={100}
                value={revForm.accuracyBefore}
                onChange={(e) => setRevForm({ ...revForm, accuracyBefore: e.target.value })}
                placeholder="Optional"
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
          <Field label="Notes" htmlFor="rev-notes">
            <input
              id="rev-notes"
              type="text"
              value={revForm.notes}
              onChange={(e) => setRevForm({ ...revForm, notes: e.target.value })}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setRevModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Schedule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
