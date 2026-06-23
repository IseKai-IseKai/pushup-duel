import Logo from './Logo'

export default function SplashScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5">
      <div className="animate-flame">
        <Logo size={72} />
      </div>
      <p className="text-sm font-semibold tracking-widest text-ink-dim uppercase">Pushup Duel</p>
      <div className="h-1 w-24 overflow-hidden rounded-full bg-surface-2">
        <div className="skeleton h-full w-full" />
      </div>
    </div>
  )
}
