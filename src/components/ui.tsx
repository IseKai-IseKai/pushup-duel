import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'ghost' | 'danger' | 'volt' | 'surface'

const variants: Record<Variant, string> = {
  primary:
    'bg-flame text-white shadow-lg shadow-flame/30 hover:bg-flame-soft active:scale-[0.98]',
  volt: 'bg-volt text-bg font-bold hover:bg-volt-soft active:scale-[0.98]',
  surface: 'bg-surface-2 text-ink border border-line hover:bg-line active:scale-[0.98]',
  ghost: 'bg-transparent text-ink-dim hover:text-ink hover:bg-surface-2',
  danger: 'bg-bad/15 text-bad border border-bad/30 hover:bg-bad/25 active:scale-[0.98]',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  fullWidth?: boolean
  children: ReactNode
}

export function Button({
  variant = 'primary',
  fullWidth,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Card({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={`glass rounded-2xl ${className}`}>{children}</div>
}

export function Pill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'win' | 'good' | 'bad' | 'volt'
}) {
  const tones = {
    neutral: 'bg-surface-2 text-ink-dim',
    win: 'bg-win/15 text-win',
    good: 'bg-good/15 text-good',
    bad: 'bg-bad/15 text-bad',
    volt: 'bg-volt/15 text-volt',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  )
}

export function Spinner({ size = 24 }: { size?: number }) {
  return (
    <svg
      className="animate-spin text-flame"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-label="Loading"
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function EmptyState({
  icon,
  title,
  hint,
  children,
}: {
  icon?: ReactNode
  title: string
  hint?: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-surface/30 px-6 py-10 text-center">
      {icon && (
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2 text-ink-dim">
          {icon}
        </div>
      )}
      <p className="font-semibold text-ink">{title}</p>
      {hint && <p className="max-w-xs text-sm text-ink-dim">{hint}</p>}
      {children}
    </div>
  )
}
