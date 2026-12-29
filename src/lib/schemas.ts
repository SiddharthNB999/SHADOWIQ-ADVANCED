import { z } from 'zod'
import { AI_PROVIDER_MODES, MISTAKE_CATEGORIES, MISTAKE_STATUSES, SESSION_TYPES, THEME_MODES } from '../types/domain'

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')

const difficultySchema = z.enum(['easy', 'moderate', 'hard', 'mixed'])

export const markingSchemeSchema = z
  .object({
    negativeMarkingEnabled: z.boolean(),
    positiveMarks: z
      .number({ message: 'Marks per correct answer must be a number' })
      .finite('Marks must be finite')
      .positive('Marks per correct answer must be greater than 0')
      .max(100, 'Marks per correct answer cannot exceed 100'),
    negativePenalty: z
      .number({ message: 'Negative penalty must be a number' })
      .finite('Penalty must be finite')
      .min(0, 'Negative penalty cannot be negative')
      .max(100, 'Negative penalty cannot exceed 100'),
  })
  .superRefine((val, ctx) => {
    if (val.negativeMarkingEnabled && val.negativePenalty < 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['negativePenalty'],
        message: 'Negative marking penalty must be zero or positive.',
      })
    }
    if (val.negativeMarkingEnabled && val.negativePenalty > val.positiveMarks * 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['negativePenalty'],
        message: 'Negative penalty looks invalid (exceeds 2× positive marks). Verify marking scheme.',
      })
    }
  })

export const subjectBreakdownSchema = z
  .object({
    subjectId: z.string().min(1, 'Subject is required'),
    totalQuestions: z.number().int('Must be an integer').min(0, 'Cannot be negative'),
    correct: z.number().int('Must be an integer').min(0, 'Cannot be negative'),
    incorrect: z.number().int('Must be an integer').min(0, 'Cannot be negative'),
    unattempted: z.number().int('Must be an integer').min(0, 'Cannot be negative'),
    timeConsumedMinutes: z.number().finite().min(0).max(1440).optional(),
  })
  .superRefine((val, ctx) => {
    const sum = val.correct + val.incorrect + val.unattempted
    if (sum !== val.totalQuestions) {
      ctx.addIssue({
        code: 'custom',
        path: ['totalQuestions'],
        message: `Breakdown mismatch: ${val.correct} + ${val.incorrect} + ${val.unattempted} = ${sum}, expected ${val.totalQuestions}.`,
      })
    }
  })

export const topicBreakdownSchema = z
  .object({
    subjectId: z.string().min(1, 'Subject is required'),
    topicId: z.string().min(1, 'Topic is required'),
    totalQuestions: z.number().int('Must be an integer').min(0, 'Cannot be negative'),
    correct: z.number().int('Must be an integer').min(0, 'Cannot be negative'),
    incorrect: z.number().int('Must be an integer').min(0, 'Cannot be negative'),
    unattempted: z.number().int('Must be an integer').min(0, 'Cannot be negative'),
    timeConsumedMinutes: z.number().finite().min(0).max(1440).optional(),
  })
  .superRefine((val, ctx) => {
    const sum = val.correct + val.incorrect + val.unattempted
    if (sum !== val.totalQuestions) {
      ctx.addIssue({
        code: 'custom',
        path: ['totalQuestions'],
        message: `Topic mismatch: ${val.correct} + ${val.incorrect} + ${val.unattempted} = ${sum}, expected ${val.totalQuestions}.`,
      })
    }
  })

export const questionRecordSchema = z.object({
  questionNumber: z.number().int().positive(),
  subjectId: z.string().optional(),
  topicId: z.string().optional(),
  outcome: z.enum(['correct', 'incorrect', 'unattempted']),
  timeSeconds: z.number().finite().min(0).max(7200).optional(),
  userAnswer: z.string().max(120).optional(),
  correctAnswer: z.string().max(120).optional(),
})

export const examEntrySchema = z
  .object({
    name: z.string().trim().min(2, 'Exam name must be at least 2 characters').max(140),
    category: z.string().trim().min(2, 'Category is required').max(80),
    date: dateStringSchema,
    totalQuestions: z
      .number({ message: 'Total questions must be a number' })
      .int('Total questions must be a whole number')
      .positive('Total questions must be at least 1')
      .max(2000, 'Total questions cannot exceed 2000'),
    maxMarks: z
      .number({ message: 'Maximum marks must be a number' })
      .finite('Maximum marks must be finite')
      .positive('Maximum marks must be greater than 0')
      .max(10000, 'Maximum marks cannot exceed 10000'),
    durationMinutes: z
      .number({ message: 'Duration must be a number' })
      .finite()
      .positive('Duration must be greater than 0 minutes')
      .max(720, 'Duration cannot exceed 720 minutes'),
    markingScheme: markingSchemeSchema,
    difficulty: difficultySchema.optional(),
    subjectIds: z.array(z.string().min(1)),
    correct: z
      .number({ message: 'Correct answers must be a number' })
      .int('Correct answers must be a whole number')
      .min(0, 'Correct answers cannot be negative'),
    incorrect: z
      .number({ message: 'Incorrect answers must be a number' })
      .int('Incorrect answers must be a whole number')
      .min(0, 'Incorrect answers cannot be negative'),
    unattempted: z
      .number({ message: 'Unattempted questions must be a number' })
      .int('Unattempted questions must be a whole number')
      .min(0, 'Unattempted questions cannot be negative'),
    timeConsumedMinutes: z
      .number({ message: 'Time consumed must be a number' })
      .finite()
      .min(0, 'Time consumed cannot be negative')
      .max(1440, 'Time consumed cannot exceed 1440 minutes'),
    subjectBreakdowns: z.array(subjectBreakdownSchema).default([]),
    topicBreakdowns: z.array(topicBreakdownSchema).default([]),
    questionRecords: z.array(questionRecordSchema).optional(),
    notes: z.string().max(4000).default(''),
  })
  .superRefine((val, ctx) => {
    const sum = val.correct + val.incorrect + val.unattempted
    if (sum !== val.totalQuestions) {
      ctx.addIssue({
        code: 'custom',
        path: ['unattempted'],
        message: `Question count mismatch: Correct (${val.correct}) + Incorrect (${val.incorrect}) + Unattempted (${val.unattempted}) = ${sum}, which does not equal Total Questions (${val.totalQuestions}).`,
      })
    }

    const expectedMaxFromScheme = Number((val.totalQuestions * val.markingScheme.positiveMarks).toFixed(4))
    if (Math.abs(val.maxMarks - expectedMaxFromScheme) > 0.01) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxMarks'],
        message: `Maximum marks (${val.maxMarks}) does not match Total Questions × Marks per Correct (${val.totalQuestions} × ${val.markingScheme.positiveMarks} = ${expectedMaxFromScheme}).`,
      })
    }

    if (val.subjectBreakdowns.length > 0) {
      const seenSubjects = new Set<string>()
      let sbTotal = 0
      let sbCorrect = 0
      let sbIncorrect = 0
      let sbUnattempted = 0
      for (const sb of val.subjectBreakdowns) {
        if (seenSubjects.has(sb.subjectId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['subjectBreakdowns'],
            message: 'Duplicate subject entries are not allowed in breakdown.',
          })
        }
        seenSubjects.add(sb.subjectId)
        sbTotal += sb.totalQuestions
        sbCorrect += sb.correct
        sbIncorrect += sb.incorrect
        sbUnattempted += sb.unattempted
      }
      if (sbTotal > val.totalQuestions) {
        ctx.addIssue({
          code: 'custom',
          path: ['subjectBreakdowns'],
          message: `Subject breakdown total (${sbTotal}) exceeds exam total (${val.totalQuestions}).`,
        })
      }
      if (sbTotal === val.totalQuestions) {
        if (sbCorrect !== val.correct || sbIncorrect !== val.incorrect || sbUnattempted !== val.unattempted) {
          ctx.addIssue({
            code: 'custom',
            path: ['subjectBreakdowns'],
            message: `Subject breakdown counts (${sbCorrect}/${sbIncorrect}/${sbUnattempted}) must match overall exam counts (${val.correct}/${val.incorrect}/${val.unattempted}).`,
          })
        }
      }
    }

    if (val.topicBreakdowns.length > 0) {
      let tbTotal = 0
      for (const tb of val.topicBreakdowns) {
        tbTotal += tb.totalQuestions
      }
      if (tbTotal > val.totalQuestions) {
        ctx.addIssue({
          code: 'custom',
          path: ['topicBreakdowns'],
          message: `Topic breakdown total (${tbTotal}) exceeds exam total (${val.totalQuestions}).`,
        })
      }
    }
  })

export type ExamEntryInput = z.infer<typeof examEntrySchema>

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Profile name must be at least 2 characters').max(80),
  category: z.string().trim().min(2, 'Exam category is required').max(80),
  description: z.string().max(400).default(''),
  defaultMarkingScheme: markingSchemeSchema,
  defaultDurationMinutes: z.number().finite().positive().max(720),
  targetScorePercentage: z.number().finite().min(1).max(100),
  targetExamDate: z.union([dateStringSchema, z.literal('')]).optional(),
})

export const subjectSchema = z.object({
  name: z.string().trim().min(2, 'Subject name must be at least 2 characters').max(80),
  code: z.string().trim().min(1, 'Code is required').max(8).transform((s) => s.toUpperCase()),
  weightage: z.number().finite().min(0).max(100).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid hex color'),
})

export const topicSchema = z.object({
  subjectId: z.string().min(1, 'Subject is required'),
  name: z.string().trim().min(2, 'Topic name must be at least 2 characters').max(120),
  difficulty: difficultySchema.optional(),
})

export const mistakeSchema = z.object({
  examId: z.string().optional(),
  subjectId: z.string().min(1, 'Subject is required'),
  topicId: z.string().optional(),
  questionRef: z.string().trim().min(2, 'Question or reference is required').max(500),
  incorrectResponse: z.string().trim().max(300).default(''),
  correctResponse: z.string().trim().min(1, 'Correct response is required').max(300),
  category: z.enum(MISTAKE_CATEGORIES),
  explanation: z.string().trim().max(2000).default(''),
  correctionStrategy: z.string().trim().max(1000).default(''),
  reviewDate: z.union([dateStringSchema, z.literal('')]).optional(),
  status: z.enum(MISTAKE_STATUSES).default('open'),
  occurrenceCount: z.number().int().min(1).max(999).default(1),
})

export const studySessionSchema = z.object({
  subjectId: z.string().optional(),
  topicId: z.string().optional(),
  date: dateStringSchema,
  durationMinutes: z.number().finite().positive('Duration must be greater than 0').max(960, 'Max 16 hours per session'),
  sessionType: z.enum(SESSION_TYPES),
  notes: z.string().max(1000).default(''),
})

export const studyPlanEditSchema = z.object({
  title: z.string().trim().min(2).max(120),
  dailyTargetMinutes: z.number().int().min(15).max(960),
  weeklyTargetMinutes: z.number().int().min(60).max(6720),
  practiceTestsPerWeek: z.number().int().min(0).max(21),
  mistakeReviewMinutesPerDay: z.number().int().min(0).max(240),
  notes: z.string().max(2000).default(''),
})

/** Full backup envelope validation schema for safe imports */
export const backupProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  description: z.string(),
  isDemo: z.boolean(),
  defaultMarkingScheme: markingSchemeSchema,
  defaultDurationMinutes: z.number().finite().positive(),
  targetScorePercentage: z.number().finite().min(1).max(100),
  targetExamDate: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
})

export const backupSubjectSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  code: z.string().min(1),
  weightage: z.number().finite().min(0).max(100).optional(),
  isDefault: z.boolean(),
  color: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
})

export const backupTopicSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  subjectId: z.string().min(1),
  name: z.string().min(1),
  difficulty: difficultySchema.optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
})

export const backupExamSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  date: dateStringSchema,
  totalQuestions: z.number().int().positive(),
  maxMarks: z.number().finite().positive(),
  durationMinutes: z.number().finite().positive(),
  markingScheme: markingSchemeSchema,
  difficulty: difficultySchema.optional(),
  subjectIds: z.array(z.string()),
  revision: z.number().int().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
})

export const backupExamResultSchema = z
  .object({
    id: z.string().min(1),
    examId: z.string().min(1),
    profileId: z.string().min(1),
    correct: z.number().int().min(0),
    incorrect: z.number().int().min(0),
    unattempted: z.number().int().min(0),
    timeConsumedMinutes: z.number().finite().min(0),
    subjectBreakdowns: z.array(subjectBreakdownSchema),
    topicBreakdowns: z.array(topicBreakdownSchema),
    questionRecords: z.array(questionRecordSchema).optional(),
    notes: z.string(),
    recordedAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })

export const backupEnvelopeSchema = z.object({
  format: z.literal('shadow-iq-backup'),
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string().min(1),
  appVersion: z.string().min(1),
  checksum: z.string().min(8),
  counts: z.record(z.string(), z.number().int().min(0)),
  data: z.object({
    profiles: z.array(backupProfileSchema),
    subjects: z.array(backupSubjectSchema),
    topics: z.array(backupTopicSchema),
    exams: z.array(backupExamSchema),
    examResults: z.array(backupExamResultSchema),
    examHistoryLog: z.array(
      z.object({
        id: z.string().min(1),
        profileId: z.string().min(1),
        examId: z.string().min(1),
        action: z.enum(['created', 'updated', 'deleted', 'restored']),
        snapshotName: z.string(),
        summary: z.string(),
        timestamp: z.string(),
      }),
    ),
    mistakes: z.array(
      z.object({
        id: z.string().min(1),
        profileId: z.string().min(1),
        examId: z.string().optional(),
        subjectId: z.string().min(1),
        topicId: z.string().optional(),
        questionRef: z.string().min(1),
        incorrectResponse: z.string(),
        correctResponse: z.string().min(1),
        category: z.enum(MISTAKE_CATEGORIES),
        explanation: z.string(),
        correctionStrategy: z.string(),
        reviewDate: z.string().optional(),
        status: z.enum(MISTAKE_STATUSES),
        occurrenceCount: z.number().int().min(1),
        createdAt: z.string(),
        updatedAt: z.string(),
      }),
    ),
    studySessions: z.array(
      z.object({
        id: z.string().min(1),
        profileId: z.string().min(1),
        subjectId: z.string().optional(),
        topicId: z.string().optional(),
        date: dateStringSchema,
        durationMinutes: z.number().finite().positive(),
        sessionType: z.enum(SESSION_TYPES),
        notes: z.string(),
        completedAt: z.string(),
      }),
    ),
    studyPlans: z.array(
      z.object({
        id: z.string().min(1),
        profileId: z.string().min(1),
        title: z.string().min(1),
        dailyTargetMinutes: z.number().finite().positive(),
        weeklyTargetMinutes: z.number().finite().positive(),
        practiceTestsPerWeek: z.number().int().min(0),
        subjectAllocations: z.array(
          z.object({
            subjectId: z.string().min(1),
            weeklyMinutes: z.number().finite().min(0),
            priority: z.enum(['critical', 'high', 'medium', 'maintenance']),
            reason: z.string(),
          }),
        ),
        topicPriorities: z.array(
          z.object({
            subjectId: z.string().min(1),
            topicId: z.string().min(1),
            priority: z.enum(['critical', 'high', 'medium']),
            reason: z.string(),
            suggestedMinutes: z.number().finite().min(0),
          }),
        ),
        mistakeReviewMinutesPerDay: z.number().finite().min(0),
        notes: z.string(),
        isCustom: z.boolean(),
        createdAt: z.string(),
        updatedAt: z.string(),
      }),
    ),
    revisions: z.array(
      z.object({
        id: z.string().min(1),
        profileId: z.string().min(1),
        subjectId: z.string().min(1),
        topicId: z.string().optional(),
        mistakeId: z.string().optional(),
        scheduledDate: dateStringSchema,
        completedDate: dateStringSchema.optional(),
        accuracyBefore: z.number().finite().min(0).max(100).optional(),
        accuracyAfter: z.number().finite().min(0).max(100).optional(),
        notes: z.string(),
        status: z.enum(['scheduled', 'completed', 'skipped']),
      }),
    ),
    preferences: z
      .object({
        id: z.literal('global'),
        activeProfileId: z.string().min(1),
        theme: z.enum(THEME_MODES),
        aiProvider: z.enum(AI_PROVIDER_MODES),
        aiProxyUrl: z.string(),
        showMetricExplanations: z.boolean(),
        minSubjectQuestions: z.number().int().min(1),
        minTopicQuestions: z.number().int().min(1),
        minExamsForForecast: z.number().int().min(2),
        updatedAt: z.string(),
      })
      .optional(),
  }),
})
