<div align="center">

# 🔥 Pushup Duel

**Two brothers. One rivalry. Settle it daily.**

An installable PWA where you and your brother compete on daily pushups. Record a
set, an on-device AI counts your reps, and the other person reviews the clip and
confirms (or overrides) the count. Streaks, history charts, a weekly crown, and
daily reminders keep the rivalry alive.

</div>

---

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React + Vite + TypeScript, PWA via `vite-plugin-pwa` |
| Styling | Tailwind CSS v4 (sporty dark theme) |
| Backend | Supabase — Postgres, Auth (magic link), Storage, Realtime |
| AI rep counting | TensorFlow.js + MoveNet (SinglePose Lightning), 100% client-side |
| Charts | Recharts |
| Push | Web Push + a custom service worker, Vercel serverless + Cron |
| Hosting | Vercel |

## How it works

1. **Record** a side-on clip (the camera shows a framing guide). Upload-from-
   library is a fallback.
2. On submit, the clip is decoded frame-by-frame in the browser and **MoveNet**
   tracks your elbow angle. A hysteresis state machine counts each down→up rep.
   The result is saved as `rep_count_ai`, labelled *"AI estimate — pending."*
3. Your brother opens the clip in the **review** screen, scrubs it, and
   **Approves**, **edits the count**, or **Disputes** (which asks you to
   re-record). His number is the official `rep_count_final`.
4. **Home** shows the live head-to-head (Realtime), each person's 🔥 streak, and
   the 👑 weekly leader. **History** charts daily reps and lists every set
   (tap to replay).

> The AI is a first pass, not a referee. Tune thresholds in
> [`src/ai/repCounter.config.ts`](src/ai/repCounter.config.ts).

## Project layout

```
src/
  ai/              MoveNet rep-counting pipeline + tunable config
  components/      UI primitives, app shell, bottom nav, video player
  context/         AuthProvider (session + profile)
  hooks/           useArena — live profiles + sessions via Realtime
  lib/             supabase client, types, date/week math, stats, storage, push
  pages/           Login, Onboarding, Home, Record, Review, History, Settings
  sw.ts            service worker (offline shell + push handlers)
api/               Vercel serverless: notify-opponent, send-reminders (cron)
  _lib/            server-only web-push + Supabase service-role helpers (not a route)
supabase/schema.sql  tables, RLS, view, storage bucket + policies
```

## Getting started

**You never need the terminal — Claude runs the commands.** Full click-by-click
setup (Supabase, GitHub, Vercel, push, installing on phones) is in
**[SETUP.md](SETUP.md)**.

Quick version once env vars are set:

```bash
npm install
npm run dev      # local dev server
npm run build    # production build
```

## Scoring rules

- **Daily winner** = highest *sum of all sets* that day (configurable intent;
  currently daily sum).
- **Streak 🔥** = consecutive days with at least one *confirmed* set.
- **Weekly crown 👑** = higher Mon–Sun total (each player's local week).

## Security

- Row-Level Security on every table. Both players can read all profiles +
  sessions; each can only write their own session, except the review fields
  (`rep_count_final` / `status` / `reviewed_by` / `reviewed_at`) which they may
  set **only on the other person's** session.
- Videos live in a **private** bucket, served via short-lived signed URLs.
- All secrets live in `.env` (gitignored) and Vercel env vars.
