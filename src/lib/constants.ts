import type { MarkingScheme, MistakeCategory, MistakeStatus, SessionType } from '../types/domain'

export const APP_VERSION = '1.0.0'
export const SCHEMA_VERSION = 1

export const DEFAULT_MARKING_SCHEME: MarkingScheme = {
  negativeMarkingEnabled: false,
  positiveMarks: 1,
  negativePenalty: 0,
}

export interface DefaultSubjectSeed {
  name: string
  code: string
  color: string
  weightage: number
  topics: string[]
}

/**
 * Maharashtra Police Bharti default 9 subjects with realistic starter topics.
 * Users can fully customize, add, or remove subjects and topics per profile.
 */
export const MAHARASHTRA_POLICE_BHARTI_SUBJECTS: DefaultSubjectSeed[] = [
  {
    name: 'Marathi Grammar',
    code: 'MR',
    color: '#22d3ee',
    weightage: 25,
    topics: ['Varnamala & Sandhi', 'Shabdashakti & Samas', 'Prayog', 'Alankar & Vrutta', 'Vakya Prachar & Mhani', 'Samanarthi & Viruddharthi'],
  },
  {
    name: 'Mathematics',
    code: 'MATH',
    color: '#8b5cf6',
    weightage: 25,
    topics: ['Percentage & Profit-Loss', 'Ratio & Proportion', 'Time, Speed & Distance', 'Time & Work', 'Simple & Compound Interest', 'Mensuration & Geometry', 'LCM, HCF & Simplification'],
  },
  {
    name: 'Reasoning',
    code: 'RSN',
    color: '#38bdf8',
    weightage: 25,
    topics: ['Number & Letter Series', 'Coding-Decoding', 'Blood Relations', 'Direction Sense', 'Seating Arrangement', 'Analogies & Syllogism', 'Calendar & Clock'],
  },
  {
    name: 'General Knowledge',
    code: 'GK',
    color: '#10b981',
    weightage: 8,
    topics: ['Maharashtra Police Structure', 'Awards & Honours', 'Sports & Important Days', 'Books & Authors', 'Static India GK'],
  },
  {
    name: 'History',
    code: 'HIS',
    color: '#f59e0b',
    weightage: 4,
    topics: ['Maratha Empire', 'Social Reformers of Maharashtra', 'Indian Freedom Struggle', '1857 Revolt', 'Post-Independence India'],
  },
  {
    name: 'Geography',
    code: 'GEO',
    color: '#14b8a6',
    weightage: 4,
    topics: ['Maharashtra Rivers & Districts', 'Sahyadri & Physical Divisions', 'Climate & Soils', 'National Parks & Agriculture', 'Indian Geography Basics'],
  },
  {
    name: 'Indian Constitution',
    code: 'POL',
    color: '#a78bfa',
    weightage: 3,
    topics: ['Fundamental Rights & Duties', 'Preamble & DPSP', 'Parliament & President', 'Judiciary', 'Panchayati Raj & Amendments'],
  },
  {
    name: 'General Science',
    code: 'SCI',
    color: '#06b6d4',
    weightage: 3,
    topics: ['Human Body & Diseases', 'Physics Basics', 'Chemistry Everyday Use', 'Nutrition & Vitamins', 'Environment & Ecology'],
  },
  {
    name: 'Current Affairs',
    code: 'CA',
    color: '#f43f5e',
    weightage: 3,
    topics: ['Maharashtra State News', 'National Governance & Schemes', 'Defense & Security', 'International Events', 'Science & Sports Updates'],
  },
]

export const EXAM_CATEGORIES = [
  'Maharashtra Police Bharti',
  'MPSC Group B / C',
  'SRPF Bharti',
  'Talathi Bharti',
  'SSC GD / CHSL / CGL',
  'Banking / Railway',
  'Full Mock Test',
  'Subject Sectional Test',
  'Topic Practice Drill',
  'Previous Year Paper',
  'Other',
] as const

export const MISTAKE_CATEGORY_META: Record<
  MistakeCategory,
  { label: string; shortLabel: string; description: string; color: string }
> = {
  conceptual_misunderstanding: {
    label: 'Conceptual Misunderstanding',
    shortLabel: 'Conceptual',
    description: 'Core rule, theorem, or concept was misunderstood or misapplied.',
    color: '#f43f5e',
  },
  calculation_error: {
    label: 'Calculation Error',
    shortLabel: 'Calculation',
    description: 'Arithmetic, sign, decimal, or unit conversion slip during solving.',
    color: '#fb923c',
  },
  memory_failure: {
    label: 'Memory Failure',
    shortLabel: 'Memory',
    description: 'Forgot a known fact, formula, article, date, or vocabulary item.',
    color: '#a78bfa',
  },
  misreading_question: {
    label: 'Misreading the Question',
    shortLabel: 'Misread',
    description: 'Missed keywords like NOT, EXCEPT, incorrect unit, or question target.',
    color: '#f59e0b',
  },
  careless_mistake: {
    label: 'Careless Mistake',
    shortLabel: 'Careless',
    description: 'Silly slip or wrong option marking despite knowing the right answer.',
    color: '#eab308',
  },
  time_pressure: {
    label: 'Time-Pressure Mistake',
    shortLabel: 'Time Pressure',
    description: 'Rushed decision caused by running low on remaining exam time.',
    color: '#38bdf8',
  },
  guessing_error: {
    label: 'Guessing Error',
    shortLabel: 'Guessing',
    description: 'Uninformed or risky guess that hurt accuracy or net marks.',
    color: '#ec4899',
  },
  knowledge_gap: {
    label: 'Knowledge Gap',
    shortLabel: 'Knowledge Gap',
    description: 'Topic has not yet been studied or covered adequately.',
    color: '#64748b',
  },
}

export const MISTAKE_STATUS_META: Record<
  MistakeStatus,
  { label: string; tone: 'rose' | 'amber' | 'emerald' }
> = {
  open: { label: 'Open', tone: 'rose' },
  reviewing: { label: 'Reviewing', tone: 'amber' },
  resolved: { label: 'Resolved', tone: 'emerald' },
}

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  study: 'Focused Study',
  revision: 'Revision',
  practice_test: 'Practice Test',
  mistake_review: 'Mistake Review',
}

export const SUBJECT_COLORS = [
  '#22d3ee',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#38bdf8',
  '#f43f5e',
  '#14b8a6',
  '#a78bfa',
  '#fb923c',
  '#84cc16',
] as const

export const DEFAULT_PREFERENCES_THRESHOLDS = {
  minSubjectQuestions: 15,
  minTopicQuestions: 8,
  minExamsForForecast: 3,
}
