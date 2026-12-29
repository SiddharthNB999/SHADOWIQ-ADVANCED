import {
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Send,
  Shield,
  Sparkles,
  Trash2,
  WifiOff,
} from 'lucide-react'
import { useState } from 'react'
import {
  askLocalPerformanceCoach,
  askOnlineAIProvider,
  SUGGESTED_COACH_QUESTIONS,
  testOnlineAIConnection,
  type CoachResponse,
} from '../../analytics/coach'
import {
  AI_PROVIDER_PRESETS,
  clearLocalAIKey,
  isOnlineConfigReady,
  loadLocalAIConfig,
  saveLocalAIConfig,
  type LocalAIConfig,
  type OnlineAIProvider,
} from '../../lib/aiConfig'
import { useAppStore } from '../../store/useAppStore'
import { FormattedCoachText } from '../ui/FormattedCoachText'
import { Badge, Button, Card, Field, InfoNote, inputClass, SectionHeader } from '../ui/Primitives'

interface MessageItem {
  id: string
  role: 'user' | 'assistant'
  text: string
  response?: CoachResponse
}

const SOURCE_LABELS: Record<CoachResponse['source'], string> = {
  local_engine: 'Offline Local Engine',
  gemini: 'Online · Gemini',
  openai: 'Online · OpenAI',
  openrouter: 'Online · OpenRouter',
  remote_proxy: 'Online · Backend Proxy',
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
  const isOnline = useAppStore((s) => s.isOnline)
  const pushToast = useAppStore((s) => s.pushToast)
  const activeProfile = profiles.find((p) => p.id === activeProfileId)

  const [aiConfig, setAiConfig] = useState<LocalAIConfig>(() => loadLocalAIConfig())
  const [settingsOpen, setSettingsOpen] = useState(
    () => aiConfig.mode === 'online' && !isOnlineConfigReady(aiConfig),
  )
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null)

  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<MessageItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Ready to analyze "${activeProfile?.name ?? 'your workspace'}". Switch between Offline (local analytical engine, zero key) and Online (your Gemini / OpenAI / OpenRouter API key) anytime above.`,
    },
  ])

  const preset = AI_PROVIDER_PRESETS[aiConfig.provider]
  const onlineReady = isOnlineConfigReady(aiConfig)

  const updateMode = (mode: LocalAIConfig['mode']) => {
    const next: LocalAIConfig = { ...aiConfig, mode }
    setAiConfig(next)
    saveLocalAIConfig(next)
    if (mode === 'online' && !isOnlineConfigReady(next)) {
      setSettingsOpen(true)
    }
    pushToast(
      'info',
      mode === 'online'
        ? isOnlineConfigReady(next)
          ? `Online AI active (${AI_PROVIDER_PRESETS[next.provider].shortLabel}).`
          : 'Online AI selected — enter your API key below to activate.'
        : 'Switched to Offline Local Analytical Engine.',
    )
  }

  const updateProvider = (provider: OnlineAIProvider) => {
    const p = AI_PROVIDER_PRESETS[provider]
    const next: LocalAIConfig = {
      ...aiConfig,
      provider,
      model: p.defaultModel,
      customBaseUrl: p.defaultBaseUrl,
    }
    setAiConfig(next)
    setTestResult(null)
    saveLocalAIConfig(next)
  }

  const handleSaveConfig = () => {
    saveLocalAIConfig(aiConfig)
    setTestResult(null)
    pushToast('success', `${preset.shortLabel} configuration saved locally in this browser.`)
  }

  const handleRemoveKey = () => {
    const updated = clearLocalAIKey(aiConfig)
    setAiConfig(updated)
    setTestResult(null)
    pushToast('info', 'API key removed from this browser.')
  }

  const handleTestKey = async () => {
    saveLocalAIConfig(aiConfig)
    setTesting(true)
    setTestResult(null)
    try {
      const reply = await testOnlineAIConnection(aiConfig)
      setTestResult({ ok: true, text: `Connected! Model replied: "${reply.slice(0, 80)}"` })
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Connection failed. Verify API key and internet.',
      })
    } finally {
      setTesting(false)
    }
  }

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim()
    if (!q || busy) return
    setInput('')
    setMessages((m) => [...m, { id: `u_${Date.now()}`, role: 'user', text: q }])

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
      if (aiConfig.mode === 'online' && onlineReady && isOnline) {
        try {
          response = await askOnlineAIProvider(aiConfig, q, ctx)
        } catch (err) {
          const fallback = askLocalPerformanceCoach(q, ctx)
          response = {
            ...fallback,
            answer: `${fallback.answer}\n\n(Online ${preset.shortLabel} request failed: ${err instanceof Error ? err.message : 'network error'}. Automatically answered with Offline Local Engine.)`,
          }
        }
      } else {
        const local = askLocalPerformanceCoach(q, ctx)
        if (aiConfig.mode === 'online' && !onlineReady) {
          response = {
            ...local,
            answer: `${local.answer}\n\n(Online mode needs an API key — open "API Key Setup" above to connect ${preset.shortLabel}.)`,
          }
        } else if (aiConfig.mode === 'online' && !isOnline) {
          response = {
            ...local,
            answer: `${local.answer}\n\n(Device is offline — automatically answered with Offline Local Engine.)`,
          }
        } else {
          response = local
        }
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
        subtitle="Choose Offline (built-in local engine) or Online (connect your own Gemini / OpenAI / OpenRouter API key)."
        action={
          <Button
            size="sm"
            variant={settingsOpen ? 'secondary' : 'outline'}
            onClick={() => setSettingsOpen((v) => !v)}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {settingsOpen ? 'Hide API Setup' : onlineReady ? 'API Key Saved' : 'API Key Setup'}
          </Button>
        }
      />

      {/* Offline / Online Mode Switcher */}
      <Card className="p-3 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-elevated border border-border-subtle w-full sm:w-auto sm:min-w-[300px]">
            <button
              type="button"
              onClick={() => updateMode('offline')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                aiConfig.mode === 'offline'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <WifiOff className="h-3.5 w-3.5" />
              Offline Engine
            </button>
            <button
              type="button"
              onClick={() => updateMode('online')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                aiConfig.mode === 'online'
                  ? 'bg-violet-500 text-white'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Online AI API
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {aiConfig.mode === 'online' ? (
              <Badge tone={onlineReady && isOnline ? 'emerald' : 'amber'}>
                <Shield className="h-3 w-3" />
                {!isOnline
                  ? 'Offline — fallback active'
                  : onlineReady
                    ? `${preset.shortLabel} Ready`
                    : 'API Key Required'}
              </Badge>
            ) : (
              <Badge tone="cyan">
                <Shield className="h-3 w-3" />
                100% Offline · No Key Needed
              </Badge>
            )}
          </div>
        </div>

        {/* Inline API Key Configuration Panel */}
        {settingsOpen ? (
          <div className="pt-3 border-t border-border-subtle space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="AI Provider" htmlFor="coach-provider">
                <select
                  id="coach-provider"
                  value={aiConfig.provider}
                  onChange={(e) => updateProvider(e.target.value as OnlineAIProvider)}
                  className={inputClass}
                >
                  {(Object.keys(AI_PROVIDER_PRESETS) as OnlineAIProvider[]).map((key) => (
                    <option key={key} value={key}>
                      {AI_PROVIDER_PRESETS[key].label}
                    </option>
                  ))}
                </select>
              </Field>

              {preset.requiresKey ? (
                <Field label="Model Name" htmlFor="coach-model" hint="Pick a preset or type any active model ID.">
                  <>
                    <input
                      id="coach-model"
                      type="text"
                      list="coach-model-presets"
                      value={aiConfig.model}
                      onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
                      placeholder={preset.defaultModel}
                      className={`${inputClass} font-mono text-xs`}
                    />
                    <datalist id="coach-model-presets">
                      {preset.suggestedModels.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                    {preset.suggestedModels.length > 1 ? (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {preset.suggestedModels.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setAiConfig({ ...aiConfig, model: m })}
                            className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                              aiConfig.model === m
                                ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-600 dark:text-cyan-300'
                                : 'border-border-subtle bg-surface-elevated text-ink-dim hover:text-ink'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                </Field>
              ) : null}
            </div>

            {preset.requiresKey ? (
              <Field label={`${preset.shortLabel} API Key`} htmlFor="coach-api-key" hint={preset.keyHint}>
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      id="coach-api-key"
                      type={showKey ? 'text' : 'password'}
                      autoComplete="off"
                      value={aiConfig.apiKey}
                      onChange={(e) => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
                      placeholder={preset.keyPlaceholder}
                      className={`${inputClass} font-mono text-xs pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-dim hover:text-ink p-1"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {aiConfig.apiKey ? (
                    <Button
                      variant="danger"
                      size="sm"
                      aria-label="Remove saved API key"
                      onClick={handleRemoveKey}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                </div>
              </Field>
            ) : null}

            {(aiConfig.provider === 'openrouter' || aiConfig.provider === 'proxy') ? (
              <Field
                label={aiConfig.provider === 'proxy' ? 'Backend Proxy URL *' : 'API Base URL'}
                htmlFor="coach-base-url"
                hint={aiConfig.provider === 'proxy' ? preset.keyHint : 'Leave default for OpenRouter, or point to any OpenAI-compatible server.'}
              >
                <input
                  id="coach-base-url"
                  type="url"
                  value={aiConfig.customBaseUrl}
                  onChange={(e) => setAiConfig({ ...aiConfig, customBaseUrl: e.target.value })}
                  placeholder={
                    aiConfig.provider === 'proxy'
                      ? 'https://your-app.vercel.app/api/coach'
                      : preset.defaultBaseUrl
                  }
                  className={`${inputClass} font-mono text-xs`}
                />
              </Field>
            ) : null}

            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="primary" size="sm" onClick={handleSaveConfig}>
                Save Configuration
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={testing || !isOnlineConfigReady(aiConfig)}
                onClick={() => void handleTestKey()}
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Test Connection
              </Button>
            </div>

            {testResult ? (
              <div
                role="status"
                className={`rounded-xl border px-3 py-2 text-xs ${
                  testResult.ok
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                }`}
              >
                {testResult.text}
              </div>
            ) : null}

            <InfoNote tone="warning">
              <strong>Privacy &amp; Security:</strong> Your API key is saved only inside this
              device&apos;s browser (<code>localStorage</code>) and sent directly to{' '}
              <strong>{preset.shortLabel}</strong>. It is never stored in GitHub or included in
              exported JSON backups. For public/shared devices, use a Custom Backend Proxy instead.
            </InfoNote>
          </div>
        ) : null}
      </Card>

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
                    ? 'bg-cyan-500 text-slate-950 font-medium whitespace-pre-line'
                    : 'bg-surface-elevated border border-border-subtle text-ink'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <FormattedCoachText text={msg.text} />
                ) : (
                  <p>{msg.text}</p>
                )}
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
                      <Badge tone={msg.response.source === 'local_engine' ? 'neutral' : 'violet'}>
                        {SOURCE_LABELS[msg.response.source]}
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
          {busy ? (
            <div className="flex items-center gap-2 text-xs text-ink-muted pl-10">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-violet" />
              {aiConfig.mode === 'online' ? `Asking ${preset.shortLabel}…` : 'Analyzing local records…'}
            </div>
          ) : null}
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
            placeholder={
              aiConfig.mode === 'online'
                ? `Ask ${preset.shortLabel} anything about your exam prep...`
                : "Ask about your score trend, weak subjects, speed, or tomorrow's plan..."
            }
            aria-label="Ask AI Performance Coach"
            className={inputClass}
          />
          <Button type="submit" variant="primary" disabled={busy || !input.trim()} aria-label="Send question">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </Card>

      <InfoNote>
        <strong>Read-Only Guarantee:</strong> Neither the Offline Local Engine nor Online AI can
        modify or delete your examination records.
      </InfoNote>
    </div>
  )
}
