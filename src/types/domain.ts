export type DifficultyLevel = 'easy' | 'moderate' | 'hard' | 'mixed'

export const MISTAKE_CATEGORIES = [
  'conceptual_misunderstanding',
  'calculation_error',
  'memory_failure',
  'misreading_question',
  'careless_mistake',
  'time_pressure',
  'guessing_error',
  'knowledge_gap',
] as const

export type MistakeCategory = (typeof MISTAKE_CATEGORIES)[number]

export const MISTAKE_STATUSES = ['open', 'reviewing', 'resolved'] as const
export type MistakeStatus = (typeof MISTAKE_STATUSES)[number]

export const SESSION_TYPES = ['study', 'revision', 'practice_test', 'mistake_review'] as const
export type SessionType = (typeof SESSION_TYPES)[number]

export const THEME_MODES = ['dark', 'light', 'system'] as const
export type ThemeMode = (typeof THEME_MODES)[number]

export const AI_PROVIDER_MODES = ['local', 'proxy'] as const
export type AIProviderMode = (typeof AI_PROVIDER_MODES)[number]

export const APP_ROUTES = [
  'command',
  'exams',
  'lab',
  'mistakes',
  'forecast',
  'planner',
  'coach',
  'history',
  'profiles',
  'data',
] as const
export type AppRoute = (typeof APP_ROUTES)[number]

export interface MarkingScheme {
  negativeMarkingEnabled: boolean
  positiveMarks: number
  negativePenalty: number
}

export interface Profile {
  id: string
  name: string
  category: string
  description: string
  isDemo: boolean
  defaultMarkingScheme: MarkingScheme
  defaultDurationMinutes: number
  targetScorePercentage: number
  targetExamDate?: string
  createdAt: string
  updatedAt: string
}

export interface Subject {
  id: string
  profileId: string
  name: string
  code: string
  weightage?: number
  isDefault: boolean
  color: string
  createdAt: string
  updatedAt: string
}

export interface Topic {
  id: string
  profileId: string
  subjectId: string
  name: string
  difficulty?: DifficultyLevel
  createdAt: string
  updatedAt: string
}

export interface ExamSubjectBreakdown {
  subjectId: string
  totalQuestions: number
  correct: number
  incorrect: number
  unattempted: number
  timeConsumedMinutes?: number
}

export interface ExamTopicBreakdown {
  subjectId: string
  topicId: string
  totalQuestions: number
  correct: number
  incorrect: number
  unattempted: number
  timeConsumedMinutes?: number
}

export interface QuestionRecord {
  questionNumber: number
  subjectId?: string
  topicId?: string
  outcome: 'correct' | 'incorrect' | 'unattempted'
  timeSeconds?: number
  userAnswer?: string
  correctAnswer?: string
}

/** Normalized examination configuration entity */
export interface Exam {
  id: string
  profileId: string
  name: string
  category: string
  date: string // YYYY-MM-DD
  totalQuestions: number
  maxMarks: number
  durationMinutes: number
  markingScheme: MarkingScheme
  difficulty?: DifficultyLevel
  subjectIds: string[]
  revision: number
  createdAt: string
  updatedAt: string
}

/** Normalized examination result entity (1:1 with Exam) */
export interface ExamResult {
  id: string
  examId: string
  profileId: string
  correct: number
  incorrect: number
  unattempted: number
  timeConsumedMinutes: number
  subjectBreakdowns: ExamSubjectBreakdown[]
  topicBreakdowns: ExamTopicBreakdown[]
  questionRecords?: QuestionRecord[]
  notes: string
  recordedAt: string
  updatedAt: string
}

/** Joined view used by analytics and UI layers (never stored directly) */
export interface ExamWithResult {
  exam: Exam
  result: ExamResult
}

export interface ExamHistoryLogEntry {
  id: string
  profileId: string
  examId: string
  action: 'created' | 'updated' | 'deleted' | 'restored'
  snapshotName: string
  summary: string
  timestamp: string
}

export interface Mistake {
  id: string
  profileId: string
  examId?: string
  subjectId: string
  topicId?: string
  questionRef: string
  incorrectResponse: string
  correctResponse: string
  category: MistakeCategory
  explanation: string
  correctionStrategy: string
  reviewDate?: string // YYYY-MM-DD
  status: MistakeStatus
  occurrenceCount: number
  createdAt: string
  updatedAt: string
}

export interface StudySession {
  id: string
  profileId: string
  subjectId?: string
  topicId?: string
  date: string // YYYY-MM-DD
  durationMinutes: number
  sessionType: SessionType
  notes: string
  completedAt: string
}

export interface SubjectAllocation {
  subjectId: string
  weeklyMinutes: number
  priority: 'critical' | 'high' | 'medium' | 'maintenance'
  reason: string
}

export interface TopicPriorityItem {
  subjectId: string
  topicId: string
  priority: 'critical' | 'high' | 'medium'
  reason: string
  suggestedMinutes: number
}

export interface StudyPlan {
  id: string
  profileId: string
  title: string
  dailyTargetMinutes: number
  weeklyTargetMinutes: number
  practiceTestsPerWeek: number
  subjectAllocations: SubjectAllocation[]
  topicPriorities: TopicPriorityItem[]
  mistakeReviewMinutesPerDay: number
  notes: string
  isCustom: boolean
  createdAt: string
  updatedAt: string
}

export interface RevisionRecord {
  id: string
  profileId: string
  subjectId: string
  topicId?: string
  mistakeId?: string
  scheduledDate: string // YYYY-MM-DD
  completedDate?: string // YYYY-MM-DD
  accuracyBefore?: number
  accuracyAfter?: number
  notes: string
  status: 'scheduled' | 'completed' | 'skipped'
}

export interface AppPreferences {
  id: 'global'
  activeProfileId: string
  theme: ThemeMode
  aiProvider: AIProviderMode
  aiProxyUrl: string
  showMetricExplanations: boolean
  minSubjectQuestions: number
  minTopicQuestions: number
  minExamsForForecast: number
  updatedAt: string
}

export interface AppMetaEntry {
  key: string
  value: string
}

export interface DatabaseBackupPayload {
  profiles: Profile[]
  subjects: Subject[]
  topics: Topic[]
  exams: Exam[]
  examResults: ExamResult[]
  examHistoryLog: ExamHistoryLogEntry[]
  mistakes: Mistake[]
  studySessions: StudySession[]
  studyPlans: StudyPlan[]
  revisions: RevisionRecord[]
  preferences?: AppPreferences
}

export interface BackupEnvelope {
  format: 'shadow-iq-backup'
  schemaVersion: number
  exportedAt: string
  appVersion: string
  checksum: string
  counts: Record<string, number>
  data: DatabaseBackupPayload
}

export interface IntegrityReport {
  ok: boolean
  checkedAt: string
  issues: string[]
  counts: {
    profiles: number
    subjects: number
    topics: number
    exams: number
    examResults: number
    mistakes: number
    studySessions: number
    studyPlans: number
    revisions: number
  }
}
