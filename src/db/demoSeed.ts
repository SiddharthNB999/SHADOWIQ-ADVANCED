import { addDays, generateId, nowIso, todayDateString } from '../lib/utils'
import type {
  Exam,
  ExamHistoryLogEntry,
  ExamResult,
  Mistake,
  Profile,
  RevisionRecord,
  StudySession,
} from '../types/domain'
import { buildDefaultSubjectsAndTopics, db, type ShadowIQDatabase } from './database'

/**
 * Explicitly user-triggered DEMO workspace creator.
 * Creates an isolated profile marked `isDemo: true` with sample Maharashtra Police Bharti
 * exams, subject/topic breakdowns, mistakes, study sessions, and revisions.
 * Production user profiles NEVER receive fabricated records.
 */
export async function createDemoWorkspace(database: ShadowIQDatabase = db): Promise<Profile> {
  const existing = await database.profiles.where('isDemo').equals(1).first().catch(() => undefined)
  if (existing) return existing
  // Note: Dexie stores booleans cleanly; filter safely in case of boolean vs numeric key
  const allProfiles = await database.profiles.toArray()
  const existingDemo = allProfiles.find((p) => p.isDemo)
  if (existingDemo) return existingDemo

  const ts = nowIso()
  const today = todayDateString()
  const profileId = generateId('prof_demo')

  const profile: Profile = {
    id: profileId,
    name: '[DEMO] Police Bharti Sample',
    category: 'Maharashtra Police Bharti',
    description:
      'Sample demonstration environment containing illustrative mock test records. Safe to delete anytime without affecting real profiles.',
    isDemo: true,
    defaultMarkingScheme: {
      negativeMarkingEnabled: true,
      positiveMarks: 1,
      negativePenalty: 0.25,
    },
    defaultDurationMinutes: 90,
    targetScorePercentage: 85,
    targetExamDate: addDays(today, 75),
    createdAt: ts,
    updatedAt: ts,
  }

  const { subjects, topics } = buildDefaultSubjectsAndTopics(profileId)
  const subByName = new Map(subjects.map((s) => [s.name, s]))
  const topicBySub = new Map<string, typeof topics>()
  for (const t of topics) {
    const list = topicBySub.get(t.subjectId) ?? []
    list.push(t)
    topicBySub.set(t.subjectId, list)
  }

  const subId = (name: string) => subByName.get(name)?.id ?? subjects[0].id
  const topId = (subName: string, idx = 0) => {
    const list = topicBySub.get(subId(subName)) ?? []
    return list[idx % Math.max(list.length, 1)]?.id
  }

  interface DemoExamSpec {
    daysAgo: number
    name: string
    difficulty: Exam['difficulty']
    neg: boolean
    pos: number
    pen: number
    duration: number
    timeUsed: number
    rows: Array<[string, number, number, number, number]> // [subjectName, total, correct, incorrect, minutes]
    notes: string
  }

  const specs: DemoExamSpec[] = [
    {
      daysAgo: 42,
      name: '[DEMO] Full Mock Test #1',
      difficulty: 'moderate',
      neg: false,
      pos: 1,
      pen: 0,
      duration: 90,
      timeUsed: 86,
      rows: [
        ['Marathi Grammar', 25, 18, 5, 16],
        ['Mathematics', 25, 13, 9, 32],
        ['Reasoning', 25, 17, 6, 22],
        ['General Knowledge', 10, 6, 3, 6],
        ['History', 5, 3, 2, 3],
        ['Geography', 5, 3, 2, 4],
        ['Indian Constitution', 5, 2, 3, 3],
      ],
      notes: 'Baseline diagnostic mock. Slow on Mathematics word problems.',
    },
    {
      daysAgo: 35,
      name: '[DEMO] Full Mock Test #2',
      difficulty: 'moderate',
      neg: true,
      pos: 1,
      pen: 0.25,
      duration: 90,
      timeUsed: 84,
      rows: [
        ['Marathi Grammar', 25, 19, 5, 15],
        ['Mathematics', 25, 14, 8, 30],
        ['Reasoning', 25, 19, 5, 22],
        ['General Knowledge', 10, 7, 2, 7],
        ['History', 5, 4, 1, 3],
        ['Geography', 5, 3, 1, 4],
        ['Current Affairs', 5, 2, 3, 3],
      ],
      notes: 'First mock with 0.25 negative marking. Left a few tricky math items.',
    },
    {
      daysAgo: 28,
      name: '[DEMO] Full Mock Test #3',
      difficulty: 'hard',
      neg: true,
      pos: 1,
      pen: 0.25,
      duration: 90,
      timeUsed: 88,
      rows: [
        ['Marathi Grammar', 25, 20, 4, 16],
        ['Mathematics', 25, 13, 9, 33],
        ['Reasoning', 25, 18, 6, 23],
        ['General Knowledge', 10, 7, 3, 6],
        ['Indian Constitution', 5, 3, 2, 4],
        ['General Science', 5, 3, 1, 3],
        ['Current Affairs', 5, 2, 2, 3],
      ],
      notes: 'Hard paper; Time Speed & Distance cost significant time.',
    },
    {
      daysAgo: 21,
      name: '[DEMO] Full Mock Test #4',
      difficulty: 'moderate',
      neg: true,
      pos: 1,
      pen: 0.25,
      duration: 90,
      timeUsed: 81,
      rows: [
        ['Marathi Grammar', 25, 21, 3, 14],
        ['Mathematics', 25, 16, 6, 29],
        ['Reasoning', 25, 20, 4, 21],
        ['General Knowledge', 10, 8, 2, 6],
        ['History', 5, 4, 1, 4],
        ['Geography', 5, 4, 1, 4],
        ['Indian Constitution', 5, 3, 1, 3],
      ],
      notes: 'Clear progress after revising Sandhi rules and Percentage shortcuts.',
    },
    {
      daysAgo: 14,
      name: '[DEMO] Full Mock Test #5',
      difficulty: 'moderate',
      neg: true,
      pos: 1,
      pen: 0.25,
      duration: 90,
      timeUsed: 79,
      rows: [
        ['Marathi Grammar', 25, 22, 2, 13],
        ['Mathematics', 25, 17, 6, 28],
        ['Reasoning', 25, 21, 3, 20],
        ['General Knowledge', 10, 8, 1, 7],
        ['History', 5, 4, 1, 4],
        ['General Science', 5, 4, 1, 4],
        ['Current Affairs', 5, 3, 2, 3],
      ],
      notes: 'Improved pacing significantly — 11 minutes left to double check.',
    },
    {
      daysAgo: 8,
      name: '[DEMO] Sectional Drill — Math & Reasoning',
      difficulty: 'moderate',
      neg: false,
      pos: 1,
      pen: 0,
      duration: 45,
      timeUsed: 42,
      rows: [
        ['Mathematics', 25, 18, 6, 24],
        ['Reasoning', 25, 22, 3, 18],
      ],
      notes: 'Focused drill on arithmetic speed and coding-decoding accuracy.',
    },
    {
      daysAgo: 3,
      name: '[DEMO] Full Mock Test #6',
      difficulty: 'moderate',
      neg: true,
      pos: 1,
      pen: 0.25,
      duration: 90,
      timeUsed: 76,
      rows: [
        ['Marathi Grammar', 25, 23, 2, 12],
        ['Mathematics', 25, 19, 4, 26],
        ['Reasoning', 25, 22, 2, 20],
        ['General Knowledge', 10, 8, 2, 6],
        ['History', 5, 4, 1, 4],
        ['Geography', 5, 4, 1, 4],
        ['Indian Constitution', 5, 4, 1, 4],
      ],
      notes: 'Strongest full mock so far. Keep revising Constitutional Amendments.',
    },
  ]

  const exams: Exam[] = []
  const examResults: ExamResult[] = []
  const historyLogs: ExamHistoryLogEntry[] = []

  specs.forEach((spec, index) => {
    const totalQ = spec.rows.reduce((acc, r) => acc + r[1], 0)
    const correct = spec.rows.reduce((acc, r) => acc + r[2], 0)
    const incorrect = spec.rows.reduce((acc, r) => acc + r[3], 0)
    const unattempted = totalQ - correct - incorrect
    const examDate = addDays(today, -spec.daysAgo)
    const examId = generateId('exam_demo')
    const resultId = generateId('res_demo')

    const subjectBreakdowns = spec.rows.map(([sName, t, c, inc, mins]) => ({
      subjectId: subId(sName),
      totalQuestions: t,
      correct: c,
      incorrect: inc,
      unattempted: t - c - inc,
      timeConsumedMinutes: mins,
    }))

    const topicBreakdowns = [
      {
        subjectId: subId('Mathematics'),
        topicId: topId('Mathematics', 2) ?? '',
        totalQuestions: 5,
        correct: index < 3 ? 2 : 3 + (index >= 5 ? 1 : 0),
        incorrect: index < 3 ? 2 : 1,
        unattempted: index < 3 ? 1 : index >= 5 ? 0 : 1,
        timeConsumedMinutes: 8,
      },
      {
        subjectId: subId('Marathi Grammar'),
        topicId: topId('Marathi Grammar', 0) ?? '',
        totalQuestions: 5,
        correct: Math.min(5, 3 + Math.floor(index / 2)),
        incorrect: Math.max(0, 2 - Math.floor(index / 2)),
        unattempted: 0,
        timeConsumedMinutes: 3,
      },
    ].filter((tb) => Boolean(tb.topicId))

    exams.push({
      id: examId,
      profileId,
      name: spec.name,
      category: spec.name.includes('Sectional') ? 'Subject Sectional Test' : 'Maharashtra Police Bharti',
      date: examDate,
      totalQuestions: totalQ,
      maxMarks: totalQ * spec.pos,
      durationMinutes: spec.duration,
      markingScheme: {
        negativeMarkingEnabled: spec.neg,
        positiveMarks: spec.pos,
        negativePenalty: spec.pen,
      },
      difficulty: spec.difficulty,
      subjectIds: subjectBreakdowns.map((b) => b.subjectId),
      revision: 1,
      createdAt: ts,
      updatedAt: ts,
    })

    examResults.push({
      id: resultId,
      examId,
      profileId,
      correct,
      incorrect,
      unattempted,
      timeConsumedMinutes: spec.timeUsed,
      subjectBreakdowns,
      topicBreakdowns,
      notes: spec.notes,
      recordedAt: ts,
      updatedAt: ts,
    })

    historyLogs.push({
      id: generateId('log_demo'),
      profileId,
      examId,
      action: 'created',
      snapshotName: spec.name,
      summary: `DEMO sample record: ${correct}/${totalQ} correct (${incorrect} wrong, ${unattempted} skipped).`,
      timestamp: ts,
    })
  })

  const mistakes: Mistake[] = [
    {
      id: generateId('mst_demo'),
      profileId,
      examId: exams[2]?.id,
      subjectId: subId('Mathematics'),
      topicId: topId('Mathematics', 2),
      questionRef: 'Train crossing a platform relative speed (m/s vs km/h)',
      incorrectResponse: 'Multiplied by 18/5 instead of 5/18',
      correctResponse: 'Convert km/h to m/s using × 5/18',
      category: 'calculation_error',
      explanation: 'Always check final unit before substituting speed in Time = Distance / Speed.',
      correctionStrategy: 'Write units next to every number and practice 10 conversion drills daily.',
      reviewDate: addDays(today, 1),
      status: 'open',
      occurrenceCount: 4,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: generateId('mst_demo'),
      profileId,
      examId: exams[3]?.id,
      subjectId: subId('Mathematics'),
      topicId: topId('Mathematics', 4),
      questionRef: 'Compound Interest difference for 2 years formula',
      incorrectResponse: 'Computed simple interest twice without interest-on-interest term',
      correctResponse: 'CI - SI (2 yrs) = P × (R / 100)²',
      category: 'conceptual_misunderstanding',
      explanation: 'Difference between CI and SI for 2 years depends only on the second-year interest on first-year interest.',
      correctionStrategy: 'Derive the shortcut once and solve 15 previous-year CI/SI questions.',
      reviewDate: addDays(today, 2),
      status: 'reviewing',
      occurrenceCount: 3,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: generateId('mst_demo'),
      profileId,
      examId: exams[0]?.id,
      subjectId: subId('Indian Constitution'),
      topicId: topId('Indian Constitution', 0),
      questionRef: 'Article 32 vs Article 226 writ jurisdiction',
      incorrectResponse: 'Selected Article 226 for Supreme Court writ',
      correctResponse: 'Article 32 = Supreme Court, Article 226 = High Court',
      category: 'memory_failure',
      explanation: 'Confused Supreme Court and High Court constitutional writ articles.',
      correctionStrategy: 'Use spaced repetition flashcards for Articles 12–51A.',
      reviewDate: addDays(today, 3),
      status: 'open',
      occurrenceCount: 2,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: generateId('mst_demo'),
      profileId,
      examId: exams[4]?.id,
      subjectId: subId('Reasoning'),
      topicId: topId('Reasoning', 2),
      questionRef: 'Blood relation indirect phrasing — "ONLY son of my grandfather"',
      incorrectResponse: 'Answered Uncle instead of Father',
      correctResponse: 'Father (missed the word "only")',
      category: 'misreading_question',
      explanation: 'Rushed past the qualifier word "only" under timer pressure.',
      correctionStrategy: 'Circle qualifier words (only, not, except) and draw quick family trees.',
      reviewDate: addDays(today, 0),
      status: 'reviewing',
      occurrenceCount: 2,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: generateId('mst_demo'),
      profileId,
      examId: exams[1]?.id,
      subjectId: subId('Marathi Grammar'),
      topicId: topId('Marathi Grammar', 2),
      questionRef: 'Bhave Prayog vs Karmani Prayog identification',
      incorrectResponse: 'Marked Karmani Prayog despite both Karta and Karma having Vibhakti',
      correctResponse: 'Bhave Prayog',
      category: 'conceptual_misunderstanding',
      explanation: 'Verb remains unchanged (neuter singular) when both subject and object carry case markers.',
      correctionStrategy: 'Review the 3-step Prayog elimination checklist.',
      status: 'resolved',
      occurrenceCount: 1,
      createdAt: ts,
      updatedAt: ts,
    },
  ]

  const studySessions: StudySession[] = [
    { id: generateId('ses_demo'), profileId, subjectId: subId('Mathematics'), date: addDays(today, -36), durationMinutes: 95, sessionType: 'study', notes: 'Percentage & profit-loss core drills', completedAt: ts },
    { id: generateId('ses_demo'), profileId, subjectId: subId('Marathi Grammar'), date: addDays(today, -29), durationMinutes: 60, sessionType: 'revision', notes: 'Sandhi & Samas rules revision', completedAt: ts },
    { id: generateId('ses_demo'), profileId, subjectId: subId('Mathematics'), date: addDays(today, -22), durationMinutes: 120, sessionType: 'mistake_review', notes: 'Time Speed & Distance conversion practice', completedAt: ts },
    { id: generateId('ses_demo'), profileId, subjectId: subId('Reasoning'), date: addDays(today, -15), durationMinutes: 80, sessionType: 'practice_test', notes: 'Timed reasoning set', completedAt: ts },
    { id: generateId('ses_demo'), profileId, subjectId: subId('Indian Constitution'), date: addDays(today, -9), durationMinutes: 55, sessionType: 'study', notes: 'Fundamental Rights & Articles 12-35', completedAt: ts },
    { id: generateId('ses_demo'), profileId, subjectId: subId('Mathematics'), date: addDays(today, -4), durationMinutes: 110, sessionType: 'revision', notes: 'CI/SI formulas & PYQ set', completedAt: ts },
    { id: generateId('ses_demo'), profileId, subjectId: subId('Marathi Grammar'), date: addDays(today, -2), durationMinutes: 45, sessionType: 'revision', notes: 'Prayog quick quiz', completedAt: ts },
  ]

  const revisions: RevisionRecord[] = [
    {
      id: generateId('rev_demo'),
      profileId,
      subjectId: subId('Marathi Grammar'),
      topicId: topId('Marathi Grammar', 0),
      scheduledDate: addDays(today, -20),
      completedDate: addDays(today, -20),
      accuracyBefore: 60,
      accuracyAfter: 80,
      notes: 'First Sandhi revision cycle.',
      status: 'completed',
    },
    {
      id: generateId('rev_demo'),
      profileId,
      subjectId: subId('Marathi Grammar'),
      topicId: topId('Marathi Grammar', 0),
      scheduledDate: addDays(today, -6),
      completedDate: addDays(today, -6),
      accuracyBefore: 80,
      accuracyAfter: 92,
      notes: 'Second Sandhi revision — strong retention observed.',
      status: 'completed',
    },
    {
      id: generateId('rev_demo'),
      profileId,
      subjectId: subId('Mathematics'),
      topicId: topId('Mathematics', 2),
      scheduledDate: addDays(today, -12),
      completedDate: addDays(today, -12),
      accuracyBefore: 48,
      accuracyAfter: 65,
      notes: 'Unit conversion drill helped slightly.',
      status: 'completed',
    },
    {
      id: generateId('rev_demo'),
      profileId,
      subjectId: subId('Mathematics'),
      topicId: topId('Mathematics', 2),
      scheduledDate: addDays(today, -3),
      completedDate: addDays(today, -3),
      accuracyBefore: 65,
      accuracyAfter: 78,
      notes: 'Second review improved speed & reduced slips.',
      status: 'completed',
    },
  ]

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
      database.revisions,
    ],
    async () => {
      await database.profiles.add(profile)
      await database.subjects.bulkAdd(subjects)
      await database.topics.bulkAdd(topics)
      await database.exams.bulkAdd(exams)
      await database.examResults.bulkAdd(examResults)
      await database.examHistoryLog.bulkAdd(historyLogs)
      await database.mistakes.bulkAdd(mistakes)
      await database.studySessions.bulkAdd(studySessions)
      await database.revisions.bulkAdd(revisions)
    },
  )

  return profile
}
