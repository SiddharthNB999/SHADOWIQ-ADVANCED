import { Download, Loader2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppShell } from './components/layout/AppShell'
import { Button, Card, ErrorBoundary } from './components/ui/Primitives'
import { CoachView } from './components/views/CoachView'
import { CommandCenterView } from './components/views/CommandCenterView'
import { DataSettingsView } from './components/views/DataSettingsView'
import { ExamsView } from './components/views/ExamsView'
import { ForecastView } from './components/views/ForecastView'
import { HistoryView } from './components/views/HistoryView'
import { MistakesView } from './components/views/MistakesView'
import { PlannerView } from './components/views/PlannerView'
import { ProfilesView } from './components/views/ProfilesView'
import { StatisticalLabView } from './components/views/StatisticalLabView'
import { useAppStore } from './store/useAppStore'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function ActiveRouteView() {
  const route = useAppStore((s) => s.route)
  switch (route) {
    case 'command':
      return <CommandCenterView />
    case 'exams':
      return <ExamsView />
    case 'lab':
      return <StatisticalLabView />
    case 'mistakes':
      return <MistakesView />
    case 'forecast':
      return <ForecastView />
    case 'planner':
      return <PlannerView />
    case 'coach':
      return <CoachView />
    case 'history':
      return <HistoryView />
    case 'profiles':
      return <ProfilesView />
    case 'data':
      return <DataSettingsView />
    default:
      return <CommandCenterView />
  }
}

export function App() {
  const initialized = useAppStore((s) => s.initialized)
  const loading = useAppStore((s) => s.loading)
  const error = useAppStore((s) => s.error)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const bootstrap = useAppStore((s) => s.bootstrap)
  const setOnline = useAppStore((s) => s.setOnline)
  const pushToast = useAppStore((s) => s.pushToast)

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installDismissed, setInstallDismissed] = useState(false)

  useEffect(() => {
    void bootstrap()
  }, [bootstrap])

  useEffect(() => {
    const onOnline = () => {
      setOnline(true)
      pushToast('info', 'Back online. Local data remains synced in IndexedDB.')
    }
    const onOffline = () => {
      setOnline(false)
      pushToast('warning', 'Offline mode active. All core SHADOW IQ features continue working.')
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
    }
  }, [setOnline, pushToast])

  if (!initialized || loading) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col items-center justify-center gap-3 p-6">
        <img src="/favicon.svg" alt="SHADOW IQ" className="h-12 w-12 rounded-2xl" />
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-accent-cyan" />
          Initializing SHADOW IQ local database…
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex items-center justify-center p-6">
        <Card className="max-w-md w-full space-y-3">
          <h1 className="text-base font-semibold text-rose-400">Database Initialization Error</h1>
          <p className="text-xs text-ink-muted">{error}</p>
          <Button variant="primary" onClick={() => void bootstrap()}>
            Retry
          </Button>
        </Card>
      </div>
    )
  }

  const handleInstallClick = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') {
      pushToast('success', 'SHADOW IQ installed on your device.')
    }
    setInstallPrompt(null)
  }

  return (
    <ErrorBoundary>
      <AppShell>
        {installPrompt && !installDismissed ? (
          <div className="mb-4 rounded-2xl border border-cyan-500/30 bg-cyan-500/8 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-ink">
              Install <strong>SHADOW IQ</strong> for faster offline access on your device.
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button size="sm" variant="primary" onClick={() => void handleInstallClick()}>
                <Download className="h-3.5 w-3.5" /> Install
              </Button>
              <button
                type="button"
                aria-label="Dismiss install banner"
                onClick={() => setInstallDismissed(true)}
                className="text-ink-dim hover:text-ink p-1"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
        <ActiveRouteView key={activeProfileId ?? 'none'} />
      </AppShell>
    </ErrorBoundary>
  )
}

export default App
