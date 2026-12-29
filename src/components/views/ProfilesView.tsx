import { Check, FlaskConical, Plus, Trash2, UserCheck } from 'lucide-react'
import { useState } from 'react'
import { EXAM_CATEGORIES, SUBJECT_COLORS } from '../../lib/constants'
import { useAppStore } from '../../store/useAppStore'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Field,
  InfoNote,
  inputClass,
  Modal,
  SectionHeader,
} from '../ui/Primitives'

export function ProfilesView() {
  const profiles = useAppStore((s) => s.profiles)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const subjects = useAppStore((s) => s.subjects)
  const topics = useAppStore((s) => s.topics)
  const switchProfile = useAppStore((s) => s.switchProfile)
  const createProfile = useAppStore((s) => s.createProfile)
  const deleteProfile = useAppStore((s) => s.deleteProfile)
  const loadDemoWorkspace = useAppStore((s) => s.loadDemoWorkspace)
  const addSubject = useAppStore((s) => s.addSubject)
  const deleteSubject = useAppStore((s) => s.deleteSubject)
  const addTopic = useAppStore((s) => s.addTopic)
  const deleteTopic = useAppStore((s) => s.deleteTopic)

  const [newProfileOpen, setNewProfileOpen] = useState(false)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [profileErr, setProfileErr] = useState<string | null>(null)

  const [pf, setPf] = useState({
    name: '',
    category: 'Maharashtra Police Bharti',
    description: '',
    negativeMarkingEnabled: false,
    positiveMarks: '1',
    negativePenalty: '0.25',
    defaultDurationMinutes: '90',
    targetScorePercentage: '85',
    includeDefaultSubjects: true,
  })

  const [newSub, setNewSub] = useState({ name: '', code: '', weightage: '10', color: SUBJECT_COLORS[0] as string })
  const [subErr, setSubErr] = useState<string | null>(null)
  const [newTopic, setNewTopic] = useState({ subjectId: subjects[0]?.id ?? '', name: '' })
  const [topErr, setTopErr] = useState<string | null>(null)

  const hasDemoProfile = profiles.some((p) => p.isDemo)
  const activeProfile = profiles.find((p) => p.id === activeProfileId)

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileErr(null)
    const res = await createProfile({
      name: pf.name,
      category: pf.category,
      description: pf.description,
      defaultMarkingScheme: {
        negativeMarkingEnabled: pf.negativeMarkingEnabled,
        positiveMarks: Number(pf.positiveMarks),
        negativePenalty: pf.negativeMarkingEnabled ? Number(pf.negativePenalty) : 0,
      },
      defaultDurationMinutes: Number(pf.defaultDurationMinutes),
      targetScorePercentage: Number(pf.targetScorePercentage),
      includeDefaultSubjects: pf.includeDefaultSubjects,
    })
    if (!res.ok) {
      setProfileErr(res.error ?? 'Failed to create profile.')
      return
    }
    setNewProfileOpen(false)
    setPf((p) => ({ ...p, name: '', description: '' }))
  }

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubErr(null)
    const res = await addSubject({
      name: newSub.name,
      code: newSub.code,
      weightage: newSub.weightage ? Number(newSub.weightage) : undefined,
      color: newSub.color,
    })
    if (!res.ok) {
      setSubErr(res.error ?? 'Could not add subject.')
      return
    }
    setNewSub({
      name: '',
      code: '',
      weightage: '10',
      color: SUBJECT_COLORS[(subjects.length + 1) % SUBJECT_COLORS.length],
    })
  }

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault()
    setTopErr(null)
    const targetSub = newTopic.subjectId || subjects[0]?.id || ''
    const res = await addTopic({ subjectId: targetSub, name: newTopic.name })
    if (!res.ok) {
      setTopErr(res.error ?? 'Could not add topic.')
      return
    }
    setNewTopic({ subjectId: targetSub, name: '' })
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Examination Profiles"
        subtitle="Each profile keeps exams, subjects, topics, mistakes, study logs, and forecasts completely isolated."
        action={
          <>
            {!hasDemoProfile ? (
              <Button variant="outline" size="sm" onClick={() => void loadDemoWorkspace()}>
                <FlaskConical className="h-4 w-4" /> Create Demo Profile
              </Button>
            ) : null}
            <Button variant="primary" size="sm" onClick={() => setNewProfileOpen(true)}>
              <Plus className="h-4 w-4" /> New Profile
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {profiles.map((p) => {
          const isActive = p.id === activeProfileId
          return (
            <Card
              key={p.id}
              className={`space-y-3 ${isActive ? 'border-cyan-500/45' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-ink truncate">{p.name}</h3>
                    {isActive ? <Badge tone="cyan">Active</Badge> : null}
                    {p.isDemo ? <Badge tone="amber">DEMO</Badge> : null}
                  </div>
                  <p className="text-xs text-ink-muted mt-0.5">{p.category}</p>
                </div>
                {profiles.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Delete profile ${p.name}`}
                    onClick={() => setDeleteTargetId(p.id)}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-ink-dim hover:text-rose-400 hover:bg-surface-elevated"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              {p.description ? (
                <p className="text-[11px] text-ink-dim leading-snug">{p.description}</p>
              ) : null}

              <div className="flex items-center justify-between pt-2 border-t border-border-subtle text-[11px] text-ink-muted">
                <span>
                  Target: <span className="font-mono text-ink">{p.targetScorePercentage}%</span> · Default{' '}
                  <span className="font-mono text-ink">
                    +{p.defaultMarkingScheme.positiveMarks}
                    {p.defaultMarkingScheme.negativeMarkingEnabled
                      ? ` / −${p.defaultMarkingScheme.negativePenalty}`
                      : ''}
                  </span>
                </span>
                {!isActive ? (
                  <Button size="sm" variant="secondary" onClick={() => void switchProfile(p.id)}>
                    <UserCheck className="h-3.5 w-3.5" /> Switch
                  </Button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-cyan-500 font-medium">
                    <Check className="h-3.5 w-3.5" /> Selected
                  </span>
                )}
              </div>
            </Card>
          )
        })}
      </div>

      {/* Subject & Topic Customization */}
      <Card className="space-y-4">
        <SectionHeader
          title={`Subjects & Topics — ${activeProfile?.name ?? ''}`}
          subtitle="Pre-loaded with 9 Maharashtra Police Bharti subjects. Add, remove, or tailor freely."
        />

        <form onSubmit={handleAddSubject} className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-12 sm:col-span-5">
            <Field label="Add Subject" htmlFor="new-sub-name" error={subErr ?? undefined}>
              <input
                id="new-sub-name"
                type="text"
                value={newSub.name}
                onChange={(e) => setNewSub({ ...newSub, name: e.target.value })}
                placeholder="e.g., Computer Awareness"
                className={inputClass}
              />
            </Field>
          </div>
          <div className="col-span-4 sm:col-span-2">
            <Field label="Code" htmlFor="new-sub-code">
              <input
                id="new-sub-code"
                type="text"
                maxLength={6}
                value={newSub.code}
                onChange={(e) => setNewSub({ ...newSub, code: e.target.value })}
                placeholder="COMP"
                className={`${inputClass} uppercase font-mono`}
              />
            </Field>
          </div>
          <div className="col-span-4 sm:col-span-2">
            <Field label="Weight" htmlFor="new-sub-wt">
              <input
                id="new-sub-wt"
                type="number"
                min={0}
                max={100}
                value={newSub.weightage}
                onChange={(e) => setNewSub({ ...newSub, weightage: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
          <div className="col-span-4 sm:col-span-3">
            <Button type="submit" variant="primary" className="w-full">
              <Plus className="h-4 w-4" /> Add Subject
            </Button>
          </div>
        </form>

        <form onSubmit={handleAddTopic} className="grid grid-cols-12 gap-2 items-end pt-3 border-t border-border-subtle">
          <div className="col-span-12 sm:col-span-4">
            <Field label="Subject for Topic" htmlFor="new-top-sub">
              <select
                id="new-top-sub"
                value={newTopic.subjectId || subjects[0]?.id || ''}
                onChange={(e) => setNewTopic({ ...newTopic, subjectId: e.target.value })}
                className={inputClass}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="col-span-8 sm:col-span-5">
            <Field label="New Topic Name" htmlFor="new-top-name" error={topErr ?? undefined}>
              <input
                id="new-top-name"
                type="text"
                value={newTopic.name}
                onChange={(e) => setNewTopic({ ...newTopic, name: e.target.value })}
                placeholder="e.g., Pipes & Cisterns"
                className={inputClass}
              />
            </Field>
          </div>
          <div className="col-span-4 sm:col-span-3">
            <Button type="submit" variant="secondary" className="w-full">
              Add Topic
            </Button>
          </div>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          {subjects.map((s) => {
            const sTopics = topics.filter((t) => t.subjectId === s.id)
            return (
              <div
                key={s.id}
                className="rounded-xl border border-border-subtle bg-surface-elevated p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="text-xs font-semibold text-ink truncate">{s.name}</span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove subject ${s.name}`}
                    onClick={() => void deleteSubject(s.id)}
                    className="text-ink-dim hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {sTopics.length === 0 ? (
                    <span className="text-[10px] text-ink-dim">No topics added</span>
                  ) : (
                    sTopics.map((t) => (
                      <span
                        key={t.id}
                        className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface px-1.5 py-0.5 text-[10px] text-ink-muted"
                      >
                        {t.name}
                        <button
                          type="button"
                          aria-label={`Delete topic ${t.name}`}
                          onClick={() => void deleteTopic(t.id)}
                          className="text-ink-dim hover:text-rose-400 ml-0.5"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <Modal open={newProfileOpen} title="Create Examination Profile" onClose={() => setNewProfileOpen(false)} maxWidthClass="max-w-lg">
        <form onSubmit={handleCreateProfile} className="space-y-3.5">
          {profileErr ? (
            <div role="alert" className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
              {profileErr}
            </div>
          ) : null}
          <Field label="Profile Name *" htmlFor="pf-name">
            <input
              id="pf-name"
              type="text"
              value={pf.name}
              onChange={(e) => setPf({ ...pf, name: e.target.value })}
              placeholder="e.g., MPSC Combine 2027"
              className={inputClass}
            />
          </Field>
          <Field label="Examination Category" htmlFor="pf-cat">
            <select
              id="pf-cat"
              value={pf.category}
              onChange={(e) => setPf({ ...pf, category: e.target.value })}
              className={inputClass}
            >
              {EXAM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Default Duration (min)" htmlFor="pf-dur">
              <input
                id="pf-dur"
                type="number"
                value={pf.defaultDurationMinutes}
                onChange={(e) => setPf({ ...pf, defaultDurationMinutes: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </Field>
            <Field label="Target Score (%)" htmlFor="pf-tgt">
              <input
                id="pf-tgt"
                type="number"
                min={1}
                max={100}
                value={pf.targetScorePercentage}
                onChange={(e) => setPf({ ...pf, targetScorePercentage: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </Field>
            <Field label="Default Marks / Correct" htmlFor="pf-pos">
              <input
                id="pf-pos"
                type="number"
                step="any"
                value={pf.positiveMarks}
                onChange={(e) => setPf({ ...pf, positiveMarks: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </Field>
            <Field label="Negative Penalty" htmlFor="pf-pen">
              <input
                id="pf-pen"
                type="number"
                step="any"
                disabled={!pf.negativeMarkingEnabled}
                value={pf.negativeMarkingEnabled ? pf.negativePenalty : '0'}
                onChange={(e) => setPf({ ...pf, negativePenalty: e.target.value })}
                className={`${inputClass} font-mono disabled:opacity-50`}
              />
            </Field>
          </div>
          <div className="flex flex-col gap-2 text-xs text-ink-muted">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pf.negativeMarkingEnabled}
                onChange={(e) => setPf({ ...pf, negativeMarkingEnabled: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
              Enable negative marking by default for new exams in this profile
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pf.includeDefaultSubjects}
                onChange={(e) => setPf({ ...pf, includeDefaultSubjects: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
              Seed 9 Maharashtra Police Bharti default subjects &amp; starter topics
            </label>
          </div>
          <InfoNote>
            Marking rules can always be customized per individual examination inside the Examination Engine.
          </InfoNote>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setNewProfileOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Create Profile
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTargetId !== null}
        title="Delete Examination Profile?"
        description="This deletes the profile and every examination, mistake, study session, and revision inside it. Other profiles remain untouched."
        confirmLabel="Delete Profile"
        danger
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId) void deleteProfile(deleteTargetId)
          setDeleteTargetId(null)
        }}
      />
    </div>
  )
}
