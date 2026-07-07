import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props { children: ReactNode }
interface State { error: Error | null }

/**
 * Catches render/runtime errors so one bad screen can't white-screen the whole
 * app. Data lives in Supabase; a reload is always safe.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Pushup Duel crashed:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-8 text-center">
        <h1 className="text-2xl font-black tracking-tight">Something went wrong</h1>
        <p className="text-sm text-ink-dim">
          The app hit an unexpected error. Your sets are safe in the cloud — reloading usually fixes it.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="rounded-2xl bg-flame px-5 py-3 text-base font-semibold text-white transition active:scale-[0.98]"
        >
          Reload
        </button>
      </div>
    )
  }
}
