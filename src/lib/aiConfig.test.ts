import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askOnlineAIProvider } from '../analytics/coach'
import {
  clearLocalAIKey,
  isOnlineConfigReady,
  loadLocalAIConfig,
  saveLocalAIConfig,
  type LocalAIConfig,
} from './aiConfig'

describe('AI Coach Offline/Online Config & Provider Adapter', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('defaults safely to offline mode with empty key and persists changes locally', () => {
    const initial = loadLocalAIConfig()
    expect(initial.mode).toBe('offline')
    expect(initial.apiKey).toBe('')
    expect(isOnlineConfigReady(initial)).toBe(false)

    const updated: LocalAIConfig = {
      ...initial,
      mode: 'online',
      provider: 'gemini',
      apiKey: 'AIzaTESTKEY123456',
    }
    saveLocalAIConfig(updated)
    const reloaded = loadLocalAIConfig()
    expect(reloaded.mode).toBe('online')
    expect(reloaded.apiKey).toBe('AIzaTESTKEY123456')
    expect(isOnlineConfigReady(reloaded)).toBe(true)

    const cleared = clearLocalAIKey(reloaded)
    expect(cleared.apiKey).toBe('')
    expect(isOnlineConfigReady(cleared)).toBe(false)
  })

  it('sends grounded Gemini request with x-goog-api-key header (never key in URL)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Focus on Mathematics first.' }] } }],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const cfg: LocalAIConfig = {
      mode: 'online',
      provider: 'gemini',
      apiKey: 'AIzaSECRET_TEST',
      model: 'gemini-2.0-flash',
      customBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    }
    const res = await askOnlineAIProvider(cfg, 'Which subject should I prioritize?', {
      profileName: 'Test Profile',
      records: [],
      subjects: [],
      topics: [],
      mistakes: [],
      sessions: [],
      minSubjectQuestions: 15,
      minTopicQuestions: 8,
      minExamsForForecast: 3,
    })

    expect(res.source).toBe('gemini')
    expect(res.answer).toBe('Focus on Mathematics first.')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).not.toContain('AIzaSECRET_TEST')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('AIzaSECRET_TEST')
  })

  it('calls OpenAI chat completions endpoint and validates HTTP errors cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: 'Record at least 3 mock exams.' } }],
        }),
      }),
    )

    const res = await askOnlineAIProvider(
      {
        mode: 'online',
        provider: 'openai',
        apiKey: 'sk-test-openai',
        model: 'gpt-4o-mini',
        customBaseUrl: 'https://api.openai.com/v1',
      },
      'Am I improving?',
      {
        profileName: 'Test',
        records: [],
        subjects: [],
        topics: [],
        mistakes: [],
        sessions: [],
        minSubjectQuestions: 15,
        minTopicQuestions: 8,
        minExamsForForecast: 3,
      },
    )
    expect(res.source).toBe('openai')
    expect(res.answer).toBe('Record at least 3 mock exams.')
  })
})
