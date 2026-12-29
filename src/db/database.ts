import Dexie, { type Table } from 'dexie'
import {
  DEFAULT_MARKING_SCHEME,
  DEFAULT_PREFERENCES_THRESHOLDS,
  MAHARASHTRA_POLICE_BHARTI_SUBJECTS,
  SCHEMA_VERSION,
} from '../lib/constants'
import { generateId, nowIso } from '../lib/utils'
import type {
  AppMetaEntry,
  AppPreferences,
  Exam,
  ExamHistoryLogEntry,
  ExamResult,
  IntegrityReport,
  Mistake,
  Profile,
  RevisionRecord,
  StudyPlan,
  StudySession,
  Subject,
  Topic,
} from '../types/domain'

export class ShadowIQDatabase extends Dexie {
  profiles!: Table<Profile, string>
  subjects!: Table<Subject, string>
  topics!: Table<Topic, string>
  exams!: Table<Exam, string>
  examResults!: Table<ExamResult, string>
  examHistoryLog!: Table<ExamHistoryLogEntry, string>
  mistakes!: Table<Mistake, string>
  studySessions!: Table<StudySession, string>
  studyPlans!: Table<StudyPlan, string>
  revisions!: Table<RevisionRecord, string>
  preferences!: Table<AppPreferences, string>
  appMeta!: Table<AppMetaEntry, string>

  constructor(name = 'ShadowIQDB') {
    super(name)

    // Schema v1 — normalized, versioned, strictly isolated by profileId
    this.version(1).stores({
      profiles: 'id, name, isDemo, createdAt',
      subjects: 'id, profileId, [profileId+name]',
      topics: 'id, profileId, subjectId, [profileId+subjectId]',
      exams: 'id, profileId, date, category, [profileId+date]',
      examResults: 'id, &examId, profileId, recordedAt',
      examHistoryLog: 'id, profileId, examId, timestamp',
      mistakes: 'id, profileId, examId, subjectId, topicId, category, status, reviewDate',
      studySessions: 'id, profileId, subjectId, date, sessionType',
      studyPlans: 'id, profileId, updatedAt',
      revisions: 'id, profileId, subjectId, topicId, scheduledDate, status',
      preferences: 'id',
      appMeta: 'key',
    })
  }
}

export const db = new ShadowIQDatabase()

/** Seed Maharashtra Police Bharti 9 default subjects & starter topics for a profile */
export function buildDefaultSubjectsAndTopics(profileId: string): {
  subjects: Subject[]
  topics: Topic[]
} {
  const timestamp = nowIso()
  const subjects: Subject[] = []
  const topics: Topic[] = []

  for (const seed of MAHARASHTRA_POLICE_BHARTI_SUBJECTS) {
    const subjectId = generateId('sub')
    subjects.push({
      id: subjectId,
      profileId,
      name: seed.name,
      code: seed.code,
      weightage: seed.weightage,
      isDefault: true,
      color: seed.color,
      createdAt: timestamp,
      updatedAt: timestamp,
    })

    for (const topicName of seed.topics) {
      topics.push({
        id: generateId('top'),
        profileId,
        subjectId,
        name: topicName,
        difficulty: 'moderate',
        createdAt: timestamp,
        updatedAt: timestamp,
      })
    }
  }

  return { subjects, topics }
}

/**
 * Ensures database has at least one clean default profile (Maharashtra Police Bharti)
 * and global preferences. Never creates fabricated exam results in production.
 */
export async function ensureInitialized(database: ShadowIQDatabase = db): Promise<AppPreferences> {
  return database.transaction(
    'rw',
    [database.profiles, database.subjects, database.topics, database.preferences, database.appMeta],
    async () => {
      const existingProfiles = await database.profiles.toArray()
      let activeProfileId = existingProfiles[0]?.id

      if (existingProfiles.length === 0) {
        const timestamp = nowIso()
        const profile: Profile = {
          id: generateId('prof'),
          name: 'Maharashtra Police Bharti',
          category: 'Maharashtra Police Bharti',
          description:
            'Primary preparation workspace with 9 default subjects. Configure your exam-specific marking rules per test.',
          isDemo: false,
          defaultMarkingScheme: { ...DEFAULT_MARKING_SCHEME },
          defaultDurationMinutes: 90,
          targetScorePercentage: 85,
          createdAt: timestamp,
          updatedAt: timestamp,
        }
        await database.profiles.add(profile)
        const { subjects, topics } = buildDefaultSubjectsAndTopics(profile.id)
        await database.subjects.bulkAdd(subjects)
        await database.topics.bulkAdd(topics)
        activeProfileId = profile.id
      }

      const existingPrefs = await database.preferences.get('global')
      if (existingPrefs) {
        const profileExists = await database.profiles.get(existingPrefs.activeProfileId)
        if (!profileExists && activeProfileId) {
          const updated: AppPreferences = {
            ...existingPrefs,
            activeProfileId,
            updatedAt: nowIso(),
          }
          await database.preferences.put(updated)
          return updated
        }
        return existingPrefs
      }

      const prefs: AppPreferences = {
        id: 'global',
        activeProfileId: activeProfileId!,
        theme: 'dark',
        aiProvider: 'local',
        aiProxyUrl: '',
        showMetricExplanations: true,
        ...DEFAULT_PREFERENCES_THRESHOLDS,
        updatedAt: nowIso(),
      }
      await database.preferences.put(prefs)
      await database.appMeta.put({ key: 'schemaVersion', value: String(SCHEMA_VERSION) })
      return prefs
    },
  )
}

/**
 * Verifies referential integrity, exam-result 1:1 linkage, and count invariants.
 */
export async function runIntegrityCheck(database: ShadowIQDatabase = db): Promise<IntegrityReport> {
  const [profiles, subjects, topics, exams, examResults, mistakes, studySessions, studyPlans, revisions] =
    await Promise.all([
      database.profiles.toArray(),
      database.subjects.toArray(),
      database.topics.toArray(),
      database.exams.toArray(),
      database.examResults.toArray(),
      database.mistakes.toArray(),
      database.studySessions.toArray(),
      database.studyPlans.toArray(),
      database.revisions.toArray(),
    ])

  const issues: string[] = []
  const profileIds = new Set(profiles.map((p) => p.id))
  const subjectIds = new Set(subjects.map((s) => s.id))
  const examMap = new Map(exams.map((e) => [e.id, e]))
  const resultByExamId = new Map(examResults.map((r) => [r.examId, r]))

  for (const s of subjects) {
    if (!profileIds.has(s.profileId)) {
      issues.push(`Orphaned subject "${s.name}" (${s.id}) references missing profile ${s.profileId}.`)
    }
  }
  for (const t of topics) {
    if (!subjectIds.has(t.subjectId)) {
      issues.push(`Orphaned topic "${t.name}" (${t.id}) references missing subject ${t.subjectId}.`)
    }
  }
  for (const exam of exams) {
    if (!profileIds.has(exam.profileId)) {
      issues.push(`Exam "${exam.name}" (${exam.id}) references missing profile ${exam.profileId}.`)
    }
    const result = resultByExamId.get(exam.id)
    if (!result) {
      issues.push(`Exam "${exam.name}" (${exam.id}) has no linked result record.`)
    } else {
      const sum = result.correct + result.incorrect + result.unattempted
      if (sum !== exam.totalQuestions) {
        issues.push(
          `Exam "${exam.name}" count invariant failed: ${result.correct}+${result.incorrect}+${result.unattempted}=${sum} !== ${exam.totalQuestions}.`,
        )
      }
      if (result.profileId !== exam.profileId) {
        issues.push(`Exam "${exam.name}" profile mismatch between exam and result.`)
      }
    }
  }
  for (const r of examResults) {
    if (!examMap.has(r.examId)) {
      issues.push(`Orphaned exam result (${r.id}) references missing exam ${r.examId}.`)
    }
  }
  for (const m of mistakes) {
    if (!profileIds.has(m.profileId)) {
      issues.push(`Mistake (${m.id}) references missing profile ${m.profileId}.`)
    }
    if (!subjectIds.has(m.subjectId)) {
      issues.push(`Mistake (${m.id}) references missing subject ${m.subjectId}.`)
    }
  }

  const checkedAt = nowIso()
  await database.appMeta.put({ key: 'lastIntegrityCheckAt', value: checkedAt })

  return {
    ok: issues.length === 0,
    checkedAt,
    issues,
    counts: {
      profiles: profiles.length,
      subjects: subjects.length,
      topics: topics.length,
      exams: exams.length,
      examResults: examResults.length,
      mistakes: mistakes.length,
      studySessions: studySessions.length,
      studyPlans: studyPlans.length,
      revisions: revisions.length,
    },
  }
}

export async function clearAllDatabaseData(database: ShadowIQDatabase = db): Promise<AppPreferences> {
  await database.transaction(
    'rw',
    [
      database.profiles,
      database.subjects,
      database.topics,
      database.exams,
      database.examResults,
      database.examHistoryLog,
      database.mistakes,
      database.studySessions,
      database.studyPlans,
      database.revisions,
      database.preferences,
      database.appMeta,
    ],
    async () => {
      await Promise.all([
        database.profiles.clear(),
        database.subjects.clear(),
        database.topics.clear(),
        database.exams.clear(),
        database.examResults.clear(),
        database.examHistoryLog.clear(),
        database.mistakes.clear(),
        database.studySessions.clear(),
        database.studyPlans.clear(),
        database.revisions.clear(),
        database.preferences.clear(),
        database.appMeta.clear(),
      ])
    },
  )
  return ensureInitialized(database)
}
