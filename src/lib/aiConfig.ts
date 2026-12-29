/**
 * Local browser-only AI Coach configuration.
 * API keys entered by the user are stored strictly in this browser's localStorage
 * and are NEVER bundled in source code, sent to SHADOW IQ servers, or included in
 * exported JSON backups.
 */

export type CoachWorkMode = 'offline' | 'online'
export type OnlineAIProvider = 'gemini' | 'openai' | 'openrouter' | 'proxy'

export interface LocalAIConfig {
  mode: CoachWorkMode
  provider: OnlineAIProvider
  apiKey: string
  model: string
  customBaseUrl: string
}

const STORAGE_KEY = 'shadow_iq_ai_config_v1'

export const AI_PROVIDER_PRESETS: Record<
  OnlineAIProvider,
  {
    label: string
    shortLabel: string
    defaultModel: string
    suggestedModels: string[]
    defaultBaseUrl: string
    keyPlaceholder: string
    keyHint: string
    requiresKey: boolean
  }
> = {
  gemini: {
    label: 'Google Gemini API',
    shortLabel: 'Gemini',
    defaultModel: 'gemini-3.5-flash-lite',
    suggestedModels: ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.1-flash-lite'],
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyPlaceholder: 'AIza...',
    keyHint: 'Get a free API key from Google AI Studio (aistudio.google.com/apikey).',
    requiresKey: true,
  },
  openai: {
    label: 'OpenAI API',
    shortLabel: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4.1-mini'],
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-...',
    keyHint: 'Get an API key from OpenAI Platform (platform.openai.com/api-keys).',
    requiresKey: true,
  },
  openrouter: {
    label: 'OpenRouter / OpenAI-Compatible',
    shortLabel: 'OpenRouter',
    defaultModel: 'google/gemini-3.5-flash-lite',
    suggestedModels: ['google/gemini-3.5-flash-lite', 'meta-llama/llama-3.3-70b-instruct:free'],
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    keyPlaceholder: 'sk-or-...',
    keyHint: 'Supports OpenRouter or any OpenAI-compatible API endpoint URL.',
    requiresKey: true,
  },
  proxy: {
    label: 'Custom Backend Proxy (Most Secure)',
    shortLabel: 'Custom Proxy',
    defaultModel: '',
    suggestedModels: [],
    defaultBaseUrl: '',
    keyPlaceholder: 'Handled by your server',
    keyHint: 'Enter your own server endpoint (e.g. https://your-app.vercel.app/api/coach). No browser key needed.',
    requiresKey: false,
  },
}

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-exp',
  'gemini-2.5-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
])

export const DEFAULT_LOCAL_AI_CONFIG: LocalAIConfig = {
  mode: 'offline',
  provider: 'gemini',
  apiKey: '',
  model: AI_PROVIDER_PRESETS.gemini.defaultModel,
  customBaseUrl: AI_PROVIDER_PRESETS.gemini.defaultBaseUrl,
}

export function loadLocalAIConfig(): LocalAIConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_LOCAL_AI_CONFIG }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_LOCAL_AI_CONFIG }
    const parsed = JSON.parse(raw) as Partial<LocalAIConfig>
    const provider: OnlineAIProvider =
      parsed.provider && parsed.provider in AI_PROVIDER_PRESETS ? parsed.provider : 'gemini'
    const rawModel = typeof parsed.model === 'string' ? parsed.model.trim() : ''
    const resolvedModel =
      !rawModel || (provider === 'gemini' && DEPRECATED_GEMINI_MODELS.has(rawModel))
        ? AI_PROVIDER_PRESETS[provider].defaultModel
        : rawModel
    return {
      mode: parsed.mode === 'online' ? 'online' : 'offline',
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: resolvedModel,
      customBaseUrl:
        typeof parsed.customBaseUrl === 'string' && parsed.customBaseUrl.trim()
          ? parsed.customBaseUrl
          : AI_PROVIDER_PRESETS[provider].defaultBaseUrl,
    }
  } catch {
    return { ...DEFAULT_LOCAL_AI_CONFIG }
  }
}

export function saveLocalAIConfig(config: LocalAIConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearLocalAIKey(current: LocalAIConfig): LocalAIConfig {
  const updated: LocalAIConfig = { ...current, apiKey: '' }
  saveLocalAIConfig(updated)
  return updated
}

export function isOnlineConfigReady(config: LocalAIConfig): boolean {
  const preset = AI_PROVIDER_PRESETS[config.provider]
  if (!preset.requiresKey) {
    return Boolean(config.customBaseUrl.trim())
  }
  return Boolean(config.apiKey.trim())
}
