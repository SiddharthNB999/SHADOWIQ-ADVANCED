import { create } from 'zustand'
import {
  buildDefaultSubjectsAndTopics,
  db,
  ensureInitialized,
  runIntegrityCheck,
} from '../db/database'
import { createDemoWorkspace } from '../db/demoSeed'
import { DEFAULT_MARKING_SCHEME } from '../lib/constants'
import {
  examEntrySchema,
  mistakeSchema,
  profileSchema,
  studySessionSchema,
  subjectSchema,
  topicSchema,
  type ExamEntryInput,
} from '../lib/schemas'
import { generateId, nowIso } from '../lib/utils'
import type {
  AppPreferences,
  AppRoute,
  Exam,
  ExamHistoryLogEntry,
  ExamResult,
  ExamWithResult,
  IntegrityReport,
  Mistake,
  MistakeStatus,
  Profile,
  RevisionRecord,
  StudyPlan,
  StudySession,
  Subject,
  ThemeMode,
  Topic,
} from '../types/domain'

export interface ToastItem {
  id: string
  tone: 'success' | 'error' | 'info' | 'warning'
  message: string
}

interface AppState {
  initialized: boolean
  loading: boolean
  error: string | null
  route: AppRoute
  preferences: AppPreferences | null
  profiles: Profile[]
  activeProfileId: string | null
  subjects: Subject[]
  topics: Topic[]
  examRecords: ExamWithResult[]
  historyLog: ExamHistoryLogEntry[]
  mistakes: Mistake[]
  studySessions: StudySession[]
  studyPlans: StudyPlan[]
  revisions: RevisionRecord[]
  toasts: ToastItem[]
  lastIntegrityReport: IntegrityReport | null
  isOnline: boolean
  editingExamId: string | null

  // Actions
  setRoute: (route: AppRoute) => void
  setEditingExamId: (id: string | null) => void
  setOnline: (online: boolean) => void
  pushToast: (tone: ToastItem['tone'], message: string) => void
  dismissToast: (id: string) => void

  bootstrap: () => Promise<void>
  reloadActiveProfileData: (profileId?: string) => Promise<void>
  setTheme: (theme: ThemeMode) => Promise<void>
  updatePreferences: (patch: Partial<AppPreferences>) => Promise<void>

  // Profile actions
  switchProfile: (profileId: string) => Promise<void>
  createProfile: (input: {
    name: string
    category: string
    description: string
    defaultMarkingScheme: Profile['defaultMarkingScheme']
    defaultDurationMinutes: number
    targetScorePercentage: number
    targetExamDate?: string
    includeDefaultSubjects?: boolean
  }) => Promise<{ ok: boolean; error?: string; profileId?: string }>
  updateProfile: (id: string, patch: Partial<Profile>) => Promise<void>
  deleteProfile: (id: string) => Promise<{ ok: boolean; error?: string }>
  loadDemoWorkspace: () => Promise<void>

  // Subject & topic actions
  addSubject: (input: { name: string; code: string; weightage?: number; color: string }) => Promise<{ ok: boolean; error?: string }>
  deleteSubject: (subjectId: string) => Promise<void>
  addTopic: (input: { subjectId: string; name: string; difficulty?: Topic['difficulty'] }) => Promise<{ ok: boolean; error?: string }>
  deleteTopic: (topicId: string) => Promise<void>

  // Exam actions
  saveExam: (input: ExamEntryInput, existingExamId?: string) => Promise<{ ok: boolean; errors?: Record<string, string>; message?: string }>
  deleteExam: (examId: string) => Promise<void>

  // Mistake actions
  saveMistake: (input: unknown, existingId?: string) => Promise<{ ok: boolean; error?: string }>
  updateMistakeStatus: (id: string, status: MistakeStatus) => Promise<void>
  incrementMistakeOccurrence: (id: string) => Promise<void>
  deleteMistake: (id: string) => Promise<void>

  // Study sessions, plans, revisions
  addStudySession: (input: unknown) => Promise<{ ok: boolean; error?: string }>
  deleteStudySession: (id: string) => Promise<void>
  saveStudyPlan: (plan: StudyPlan) => Promise<void>
  deleteStudyPlan: (id: string) => Promise<void>
  addRevision: (rev: Omit<RevisionRecord, 'id' | 'profileId'>) => Promise<void>
  completeRevision: (id: string, accuracyAfter?: number) => Promise<void>
  deleteRevision: (id: string) => Promise<void>

  checkIntegrity: () => Promise<IntegrityReport>
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  const resolved = theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme
  root.classList.toggle('dark', resolved === 'dark')
  root.classList.toggle('light', resolved === 'light')
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#060913' : '#f8fafc')
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  loading: true,
  error: null,
  route: 'command',
  preferences: null,
  profiles: [],
  activeProfileId: null,
  subjects: [],
  topics: [],
  examRecords: [],
  historyLog: [],
  mistakes: [],
  studySessions: [],
  studyPlans: [],
  revisions: [],
  toasts: [],
  lastIntegrityReport: null,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  editingExamId: null,

  setRoute: (route) => set({ route }),
  setEditingExamId: (editingExamId) => set({ editingExamId }),
  setOnline: (isOnline) => set({ isOnline }),

  pushToast: (tone, message) => {
    const id = generateId('toast')
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, tone, message }] }))
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
    }, 4500)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  bootstrap: async () => {
    try {
      set({ loading: true, error: null })
      const prefs = await ensureInitialized()
      applyThemeToDom(prefs.theme)
      const profiles = await db.profiles.toArray()
      profiles.sort((a, b) => Number(a.isDemo) - Number(b.isDemo) || a.createdAt.localeCompare(b.createdAt))
      set({
        preferences: prefs,
        profiles,
        activeProfileId: prefs.activeProfileId,
      })
      await get().reloadActiveProfileData(prefs.activeProfileId)
      set({ initialized: true, loading: false })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize IndexedDB database.'
      set({ error: msg, loading: false, initialized: true })
    }
  },

  reloadActiveProfileData: async (explicitProfileId) => {
    const profileId = explicitProfileId ?? get().activeProfileId
    const profiles = await db.profiles.toArray()
    profiles.sort((a, b) => Number(a.isDemo) - Number(b.isDemo) || a.createdAt.localeCompare(b.createdAt))

    if (!profileId || !profiles.some((p) => p.id === profileId)) {
      const fallback = profiles[0]?.id ?? null
      if (!fallback) {
        set({ profiles, activeProfileId: null, subjects: [], topics: [], examRecords: [], historyLog: [], mistakes: [], studySessions: [], studyPlans: [], revisions: [] })
        return
      }
      return get().reloadActiveProfileData(fallback)
    }

    const [subjects, topics, exams, results, historyLog, mistakes, studySessions, studyPlans, revisions] =
      await Promise.all([
        db.subjects.where('profileId').equals(profileId).toArray(),
        db.topics.where('profileId').equals(profileId).toArray(),
        db.exams.where('profileId').equals(profileId).toArray(),
        db.examResults.where('profileId').equals(profileId).toArray(),
        db.examHistoryLog.where('profileId').equals(profileId).toArray(),
        db.mistakes.where('profileId').equals(profileId).toArray(),
        db.studySessions.where('profileId').equals(profileId).toArray(),
        db.studyPlans.where('profileId').equals(profileId).toArray(),
        db.revisions.where('profileId').equals(profileId).toArray(),
      ])

    const resultMap = new Map(results.map((r) => [r.examId, r]))
    const examRecords: ExamWithResult[] = exams
      .filter((exam) => resultMap.has(exam.id))
      .map((exam) => ({ exam, result: resultMap.get(exam.id)! }))
      .sort((a, b) => b.exam.date.localeCompare(a.exam.date) || b.exam.createdAt.localeCompare(a.exam.createdAt))

    subjects.sort((a, b) => (b.weightage ?? 0) - (a.weightage ?? 0) || a.name.localeCompare(b.name))
    historyLog.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    mistakes.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    studySessions.sort((a, b) => b.date.localeCompare(a.date) || b.completedAt.localeCompare(a.completedAt))
    revisions.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))

    set({
      profiles,
      activeProfileId: profileId,
      subjects,
      topics,
      examRecords,
      historyLog,
      mistakes,
      studySessions,
      studyPlans,
      revisions,
    })
  },

  setTheme: async (theme) => {
    applyThemeToDom(theme)
    await get().updatePreferences({ theme })
  },

  updatePreferences: async (patch) => {
    const current = get().preferences
    if (!current) return
    const updated: AppPreferences = { ...current, ...patch, updatedAt: nowIso() }
    await db.preferences.put(updated)
    set({ preferences: updated })
  },

  switchProfile: async (profileId) => {
    const exists = get().profiles.some((p) => p.id === profileId)
    if (!exists) return
    await get().updatePreferences({ activeProfileId: profileId })
    await get().reloadActiveProfileData(profileId)
    set({ editingExamId: null })
    const prof = get().profiles.find((p) => p.id === profileId)
    get().pushToast('info', `Switched to "${prof?.name ?? 'Profile'}"`)
  },

  createProfile: async (input) => {
    const parsed = profileSchema.safeParse({
      name: input.name,
      category: input.category,
      description: input.description,
      defaultMarkingScheme: input.defaultMarkingScheme ?? DEFAULT_MARKING_SCHEME,
      defaultDurationMinutes: input.defaultDurationMinutes,
      targetScorePercentage: input.targetScorePercentage,
      targetExamDate: input.targetExamDate ?? '',
    })
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid profile details.' }
    }

    const ts = nowIso()
    const profile: Profile = {
      id: generateId('prof'),
      name: parsed.data.name,
      category: parsed.data.category,
      description: parsed.data.description,
      isDemo: false,
      defaultMarkingScheme: parsed.data.defaultMarkingScheme,
      defaultDurationMinutes: parsed.data.defaultDurationMinutes,
      targetScorePercentage: parsed.data.targetScorePercentage,
      targetExamDate: parsed.data.targetExamDate || undefined,
      createdAt: ts,
      updatedAt: ts,
    }

    await db.transaction('rw', [db.profiles, db.subjects, db.topics, db.preferences], async () => {
      await db.profiles.add(profile)
      if (input.includeDefaultSubjects !== false) {
        const { subjects, topics } = buildDefaultSubjectsAndTopics(profile.id)
        await db.subjects.bulkAdd(subjects)
        await db.topics.bulkAdd(topics)
      }
      const prefs = await db.preferences.get('global')
      if (prefs) {
        await db.preferences.put({ ...prefs, activeProfileId: profile.id, updatedAt: ts })
      }
    })

    const prefs = await db.preferences.get('global')
    if (prefs) set({ preferences: prefs })
    await get().reloadActiveProfileData(profile.id)
    get().pushToast('success', `Created profile "${profile.name}".`)
    return { ok: true, profileId: profile.id }
  },

  updateProfile: async (id, patch) => {
    const existing = await db.profiles.get(id)
    if (!existing) return
    await db.profiles.put({ ...existing, ...patch, updatedAt: nowIso() })
    await get().reloadActiveProfileData()
    get().pushToast('success', 'Profile settings updated.')
  },

  deleteProfile: async (id) => {
    const profiles = await db.profiles.toArray()
    if (profiles.length <= 1) {
      return { ok: false, error: 'Cannot delete the last remaining profile.' }
    }
    const remaining = profiles.filter((p) => p.id !== id)
    const nextActiveId =
      get().activeProfileId === id ? remaining[0].id : get().activeProfileId!

    await db.transaction(
      'rw',
      [
        db.profiles,
        db.subjects,
        db.topics,
        db.exams,
        db.examResults,
        db.examHistoryLog,
        db.mistakes,
        db.studySessions,
        db.studyPlans,
        db.revisions,
        db.preferences,
      ],
      async () => {
        await Promise.all([
          db.profiles.delete(id),
          db.subjects.where('profileId').equals(id).delete(),
          db.topics.where('profileId').equals(id).delete(),
          db.exams.where('profileId').equals(id).delete(),
          db.examResults.where('profileId').equals(id).delete(),
          db.examHistoryLog.where('profileId').equals(id).delete(),
          db.mistakes.where('profileId').equals(id).delete(),
          db.studySessions.where('profileId').equals(id).delete(),
          db.studyPlans.where('profileId').equals(id).delete(),
          db.revisions.where('profileId').equals(id).delete(),
        ])
        const prefs = await db.preferences.get('global')
        if (prefs && prefs.activeProfileId === id) {
          await db.preferences.put({ ...prefs, activeProfileId: nextActiveId, updatedAt: nowIso() })
        }
      },
    )

    const prefs = await db.preferences.get('global')
    if (prefs) set({ preferences: prefs })
    await get().reloadActiveProfileData(nextActiveId)
    get().pushToast('success', 'Profile and its isolated data removed.')
    return { ok: true }
  },

  loadDemoWorkspace: async () => {
    const demo = await createDemoWorkspace()
    await get().updatePreferences({ activeProfileId: demo.id })
    await get().reloadActiveProfileData(demo.id)
    get().pushToast('info', 'Opened isolated [DEMO] workspace. Real profiles are untouched.')
  },

  addSubject: async (input) => {
    const profileId = get().activeProfileId
    if (!profileId) return { ok: false, error: 'No active profile.' }
    const parsed = subjectSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid subject.' }
    }
    const existing = get().subjects.find(
      (s) => s.name.toLowerCase() === parsed.data.name.toLowerCase(),
    )
    if (existing) return { ok: false, error: `Subject "${parsed.data.name}" already exists.` }

    const ts = nowIso()
    await db.subjects.add({
      id: generateId('sub'),
      profileId,
      name: parsed.data.name,
      code: parsed.data.code,
      weightage: parsed.data.weightage,
      isDefault: false,
      color: parsed.data.color,
      createdAt: ts,
      updatedAt: ts,
    })
    await get().reloadActiveProfileData()
    get().pushToast('success', `Added subject "${parsed.data.name}".`)
    return { ok: true }
  },

  deleteSubject: async (subjectId) => {
    await db.transaction('rw', [db.subjects, db.topics], async () => {
      await db.subjects.delete(subjectId)
      await db.topics.where('subjectId').equals(subjectId).delete()
    })
    await get().reloadActiveProfileData()
    get().pushToast('info', 'Subject removed.')
  },

  addTopic: async (input) => {
    const profileId = get().activeProfileId
    if (!profileId) return { ok: false, error: 'No active profile.' }
    const parsed = topicSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid topic.' }
    }
    const ts = nowIso()
    await db.topics.add({
      id: generateId('top'),
      profileId,
      subjectId: parsed.data.subjectId,
      name: parsed.data.name,
      difficulty: parsed.data.difficulty ?? 'moderate',
      createdAt: ts,
      updatedAt: ts,
    })
    await get().reloadActiveProfileData()
    get().pushToast('success', `Added topic "${parsed.data.name}".`)
    return { ok: true }
  },

  deleteTopic: async (topicId) => {
    await db.topics.delete(topicId)
    await get().reloadActiveProfileData()
  },

  saveExam: async (rawInput, existingExamId) => {
    const profileId = get().activeProfileId
    if (!profileId) return { ok: false, message: 'No active profile selected.' }

    const parsed = examEntrySchema.safeParse(rawInput)
    if (!parsed.success) {
      const errors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'form'
        if (!errors[key]) errors[key] = issue.message
      }
      return {
        ok: false,
        errors,
        message: parsed.error.issues[0]?.message ?? 'Examination validation failed.',
      }
    }

    const d = parsed.data
    const ts = nowIso()
    const examId = existingExamId ?? generateId('exam')

    await db.transaction(
      'rw',
      [db.exams, db.examResults, db.examHistoryLog],
      async () => {
        const prevExam = existingExamId ? await db.exams.get(existingExamId) : undefined
        const prevResult = existingExamId
          ? await db.examResults.where('examId').equals(existingExamId).first()
          : undefined

        const subjectIdsFromBreakdown = d.subjectBreakdowns.map((b) => b.subjectId)
        const mergedSubjectIds = Array.from(new Set([...d.subjectIds, ...subjectIdsFromBreakdown]))

        const exam: Exam = {
          id: examId,
          profileId,
          name: d.name,
          category: d.category,
          date: d.date,
          totalQuestions: d.totalQuestions,
          maxMarks: d.maxMarks,
          durationMinutes: d.durationMinutes,
          markingScheme: d.markingScheme,
          difficulty: d.difficulty,
          subjectIds: mergedSubjectIds,
          revision: prevExam ? prevExam.revision + 1 : 1,
          createdAt: prevExam?.createdAt ?? ts,
          updatedAt: ts,
        }

        const result: ExamResult = {
          id: prevResult?.id ?? generateId('res'),
          examId,
          profileId,
          correct: d.correct,
          incorrect: d.incorrect,
          unattempted: d.unattempted,
          timeConsumedMinutes: d.timeConsumedMinutes,
          subjectBreakdowns: d.subjectBreakdowns,
          topicBreakdowns: d.topicBreakdowns,
          questionRecords: d.questionRecords,
          notes: d.notes,
          recordedAt: prevResult?.recordedAt ?? ts,
          updatedAt: ts,
        }

        await db.exams.put(exam)
        await db.examResults.put(result)
        await db.examHistoryLog.add({
          id: generateId('log'),
          profileId,
          examId,
          action: prevExam ? 'updated' : 'created',
          snapshotName: exam.name,
          summary: `${prevExam ? `Rev ${exam.revision}: ` : ''}${result.correct}/${exam.totalQuestions} correct, ${result.incorrect} incorrect, ${result.unattempted} unattempted.`,
          timestamp: ts,
        })
      },
    )

    await get().reloadActiveProfileData()
    set({ editingExamId: null })
    get().pushToast(
      'success',
      existingExamId ? `Updated "${d.name}". Analytics recalculated.` : `Recorded "${d.name}".`,
    )
    return { ok: true }
  },

  deleteExam: async (examId) => {
    const profileId = get().activeProfileId
    if (!profileId) return
    const existing = await db.exams.get(examId)
    if (!existing) return
    await db.transaction(
      'rw',
      [db.exams, db.examResults, db.examHistoryLog],
      async () => {
        await db.exams.delete(examId)
        await db.examResults.where('examId').equals(examId).delete()
        await db.examHistoryLog.add({
          id: generateId('log'),
          profileId,
          examId,
          action: 'deleted',
          snapshotName: existing.name,
          summary: `Deleted record dated ${existing.date} (${existing.totalQuestions} questions).`,
          timestamp: nowIso(),
        })
      },
    )
    await get().reloadActiveProfileData()
    get().pushToast('info', `Deleted "${existing.name}". History updated.`)
  },

  saveMistake: async (input, existingId) => {
    const profileId = get().activeProfileId
    if (!profileId) return { ok: false, error: 'No active profile.' }
    const parsed = mistakeSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid mistake entry.' }
    }
    const ts = nowIso()
    const existing = existingId ? await db.mistakes.get(existingId) : undefined
    await db.mistakes.put({
      id: existingId ?? generateId('mst'),
      profileId,
      examId: parsed.data.examId || undefined,
      subjectId: parsed.data.subjectId,
      topicId: parsed.data.topicId || undefined,
      questionRef: parsed.data.questionRef,
      incorrectResponse: parsed.data.incorrectResponse,
      correctResponse: parsed.data.correctResponse,
      category: parsed.data.category,
      explanation: parsed.data.explanation,
      correctionStrategy: parsed.data.correctionStrategy,
      reviewDate: parsed.data.reviewDate || undefined,
      status: parsed.data.status,
      occurrenceCount: parsed.data.occurrenceCount,
      createdAt: existing?.createdAt ?? ts,
      updatedAt: ts,
    })
    await get().reloadActiveProfileData()
    get().pushToast('success', existingId ? 'Mistake updated.' : 'Mistake logged.')
    return { ok: true }
  },

  updateMistakeStatus: async (id, status) => {
    const existing = await db.mistakes.get(id)
    if (!existing) return
    await db.mistakes.put({ ...existing, status, updatedAt: nowIso() })
    await get().reloadActiveProfileData()
    get().pushToast('success', `Marked mistake as ${status}.`)
  },

  incrementMistakeOccurrence: async (id) => {
    const existing = await db.mistakes.get(id)
    if (!existing) return
    await db.mistakes.put({
      ...existing,
      occurrenceCount: existing.occurrenceCount + 1,
      status: existing.status === 'resolved' ? 'reviewing' : existing.status,
      updatedAt: nowIso(),
    })
    await get().reloadActiveProfileData()
    get().pushToast('info', 'Logged repeated occurrence.')
  },

  deleteMistake: async (id) => {
    await db.mistakes.delete(id)
    await get().reloadActiveProfileData()
    get().pushToast('info', 'Mistake deleted.')
  },

  addStudySession: async (input) => {
    const profileId = get().activeProfileId
    if (!profileId) return { ok: false, error: 'No active profile.' }
    const parsed = studySessionSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid study session.' }
    }
    await db.studySessions.add({
      id: generateId('ses'),
      profileId,
      subjectId: parsed.data.subjectId || undefined,
      topicId: parsed.data.topicId || undefined,
      date: parsed.data.date,
      durationMinutes: parsed.data.durationMinutes,
      sessionType: parsed.data.sessionType,
      notes: parsed.data.notes,
      completedAt: nowIso(),
    })
    await get().reloadActiveProfileData()
    get().pushToast('success', `Logged ${parsed.data.durationMinutes} min study session.`)
    return { ok: true }
  },

  deleteStudySession: async (id) => {
    await db.studySessions.delete(id)
    await get().reloadActiveProfileData()
  },

  saveStudyPlan: async (plan) => {
    await db.studyPlans.put({ ...plan, updatedAt: nowIso() })
    await get().reloadActiveProfileData()
    get().pushToast('success', 'Study plan saved.')
  },

  deleteStudyPlan: async (id) => {
    await db.studyPlans.delete(id)
    await get().reloadActiveProfileData()
    get().pushToast('info', 'Study plan removed.')
  },

  addRevision: async (rev) => {
    const profileId = get().activeProfileId
    if (!profileId) return
    await db.revisions.add({ ...rev, id: generateId('rev'), profileId })
    await get().reloadActiveProfileData()
    get().pushToast('success', 'Revision session scheduled.')
  },

  completeRevision: async (id, accuracyAfter) => {
    const existing = await db.revisions.get(id)
    if (!existing) return
    await db.revisions.put({
      ...existing,
      status: 'completed',
      completedDate: nowIso().slice(0, 10),
      accuracyAfter: accuracyAfter ?? existing.accuracyAfter,
    })
    await get().reloadActiveProfileData()
    get().pushToast('success', 'Revision completed.')
  },

  deleteRevision: async (id) => {
    await db.revisions.delete(id)
    await get().reloadActiveProfileData()
  },

  checkIntegrity: async () => {
    const report = await runIntegrityCheck()
    set({ lastIntegrityReport: report })
    return report
  },
}))
