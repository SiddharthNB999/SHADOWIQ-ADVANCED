import { Bot, Send, Shield, Sparkles } from 'lucide-react'
import { useState } from 'react'
import {
  askLocalPerformanceCoach,
  askRemoteCoachProxy,
  SUGGESTED_COACH_QUESTIONS,
  type CoachResponse,
} from '../../analytics/coach'
import { useAppStore } from '../../store/useAppStore'
import { Badge, Button, Card, InfoNote, inputClass, SectionHeader } from '../ui/Primitives'

interface MessageItem {
  id: string
  role: 'user' | 'assistant'
  text: string
  response?: CoachResponse
}

export function CoachView() {
  const profiles = useAppStore((s) => s.profiles)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const examRecords = useAppStore((s) => s.examRecords)
  const subjects = useAppStore((s) => s.subjects)
  const topics = useAppStore((s) => s.topics)
  const mistakes = useAppStore((s) => s.mistakes)
  const studySessions = useAppStore((s) => s.studySessions)
  const preferences = useAppStore((s) => s.preferences)
  const activeProfile = profiles.find((p) => p.id === activeProfileId)

  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<MessageItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Ready to analyze "${activeProfile?.name ?? 'your workspace'}". Every answer is strictly grounded in your recorded exams, subject breakdowns, mistakes, and study logs. I never invent statistics or modify your records.`,
    },
  ])

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim()
    if (!q || busy) return
    setInput('')
    const userMsg: MessageItem = { id: `u_${Date.now()}`, role: 'user', text: q }
    setMessages((m) => [...m, userMsg])

    const ctx = {
      profileName: activeProfile?.name ?? 'Workspace',
      records: examRecords,
      subjects,
      topics,
      mistakes,
      sessions: studySessions,
      minSubjectQuestions: preferences?.minSubjectQuestions ?? 15,
      minTopicQuestions: preferences?.minTopicQuestions ?? 8,
      minExamsForForecast: preferences?.minExamsForForecast ?? 3,
    }

    setBusy(true)
    try {
      let response: CoachResponse
      if (preferences?.aiProvider === 'proxy' && preferences.aiProxyUrl.trim()) {
        try {
          response = await askRemoteCoachProxy(preferences.aiProxyUrl.trim(), q, ctx)
        } catch (err) {
          const fallback = askLocalPerformanceCoach(q, ctx)
          response = {
            ...fallback,
            answer: `${fallback.answer} (Note: Remote AI proxy unavailable — ${err instanceof Error ? err.message : 'network error'}. Answered via local offline analytical engine.)`,
          }
        }
      } else {
        response = askLocalPerformanceCoach(q, ctx)
      }
      setMessages((m) => [
        ...m,
        { id: `a_${Date.now()}`, role: 'assistant', text: response.answer, response },
      ])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="AI Performance Coach"
        subtitle="Provider-independent analytical coaching. Local engine runs 100% offline with zero API keys."
        action={
          <Badge tone={preferences?.aiProvider === 'proxy' ? 'violet' : 'cyan'}>
            <Shield className="h-3 w-3" />
            {preferences?.aiProvider === 'proxy' ? 'Remote Proxy Mode' : 'Local Offline Engine'}
          </Badge>
        }
      />

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED_COACH_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void sendQuestion(q)}
            className="text-[11px] font-medium px-3 py-1.5 rounded-full border border-border-subtle bg-surface hover:border-cyan-500/40 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <Card className="p-3 sm:p-4 space-y-3 min-h-[340px] flex flex-col justify-between">
        <div className="space-y-3 max-h-[52dvh] overflow-y-auto pr-1">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' ? (
                <div className="h-8 w-8 rounded-xl bg-violet-500/15 border border-violet-500/25 flex items-center justify-center text-violet-400 shrink-0 mt-0.5">
                  <Bot className="h-4 w-4" />
                </div>
              ) : null}
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed space-y-2 ${
                  msg.role === 'user'
                    ? 'bg-cyan-500 text-slate-950 font-medium'
                    : 'bg-surface-elevated border border-border-subtle text-ink'
                }`}
              >
                <p>{msg.text}</p>
                {msg.response ? (
                  <div className="pt-2 border-t border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge
                        tone={
                          msg.response.dataSufficiency === 'sufficient'
                            ? 'emerald'
                            : msg.response.dataSufficiency === 'limited'
                              ? 'amber'
                              : 'rose'
                        }
                      >
                        <Sparkles className="h-2.5 w-2.5" />
                        {msg.response.dataSufficiency === 'sufficient'
                          ? 'Grounded Evidence'
                          : msg.response.dataSufficiency === 'limited'
                            ? 'Limited Sample'
                            : 'No Data'}
                      </Badge>
                      <Badge tone="neutral">
                        {msg.response.source === 'local_engine' ? 'Local Engine' : 'Remote Proxy'}
                      </Badge>
                    </div>
                    {msg.response.evidence.length > 0 ? (
                      <ul className="text-[11px] font-mono text-ink-muted space-y-0.5">
                        {msg.response.evidence.map((ev, i) => (
                          <li key={i}>• {ev}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sendQuestion(input)
          }}
          className="flex items-center gap-2 pt-3 border-t border-border-subtle"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your score trend, weak subjects, speed, or tomorrow's plan..."
            aria-label="Ask AI Performance Coach"
            className={inputClass}
          />
          <Button type="submit" variant="primary" disabled={busy || !input.trim()} aria-label="Send question">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </Card>

      <InfoNote>
        <strong>Security Guarantee:</strong> No AI provider API keys are bundled or stored in
        SHADOW IQ frontend code. Optional external LLM coaching uses a user-configured authenticated
        backend proxy inside <strong>Data &amp; Settings</strong>. The coach is read-only and never
        modifies or deletes records.
      </InfoNote>
    </div>
  )
}
