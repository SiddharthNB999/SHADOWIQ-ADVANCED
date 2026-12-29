import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import { useState } from 'react'
import { computeExamMetrics } from '../../analytics/metrics'
import {
  applyJsonImport,
  buildExamsCsv,
  buildMistakesCsv,
  clearAllDatabaseData,
  exportDatabaseToJson,
  previewJsonImport,
  type ImportPreviewResult,
} from '../../lib/dataTransfer'
import { downloadTextFile, todayDateString } from '../../lib/utils'
import { useAppStore } from '../../store/useAppStore'
import type { AIProviderMode } from '../../types/domain'
import {
  Badge,
  Button,
  Card,
  Field,
  InfoNote,
  inputClass,
  Modal,
  SectionHeader,
} from '../ui/Primitives'

export function DataSettingsView() {
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const examRecords = useAppStore((s) => s.examRecords)
  const subjects = useAppStore((s) => s.subjects)
  const topics = useAppStore((s) => s.topics)
  const mistakes = useAppStore((s) => s.mistakes)
  const preferences = useAppStore((s) => s.preferences)
  const updatePreferences = useAppStore((s) => s.updatePreferences)
  const reloadActiveProfileData = useAppStore((s) => s.reloadActiveProfileData)
  const checkIntegrity = useAppStore((s) => s.checkIntegrity)
  const lastIntegrityReport = useAppStore((s) => s.lastIntegrityReport)
  const pushToast = useAppStore((s) => s.pushToast)

  const [preview, setPreview] = useState<ImportPreviewResult | null>(null)
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge')
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [clearPhrase, setClearPhrase] = useState('')
  const [proxyUrlInput, setProxyUrlInput] = useState(preferences?.aiProxyUrl ?? '')

  const handleExportAllJson = async () => {
    const { json } = await exportDatabaseToJson()
    downloadTextFile(json, `shadow-iq-backup-${todayDateString()}.json`, 'application/json')
    pushToast('success', 'Full versioned JSON backup exported (with SHA-256 checksum).')
  }

  const handleExportProfileJson = async () => {
    if (!activeProfileId) return
    const { json } = await exportDatabaseToJson(undefined, activeProfileId)
    downloadTextFile(json, `shadow-iq-profile-${todayDateString()}.json`, 'application/json')
    pushToast('success', 'Active profile JSON backup exported.')
  }

  const handleExportExamsCsv = () => {
    const csv = buildExamsCsv(
      examRecords.map((r) => r.exam),
      examRecords.map((r) => r.result),
      subjects,
      (exam, result) => {
        const m = computeExamMetrics(exam, result)
        return {
          rawMarks: m.rawMarks,
          netMarks: m.netMarks,
          accuracyPct: m.accuracyPct,
          attemptPct: m.attemptPct,
          scorePct: m.scorePct,
          avgSecondsPerAttempted: m.avgSecondsPerAttempted,
        }
      },
    )
    downloadTextFile(csv, `shadow-iq-exams-${todayDateString()}.csv`, 'text/csv;charset=utf-8;')
    pushToast('success', 'Exams CSV exported (formula-injection protected).')
  }

  const handleExportMistakesCsv = () => {
    const csv = buildMistakesCsv(mistakes, subjects, topics)
    downloadTextFile(csv, `shadow-iq-mistakes-${todayDateString()}.csv`, 'text/csv;charset=utf-8;')
    pushToast('success', 'Mistakes CSV exported.')
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    const result = await previewJsonImport(text)
    setPreview(result)
    e.target.value = ''
  }

  const handleApplyImport = async () => {
    if (!preview?.valid || !preview.envelope) return
    try {
      const outcome = await applyJsonImport(preview.envelope, importMode)
      setPreview(null)
      await reloadActiveProfileData()
      pushToast(
        'success',
        `Restored ${outcome.importedExams} exam(s). Skipped ${outcome.skippedDuplicates} duplicate(s). Integrity: ${outcome.integrity.ok ? 'OK' : 'Issues found'}.`,
      )
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Import failed safely without modifying data.')
    }
  }

  const handleIntegrityCheck = async () => {
    const rep = await checkIntegrity()
    pushToast(
      rep.ok ? 'success' : 'warning',
      rep.ok ? 'Database integrity check passed with 0 issues.' : `Found ${rep.issues.length} integrity issue(s).`,
    )
  }

  const handleClearAll = async () => {
    if (clearPhrase !== 'DELETE') return
    await clearAllDatabaseData()
    setClearModalOpen(false)
    setClearPhrase('')
    await reloadActiveProfileData()
    pushToast('info', 'All local data cleared. Clean default profile recreated.')
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Data Management & Settings"
        subtitle="Versioned JSON backups with SHA-256 verification, CSV export, import preview, integrity checks, and analytical thresholds."
      />

      {/* Export Controls */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Download className="h-4 w-4 text-accent-cyan" /> Export &amp; Backup
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Button variant="primary" onClick={() => void handleExportAllJson()}>
            <Database className="h-4 w-4" /> Full Backup (JSON)
          </Button>
          <Button variant="secondary" onClick={() => void handleExportProfileJson()}>
            <Database className="h-4 w-4" /> Active Profile (JSON)
          </Button>
          <Button variant="outline" onClick={handleExportExamsCsv} disabled={examRecords.length === 0}>
            <FileSpreadsheet className="h-4 w-4" /> Export Exams (CSV)
          </Button>
          <Button variant="outline" onClick={handleExportMistakesCsv} disabled={mistakes.length === 0}>
            <FileSpreadsheet className="h-4 w-4" /> Export Mistakes (CSV)
          </Button>
        </div>
        <p className="text-[11px] text-ink-dim">
          JSON backups include schema version, record counts, and a SHA-256 integrity checksum. All
          exports run 100% locally in your browser.
        </p>
      </Card>

      {/* Restore / Import */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Upload className="h-4 w-4 text-accent-violet" /> Restore / Import JSON Backup
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <label className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-dashed border-border-strong bg-surface-elevated text-sm font-medium text-ink hover:border-cyan-500/50 cursor-pointer transition-colors">
            <Upload className="h-4 w-4 text-accent-cyan" />
            Choose Backup (.json)
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
          </label>
          <span className="text-xs text-ink-dim">
            Files are validated and previewed before any database writes occur.
          </span>
        </div>

        {preview ? (
          <div className="rounded-2xl border border-border-strong bg-surface-elevated p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-sm font-semibold text-ink">Import Preview</div>
              <div className="flex items-center gap-1.5">
                <Badge tone={preview.checksumValid ? 'emerald' : 'rose'}>
                  Checksum {preview.checksumValid ? 'Valid' : 'Failed'}
                </Badge>
                {preview.schemaVersion ? (
                  <Badge tone="neutral">Schema v{preview.schemaVersion}</Badge>
                ) : null}
              </div>
            </div>

            {preview.errors.length > 0 ? (
              <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 space-y-1 text-xs text-rose-500">
                <div className="font-semibold">Import Blocked — Validation Errors:</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {preview.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {preview.warnings.length > 0 ? (
              <InfoNote tone="warning">
                <ul className="list-disc pl-4 space-y-0.5">
                  {preview.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </InfoNote>
            ) : null}

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono text-xs">
              {(
                [
                  ['Profiles', preview.summary.profiles],
                  ['Exams', preview.summary.exams],
                  ['Mistakes', preview.summary.mistakes],
                  ['Sessions', preview.summary.studySessions],
                  ['Revisions', preview.summary.revisions],
                  ['Dup Exams', preview.summary.duplicateExams],
                ] as const
              ).map(([label, val]) => (
                <div key={label} className="rounded-lg border border-border-subtle bg-surface p-2">
                  <div className="text-[10px] font-sans text-ink-dim">{label}</div>
                  <div className="font-semibold text-ink">{val}</div>
                </div>
              ))}
            </div>

            {preview.valid ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border-subtle">
                <div className="flex items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                      className="accent-cyan-500"
                    />
                    Merge (skip duplicates)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="accent-rose-500"
                    />
                    Replace all data
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setPreview(null)}>
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => void handleApplyImport()}>
                    Confirm Restore
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end">
                <Button variant="secondary" size="sm" onClick={() => setPreview(null)}>
                  Dismiss
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </Card>

      {/* Integrity Check & Analytical Thresholds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
              <ShieldCheck className="h-4 w-4 text-emerald-400" /> Database Integrity Check
            </span>
            <Button size="sm" variant="secondary" onClick={() => void handleIntegrityCheck()}>
              Run Check
            </Button>
          </div>
          {lastIntegrityReport ? (
            <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3 text-xs space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`h-4 w-4 ${lastIntegrityReport.ok ? 'text-emerald-400' : 'text-amber-400'}`}
                />
                <span className="font-semibold text-ink">
                  {lastIntegrityReport.ok ? 'All invariants verified' : `${lastIntegrityReport.issues.length} issue(s) detected`}
                </span>
              </div>
              <div className="font-mono text-[11px] text-ink-dim">
                Profiles: {lastIntegrityReport.counts.profiles} · Exams: {lastIntegrityReport.counts.exams} · Results: {lastIntegrityReport.counts.examResults} · Mistakes: {lastIntegrityReport.counts.mistakes}
              </div>
              {lastIntegrityReport.issues.length > 0 ? (
                <ul className="list-disc pl-4 text-amber-400 space-y-0.5">
                  {lastIntegrityReport.issues.map((iss, i) => (
                    <li key={i}>{iss}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Verify 1:1 exam-result linkage, profile isolation, and question-count invariants across
              IndexedDB.
            </p>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="text-sm font-semibold text-ink">Analytical Confidence Thresholds</div>
          <div className="grid grid-cols-3 gap-2.5">
            <Field label="Min Subject Qs" htmlFor="th-sub">
              <input
                id="th-sub"
                type="number"
                min={5}
                max={200}
                value={preferences?.minSubjectQuestions ?? 15}
                onChange={(e) =>
                  void updatePreferences({ minSubjectQuestions: Math.max(5, Number(e.target.value || 15)) })
                }
                className={`${inputClass} font-mono`}
              />
            </Field>
            <Field label="Min Topic Qs" htmlFor="th-top">
              <input
                id="th-top"
                type="number"
                min={3}
                max={100}
                value={preferences?.minTopicQuestions ?? 8}
                onChange={(e) =>
                  void updatePreferences({ minTopicQuestions: Math.max(3, Number(e.target.value || 8)) })
                }
                className={`${inputClass} font-mono`}
              />
            </Field>
            <Field label="Min Forecast Exams" htmlFor="th-fc">
              <input
                id="th-fc"
                type="number"
                min={3}
                max={20}
                value={preferences?.minExamsForForecast ?? 3}
                onChange={(e) =>
                  void updatePreferences({ minExamsForForecast: Math.max(3, Number(e.target.value || 3)) })
                }
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
          <p className="text-[11px] text-ink-dim">
            Prevents premature weakness labels or overconfident forecasts from small sample sizes.
          </p>
        </Card>
      </div>

      {/* AI Provider Abstraction Settings */}
      <Card className="space-y-3">
        <div className="text-sm font-semibold text-ink">AI Coach Provider Configuration</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Provider Mode" htmlFor="ai-mode">
            <select
              id="ai-mode"
              value={preferences?.aiProvider ?? 'local'}
              onChange={(e) =>
                void updatePreferences({ aiProvider: e.target.value as AIProviderMode })
              }
              className={inputClass}
            >
              <option value="local">Local Analytical Engine (Offline, Recommended)</option>
              <option value="proxy">Custom Authenticated Backend Proxy (Optional)</option>
            </select>
          </Field>
          <Field
            label="Secure Proxy Endpoint URL"
            htmlFor="ai-proxy"
            hint="Never enter API keys in the browser. Authenticate on your server."
          >
            <div className="flex gap-2">
              <input
                id="ai-proxy"
                type="url"
                disabled={preferences?.aiProvider !== 'proxy'}
                value={proxyUrlInput}
                onChange={(e) => setProxyUrlInput(e.target.value)}
                placeholder="https://your-backend.example/api/coach"
                className={`${inputClass} disabled:opacity-50`}
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={preferences?.aiProvider !== 'proxy'}
                onClick={() => {
                  void updatePreferences({ aiProxyUrl: proxyUrlInput.trim() })
                  pushToast('success', 'Proxy URL saved.')
                }}
              >
                Save
              </Button>
            </div>
          </Field>
        </div>
        <InfoNote>
          <strong>Cloud Sync Honesty Notice:</strong> SHADOW IQ stores all data locally in IndexedDB
          for reliable offline use. Cloud synchronization is not enabled in this local-first build —
          use JSON backup exports to move data between devices safely.
        </InfoNote>
      </Card>

      {/* Danger Zone */}
      <Card className="border-rose-500/30 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-rose-500">Danger Zone — Clear All Data</div>
            <p className="text-xs text-ink-muted mt-0.5">
              Permanently erases all profiles, exams, mistakes, study sessions, and plans from this
              browser. Export a JSON backup first.
            </p>
          </div>
          <Button variant="danger" onClick={() => setClearModalOpen(true)}>
            <Trash2 className="h-4 w-4" /> Clear All Data
          </Button>
        </div>
      </Card>

      <Modal open={clearModalOpen} title="Confirm Clear All Local Data" onClose={() => setClearModalOpen(false)} maxWidthClass="max-w-md">
        <div className="space-y-4">
          <InfoNote tone="warning">
            This action is irreversible and removes all local IndexedDB records. Type{' '}
            <strong>DELETE</strong> below to proceed.
          </InfoNote>
          <Field label='Type "DELETE" to confirm' htmlFor="confirm-delete-phrase">
            <input
              id="confirm-delete-phrase"
              type="text"
              value={clearPhrase}
              onChange={(e) => setClearPhrase(e.target.value)}
              placeholder="DELETE"
              className={`${inputClass} font-mono`}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setClearModalOpen(false); setClearPhrase('') }}>
              Cancel
            </Button>
            <Button variant="danger" disabled={clearPhrase !== 'DELETE'} onClick={() => void handleClearAll()}>
              Permanently Clear
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
