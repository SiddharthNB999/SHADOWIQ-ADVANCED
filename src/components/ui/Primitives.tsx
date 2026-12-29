import { AlertTriangle, Info, X } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/utils'

export function Card({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5 transition-colors',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export type BadgeTone = 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose' | 'neutral'

const BADGE_STYLES: Record<BadgeTone, string> = {
  cyan: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
  violet: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
  emerald: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  neutral: 'bg-surface-muted text-ink-muted border-border-subtle',
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: BadgeTone
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap',
        BADGE_STYLES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
  size?: 'sm' | 'md' | 'lg'
}

const BUTTON_VARIANTS: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-cyan-500 text-slate-950 hover:bg-cyan-400 active:bg-cyan-600 font-semibold border border-cyan-400/50',
  secondary:
    'bg-surface-elevated text-ink hover:bg-surface-muted border border-border-strong font-medium',
  outline:
    'bg-transparent text-ink hover:bg-surface-elevated border border-border-strong font-medium',
  ghost: 'bg-transparent text-ink-muted hover:text-ink hover:bg-surface-elevated border border-transparent',
  danger:
    'bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-500/25 border border-rose-500/35 font-medium',
}

const BUTTON_SIZES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-lg',
  md: 'min-h-[42px] px-4 py-2 text-sm rounded-xl',
  lg: 'min-h-[48px] px-5 py-2.5 text-sm rounded-xl',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed select-none',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    />
  )
}

export function StatCard({
  label,
  value,
  subtext,
  tone = 'default',
  badge,
  icon,
}: {
  label: string
  value: string
  subtext?: string
  tone?: 'default' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose'
  badge?: ReactNode
  icon?: ReactNode
}) {
  const valueColors: Record<string, string> = {
    default: 'text-ink',
    cyan: 'text-cyan-600 dark:text-cyan-300',
    violet: 'text-violet-600 dark:text-violet-300',
    emerald: 'text-emerald-600 dark:text-emerald-300',
    amber: 'text-amber-600 dark:text-amber-300',
    rose: 'text-rose-600 dark:text-rose-300',
  }

  return (
    <div className="rounded-2xl border border-border-subtle bg-surface p-3.5 sm:p-4 flex flex-col justify-between gap-2 min-w-0">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] sm:text-xs font-medium text-ink-muted leading-snug">{label}</span>
        {icon ? <span className="text-ink-dim shrink-0">{icon}</span> : null}
      </div>
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span
          className={cn(
            'font-mono text-xl sm:text-2xl font-semibold tracking-tight tabular-nums',
            valueColors[tone],
          )}
        >
          {value}
        </span>
        {badge}
      </div>
      {subtext ? <p className="text-[11px] text-ink-dim leading-snug">{subtext}</p> : null}
    </div>
  )
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h2 className="text-base sm:text-lg font-semibold text-ink tracking-tight">{title}</h2>
        {subtitle ? <p className="text-xs sm:text-sm text-ink-muted mt-0.5">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0 flex items-center gap-2 flex-wrap">{action}</div> : null}
    </div>
  )
}

export function InfoNote({
  children,
  tone = 'info',
  className,
}: {
  children: ReactNode
  tone?: 'info' | 'warning'
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs leading-relaxed',
        tone === 'warning'
          ? 'border-amber-500/25 bg-amber-500/8 text-amber-800 dark:text-amber-200'
          : 'border-border-subtle bg-surface-elevated text-ink-muted',
        className,
      )}
    >
      {tone === 'warning' ? (
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
      ) : (
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-cyan-500" />
      )}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function ProgressBar({
  value,
  max = 100,
  color = '#22d3ee',
  label,
}: {
  value: number
  max?: number
  color?: string
  label?: string
}) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div
      className="w-full h-2 rounded-full bg-surface-muted overflow-hidden"
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${pct}%`, backgroundColor: color }}
      />
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border-strong bg-surface/60 px-5 py-10 text-center flex flex-col items-center gap-3">
      <div className="h-12 w-12 rounded-2xl bg-surface-elevated border border-border-subtle flex items-center justify-center text-accent-cyan">
        {icon}
      </div>
      <div className="max-w-md">
        <h3 className="text-sm sm:text-base font-semibold text-ink">{title}</h3>
        <p className="text-xs sm:text-sm text-ink-muted mt-1 leading-relaxed">{description}</p>
      </div>
      {action ? <div className="flex items-center gap-2 flex-wrap justify-center mt-1">{action}</div> : null}
    </div>
  )
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-xl',
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  maxWidthClass?: string
}) {
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKey)
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={cn(
          'w-full max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-border-strong bg-surface shadow-2xl siq-animate-in',
          maxWidthClass,
        )}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border-subtle bg-surface/95 backdrop-blur px-4 sm:px-5 py-3.5">
          <h3 className="text-sm sm:text-base font-semibold text-ink truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="h-9 w-9 rounded-xl flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-elevated transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4 sm:p-5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidthClass="max-w-md">
      <p className="text-sm text-ink-muted leading-relaxed">{description}</p>
      <div className="mt-5 flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}

export function Field({
  label,
  error,
  hint,
  htmlFor,
  children,
}: {
  label: string
  error?: string
  hint?: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <label htmlFor={htmlFor} className="text-xs font-medium text-ink-muted">
        {label}
      </label>
      {children}
      {error ? (
        <span role="alert" className="text-[11px] font-medium text-rose-500">
          {error}
        </span>
      ) : hint ? (
        <span className="text-[11px] text-ink-dim">{hint}</span>
      ) : null}
    </div>
  )
}

export const inputClass =
  'w-full min-h-[42px] rounded-xl border px-3 py-2 text-sm transition-colors focus:border-cyan-500 focus:outline-none'

interface EBState {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<{ children: ReactNode }, EBState> {
  state: EBState = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): EBState {
    return { hasError: true, message: error.message || 'Unexpected rendering error.' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SHADOW IQ ErrorBoundary caught error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-canvas text-ink">
          <Card className="max-w-md w-full space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500/15 flex items-center justify-center text-rose-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-semibold">Application Recovery Mode</h1>
                <p className="text-xs text-ink-muted">Your IndexedDB examination records remain safe.</p>
              </div>
            </div>
            <p className="text-xs font-mono bg-surface-elevated border border-border-subtle rounded-lg p-3 text-rose-300 break-words">
              {this.state.message}
            </p>
            <Button
              variant="primary"
              className="w-full"
              onClick={() => {
                this.setState({ hasError: false, message: '' })
                window.location.reload()
              }}
            >
              Reload Application
            </Button>
          </Card>
        </div>
      )
    }
    return this.props.children
  }
}
