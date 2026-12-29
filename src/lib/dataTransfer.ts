import {
  clearAllDatabaseData,
  db,
  ensureInitialized,
  runIntegrityCheck,
  type ShadowIQDatabase,
} from '../db/database'
import type {
  BackupEnvelope,
  DatabaseBackupPayload,
  Exam,
  ExamResult,
  IntegrityReport,
  Mistake,
  Subject,
  Topic,
} from '../types/domain'
import { APP_VERSION, SCHEMA_VERSION } from './constants'
import { backupEnvelopeSchema } from './schemas'
import { computeSha256, escapeCsvCell, nowIso } from './utils'

export interface ImportPreviewResult {
  valid: boolean
  errors: string[]
  warnings: string[]
  checksumValid: boolean
  schemaVersion?: number
  exportedAt?: string
  envelope?: BackupEnvelope
  summary: {
    profiles: number
    subjects: number
    topics: number
    exams: number
    examResults: number
    mistakes: number
    studySessions: number
    studyPlans: number
    revisions: number
    duplicateProfiles: number
    duplicateExams: number
    duplicateMistakes: number
  }
}

export async function exportDatabaseToJson(
  database: ShadowIQDatabase = db,
  profileId?: string,
): Promise<{ envelope: BackupEnvelope; json: string }> {
  const [
    profiles,
    subjects,
    topics,
    exams,
    examResults,
    examHistoryLog,
    mistakes,
    studySessions,
    studyPlans,
    revisions,
    preferences,
  ] = await Promise.all([
    profileId ? database.profiles.where('id').equals(profileId).toArray() : database.profiles.toArray(),
    profileId ? database.subjects.where('profileId').equals(profileId).toArray() : database.subjects.toArray(),
    profileId ? database.topics.where('profileId').equals(profileId).toArray() : database.topics.toArray(),
    profileId ? database.exams.where('profileId').equals(profileId).toArray() : database.exams.toArray(),
    profileId ? database.examResults.where('profileId').equals(profileId).toArray() : database.examResults.toArray(),
    profileId
      ? database.examHistoryLog.where('profileId').equals(profileId).toArray()
      : database.examHistoryLog.toArray(),
    profileId ? database.mistakes.where('profileId').equals(profileId).toArray() : database.mistakes.toArray(),
    profileId
      ? database.studySessions.where('profileId').equals(profileId).toArray()
      : database.studySessions.toArray(),
    profileId ? database.studyPlans.where('profileId').equals(profileId).toArray() : database.studyPlans.toArray(),
    profileId ? database.revisions.where('profileId').equals(profileId).toArray() : database.revisions.toArray(),
    profileId ? Promise.resolve(undefined) : database.preferences.get('global'),
  ])

  const data: DatabaseBackupPayload = {
    profiles,
    subjects,
    topics,
    exams,
    examResults,
    examHistoryLog,
    mistakes,
    studySessions,
    studyPlans,
    revisions,
    ...(preferences ? { preferences } : {}),
  }

  const canonicalData = JSON.stringify(data)
  const checksum = await computeSha256(canonicalData)
  const exportedAt = nowIso()

  const envelope: BackupEnvelope = {
    format: 'shadow-iq-backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt,
    appVersion: APP_VERSION,
    checksum,
    counts: {
      profiles: profiles.length,
      subjects: subjects.length,
      topics: topics.length,
      exams: exams.length,
      examResults: examResults.length,
      examHistoryLog: examHistoryLog.length,
      mistakes: mistakes.length,
      studySessions: studySessions.length,
      studyPlans: studyPlans.length,
      revisions: revisions.length,
    },
    data,
  }

  await database.appMeta.put({ key: 'lastBackupAt', value: exportedAt })
  return { envelope, json: JSON.stringify(envelope, null, 2) }
}

/** Placeholder schema migration pipeline for future backup versions */
function migrateBackupIfNeeded(raw: unknown): { migrated: unknown; warning?: string } {
  if (!raw || typeof raw !== 'object') return { migrated: raw }
  const obj = raw as Record<string, unknown>
  const ver = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 0
  if (ver === SCHEMA_VERSION) return { migrated: raw }
  if (ver < SCHEMA_VERSION && ver >= 1) {
    return {
      migrated: { ...obj, schemaVersion: SCHEMA_VERSION },
      warning: `Backup schema v${ver} will be migrated automatically to v${SCHEMA_VERSION}.`,
    }
  }
  return { migrated: raw }
}

export async function previewJsonImport(
  rawJson: string,
  database: ShadowIQDatabase = db,
): Promise<ImportPreviewResult> {
  const emptySummary = {
    profiles: 0,
    subjects: 0,
    topics: 0,
    exams: 0,
    examResults: 0,
    mistakes: 0,
    studySessions: 0,
    studyPlans: 0,
    revisions: 0,
    duplicateProfiles: 0,
    duplicateExams: 0,
    duplicateMistakes: 0,
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return {
      valid: false,
      errors: ['File is not valid JSON. Import rejected to protect existing records.'],
      warnings: [],
      checksumValid: false,
      summary: emptySummary,
    }
  }

  const { migrated, warning: migrationWarning } = migrateBackupIfNeeded(parsed)
  const validation = backupEnvelopeSchema.safeParse(migrated)

  if (!validation.success) {
    const errors = validation.error.issues
      .slice(0, 8)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
    return {
      valid: false,
      errors: ['Invalid SHADOW IQ backup structure.', ...errors],
      warnings: [],
      checksumValid: false,
      summary: emptySummary,
    }
  }

  const envelope = validation.data as BackupEnvelope
  const errors: string[] = []
  const warnings: string[] = migrationWarning ? [migrationWarning] : []

  if (envelope.schemaVersion > SCHEMA_VERSION) {
    errors.push(
      `Backup schema version (${envelope.schemaVersion}) is newer than this app supports (${SCHEMA_VERSION}). Update SHADOW IQ before importing.`,
    )
  }

  // Verify checksum integrity
  const computed = await computeSha256(JSON.stringify(envelope.data))
  const checksumValid = computed === envelope.checksum
  if (!checksumValid) {
    errors.push('Backup checksum mismatch — file may be corrupted or manually altered.')
  }

  // Verify mathematical invariants inside backup before allowing restore
  const examMap = new Map(envelope.data.exams.map((e) => [e.id, e]))
  for (const res of envelope.data.examResults) {
    const exam = examMap.get(res.examId)
    if (!exam) {
      errors.push(`Backup contains orphaned exam result (${res.id}) with no matching exam.`)
      continue
    }
    const sum = res.correct + res.incorrect + res.unattempted
    if (sum !== exam.totalQuestions) {
      errors.push(
        `Exam "${exam.name}" in backup fails validation: ${res.correct}+${res.incorrect}+${res.unattempted}=${sum} !== ${exam.totalQuestions}.`,
      )
    }
  }

  // Detect duplicates against existing database
  const [existingProfiles, existingExams, existingMistakes] = await Promise.all([
    database.profiles.toArray(),
    database.exams.toArray(),
    database.mistakes.toArray(),
  ])
  const existingProfileIds = new Set(existingProfiles.map((p) => p.id))
  const existingExamIds = new Set(existingExams.map((e) => e.id))
  const existingExamFingerprints = new Set(
    existingExams.map((e) => `${e.profileId}|${e.name.toLowerCase()}|${e.date}|${e.totalQuestions}`),
  )
  const existingMistakeIds = new Set(existingMistakes.map((m) => m.id))

  const duplicateProfiles = envelope.data.profiles.filter((p) => existingProfileIds.has(p.id)).length
  const duplicateExams = envelope.data.exams.filter(
    (e) =>
      existingExamIds.has(e.id) ||
      existingExamFingerprints.has(`${e.profileId}|${e.name.toLowerCase()}|${e.date}|${e.totalQuestions}`),
  ).length
  const duplicateMistakes = envelope.data.mistakes.filter((m) => existingMistakeIds.has(m.id)).length

  if (duplicateExams > 0) {
    warnings.push(
      `${duplicateExams} examination record(s) already exist locally. Merge mode will skip duplicates.`,
    )
  }
  if (duplicateProfiles > 0) {
    warnings.push(`${duplicateProfiles} profile(s) share IDs with existing workspaces.`)
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    checksumValid,
    schemaVersion: envelope.schemaVersion,
    exportedAt: envelope.exportedAt,
    envelope,
    summary: {
      profiles: envelope.data.profiles.length,
      subjects: envelope.data.subjects.length,
      topics: envelope.data.topics.length,
      exams: envelope.data.exams.length,
      examResults: envelope.data.examResults.length,
      mistakes: envelope.data.mistakes.length,
      studySessions: envelope.data.studySessions.length,
      studyPlans: envelope.data.studyPlans.length,
      revisions: envelope.data.revisions.length,
      duplicateProfiles,
      duplicateExams,
      duplicateMistakes,
    },
  }
}

export async function applyJsonImport(
  envelope: BackupEnvelope,
  mode: 'merge' | 'replace',
  database: ShadowIQDatabase = db,
): Promise<{ importedExams: number; skippedDuplicates: number; integrity: IntegrityReport }> {
  let importedExams = 0
  let skippedDuplicates = 0

  if (mode === 'replace') {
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
        ])
        await database.profiles.bulkPut(envelope.data.profiles)
        await database.subjects.bulkPut(envelope.data.subjects)
        await database.topics.bulkPut(envelope.data.topics)
        await database.exams.bulkPut(envelope.data.exams)
        await database.examResults.bulkPut(envelope.data.examResults)
        await database.examHistoryLog.bulkPut(envelope.data.examHistoryLog)
        await database.mistakes.bulkPut(envelope.data.mistakes)
        await database.studySessions.bulkPut(envelope.data.studySessions)
        await database.studyPlans.bulkPut(envelope.data.studyPlans)
        await database.revisions.bulkPut(envelope.data.revisions)
        if (envelope.data.preferences) {
          await database.preferences.put(envelope.data.preferences)
        }
        importedExams = envelope.data.exams.length
      },
    )
    await ensureInitialized(database)
  } else {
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
      ],
      async () => {
        const [exProfiles, exSubjects, exTopics, exExams, exResults, exLogs, exMistakes, exSessions, exPlans, exRevs] =
          await Promise.all([
            database.profiles.toArray(),
            database.subjects.toArray(),
            database.topics.toArray(),
            database.exams.toArray(),
            database.examResults.toArray(),
            database.examHistoryLog.toArray(),
            database.mistakes.toArray(),
            database.studySessions.toArray(),
            database.studyPlans.toArray(),
            database.revisions.toArray(),
          ])

        const pIds = new Set(exProfiles.map((x) => x.id))
        const sIds = new Set(exSubjects.map((x) => x.id))
        const tIds = new Set(exTopics.map((x) => x.id))
        const eIds = new Set(exExams.map((x) => x.id))
        const ePrints = new Set(
          exExams.map((e) => `${e.profileId}|${e.name.toLowerCase()}|${e.date}|${e.totalQuestions}`),
        )
        const rIds = new Set(exResults.map((x) => x.examId))
        const lIds = new Set(exLogs.map((x) => x.id))
        const mIds = new Set(exMistakes.map((x) => x.id))
        const sesIds = new Set(exSessions.map((x) => x.id))
        const plIds = new Set(exPlans.map((x) => x.id))
        const rvIds = new Set(exRevs.map((x) => x.id))

        await database.profiles.bulkAdd(envelope.data.profiles.filter((x) => !pIds.has(x.id)))
        await database.subjects.bulkAdd(envelope.data.subjects.filter((x) => !sIds.has(x.id)))
        await database.topics.bulkAdd(envelope.data.topics.filter((x) => !tIds.has(x.id)))

        const newExams: Exam[] = []
        const newExamIds = new Set<string>()
        for (const exam of envelope.data.exams) {
          const print = `${exam.profileId}|${exam.name.toLowerCase()}|${exam.date}|${exam.totalQuestions}`
          if (eIds.has(exam.id) || ePrints.has(print)) {
            skippedDuplicates += 1
          } else {
            newExams.push(exam)
            newExamIds.add(exam.id)
          }
        }
        await database.exams.bulkAdd(newExams)
        importedExams = newExams.length

        await database.examResults.bulkAdd(
          envelope.data.examResults.filter((x) => newExamIds.has(x.examId) && !rIds.has(x.examId)),
        )
        await database.examHistoryLog.bulkAdd(envelope.data.examHistoryLog.filter((x) => !lIds.has(x.id)))
        await database.mistakes.bulkAdd(envelope.data.mistakes.filter((x) => !mIds.has(x.id)))
        await database.studySessions.bulkAdd(envelope.data.studySessions.filter((x) => !sesIds.has(x.id)))
        await database.studyPlans.bulkAdd(envelope.data.studyPlans.filter((x) => !plIds.has(x.id)))
        await database.revisions.bulkAdd(envelope.data.revisions.filter((x) => !rvIds.has(x.id)))
      },
    )
  }

  const integrity = await runIntegrityCheck(database)
  return { importedExams, skippedDuplicates, integrity }
}

export function buildExamsCsv(
  exams: Exam[],
  results: ExamResult[],
  subjects: Subject[],
  computeRowMetrics: (exam: Exam, result: ExamResult) => {
    rawMarks: number
    netMarks: number
    accuracyPct: number | null
    attemptPct: number | null
    scorePct: number | null
    avgSecondsPerAttempted: number | null
  },
): string {
  const resultMap = new Map(results.map((r) => [r.examId, r]))
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]))
  const headers = [
    'Date',
    'Exam Name',
    'Category',
    'Difficulty',
    'Total Questions',
    'Max Marks',
    'Duration (min)',
    'Time Consumed (min)',
    'Negative Marking',
    'Positive Marks',
    'Negative Penalty',
    'Correct',
    'Incorrect',
    'Unattempted',
    'Raw Marks',
    'Net Marks',
    'Accuracy (%)',
    'Attempt (%)',
    'Score (%)',
    'Avg Time/Attempted (s)',
    'Subjects',
    'Notes',
  ]

  const rows = [headers.map(escapeCsvCell).join(',')]
  for (const exam of [...exams].sort((a, b) => a.date.localeCompare(b.date))) {
    const res = resultMap.get(exam.id)
    if (!res) continue
    const m = computeRowMetrics(exam, res)
    rows.push(
      [
        exam.date,
        exam.name,
        exam.category,
        exam.difficulty ?? '',
        exam.totalQuestions,
        exam.maxMarks,
        exam.durationMinutes,
        res.timeConsumedMinutes,
        exam.markingScheme.negativeMarkingEnabled ? 'Yes' : 'No',
        exam.markingScheme.positiveMarks,
        exam.markingScheme.negativePenalty,
        res.correct,
        res.incorrect,
        res.unattempted,
        m.rawMarks,
        m.netMarks,
        m.accuracyPct ?? '',
        m.attemptPct ?? '',
        m.scorePct ?? '',
        m.avgSecondsPerAttempted ?? '',
        exam.subjectIds.map((id) => subjectName.get(id) ?? id).join('; '),
        res.notes,
      ]
        .map(escapeCsvCell)
        .join(','),
    )
  }
  return rows.join('\n')
}

export function buildMistakesCsv(
  mistakes: Mistake[],
  subjects: Subject[],
  topics: Topic[],
): string {
  const sMap = new Map(subjects.map((s) => [s.id, s.name]))
  const tMap = new Map(topics.map((t) => [t.id, t.name]))
  const headers = [
    'Created At',
    'Subject',
    'Topic',
    'Category',
    'Status',
    'Occurrences',
    'Question / Reference',
    'Incorrect Response',
    'Correct Response',
    'Explanation',
    'Correction Strategy',
    'Review Date',
  ]
  const rows = [headers.map(escapeCsvCell).join(',')]
  for (const m of mistakes) {
    rows.push(
      [
        m.createdAt,
        sMap.get(m.subjectId) ?? '',
        m.topicId ? (tMap.get(m.topicId) ?? '') : '',
        m.category,
        m.status,
        m.occurrenceCount,
        m.questionRef,
        m.incorrectResponse,
        m.correctResponse,
        m.explanation,
        m.correctionStrategy,
        m.reviewDate ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    )
  }
  return rows.join('\n')
}

export { clearAllDatabaseData }
