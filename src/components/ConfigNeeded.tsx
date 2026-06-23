import Logo from './Logo'

/** Shown when the Supabase env vars are missing — a friendly setup checklist. */
export default function ConfigNeeded() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <Logo size={56} withWordmark />
      <div className="rounded-2xl border border-line bg-surface p-5">
        <h1 className="text-lg font-bold">Almost there — finish Supabase setup</h1>
        <p className="mt-2 text-sm text-ink-dim">
          The app needs your Supabase keys before it can run. Add them to{' '}
          <code className="rounded bg-surface-2 px-1.5 py-0.5 text-volt">.env</code> and restart the dev
          server:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-bg p-3 text-xs text-ink-dim">
{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGc...`}
        </pre>
        <ol className="mt-4 space-y-2 text-sm text-ink-dim">
          <li>1. Create a project at <span className="text-ink">supabase.com</span>.</li>
          <li>2. Project Settings → API → copy the URL + anon key.</li>
          <li>3. Paste them into <code className="text-volt">.env</code>.</li>
          <li>4. Run <code className="text-volt">supabase/schema.sql</code> in the SQL editor.</li>
        </ol>
      </div>
      <p className="text-center text-xs text-ink-faint">
        Full step-by-step lives in <span className="text-ink-dim">SETUP.md</span>.
      </p>
    </div>
  )
}
