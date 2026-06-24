# Pushup Duel — Setup (click-by-click)

You don't need the terminal for any of this. Claude runs the code; you click
through three dashboards: **Supabase**, **GitHub**, and **Vercel**.

Total time: ~20 minutes. Do the steps in order.

---

## 0. What you'll end up with

- A private Supabase project (database + login + video storage).
- The app deployed on Vercel at a URL you can install to your home screen.
- Push notifications working on Android + installed-iPhone.

Keep this file open and check items off as you go.

---

## 1. Create the Supabase project

1. Go to **https://supabase.com** → sign in → **New project**.
2. Name it `pushup-duel`. Pick a region close to you. Set a database password
   (save it in your password manager — you won't need it for the app).
3. Wait ~2 minutes for it to provision.

### 1a. Run the database schema

1. In the left sidebar: **SQL Editor** → **New query**.
2. Open the file `supabase/schema.sql` from this project, copy **everything**,
   paste it in, and click **Run**.
3. You should see "Success. No rows returned." This creates the `profiles`,
   `sessions`, and `push_subscriptions` tables, all Row-Level-Security policies,
   the `daily_totals` view, and the private `videos` storage bucket.

### 1b. Turn on magic-link email login

1. Sidebar → **Authentication** → **Sign In / Providers** (a.k.a. Providers).
2. Make sure **Email** is enabled. Under it, **enable "Email OTP / Magic Link"**
   (turn OFF "Confirm password" — we use links, not passwords).
3. Sidebar → **Authentication** → **URL Configuration**:
   - **Site URL**: for now `http://localhost:5188` (you'll change this to your
     Vercel URL after step 3).
   - **Redirect URLs**: add both:
     - `http://localhost:5188`
     - `https://*.vercel.app` (so preview + production both work)

> The two of you each sign in with your own email. The app supports exactly two
> people — the first two emails that log in become the rivals.

### 1c. Grab your API keys

1. Sidebar → **Project Settings** (gear) → **API**.
2. Copy these two values — you'll paste them in step 2 and step 3:
   - **Project URL** → `https://xxxxxxxx.supabase.co`
   - **anon public** key (a long `eyJ...` string)
3. Also copy the **service_role** key (under "Project API keys"). This one is
   **secret** — it only ever goes into Vercel's server env, never the browser.

---

## 2. Wire up local dev (optional but nice)

Claude already created a `.env` file. Tell Claude your two public values and it
will fill them in, or edit `.env` yourself:

```
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGc...
VITE_VAPID_PUBLIC_KEY=BGRAV9vNdxAgUjWPiFGaswJp1F-DO88v6YgxDEC37oKd9TPFX0UZEh8zePR1f6eVTbtgZ2g7yqCEZORhFfwAQc4
```

The VAPID public key above was pre-generated for you. The matching **private**
key is in step 3. Restart the dev server after editing `.env`.

---

## 3. Push to GitHub + deploy to Vercel

### 3a. Make a GitHub repo (web UI, no terminal)

1. Go to **https://github.com/new**.
2. Repo name: `pushup-duel`. Set it **Private**. Don't add a README/.gitignore
   (we already have them). Click **Create repository**.
3. On the next page, GitHub shows an "upload existing files" link — OR just tell
   Claude "push this to my new repo `<your-username>/pushup-duel`" and it will
   run the git commands for you (it can't create the repo, but it can push).

### 3b. Import into Vercel

1. Go to **https://vercel.com** → sign in with GitHub → **Add New… → Project**.
2. Pick the `pushup-duel` repo → **Import**.
3. Framework preset: **Vite** (auto-detected). Leave build settings default
   (`npm run build`, output `dist`). **Don't deploy yet** — add env vars first.

### 3c. Add environment variables in Vercel

In the import screen (or **Settings → Environment Variables** later), add all of
these for **Production, Preview, and Development**:

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | your Project URL |
| `VITE_SUPABASE_ANON_KEY` | your anon public key |
| `VITE_VAPID_PUBLIC_KEY` | `BGRAV9vNdxAgUjWPiFGaswJp1F-DO88v6YgxDEC37oKd9TPFX0UZEh8zePR1f6eVTbtgZ2g7yqCEZORhFfwAQc4` |
| `VAPID_PUBLIC_KEY` | same public key as above |
| `VAPID_PRIVATE_KEY` | _your VAPID private key_ (Claude generated a keypair for you — paste the private one here; never commit it) |
| `VAPID_SUBJECT` | `mailto:kai.pierre.c@gmail.com` |
| `SUPABASE_URL` | your Project URL (again, no `VITE_` prefix) |
| `SUPABASE_SERVICE_ROLE_KEY` | your **service_role** secret key |
| `CRON_SECRET` | any long random string you make up |

> ⚠️ `VAPID_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `CRON_SECRET` are
> secrets. They're only used by the serverless functions in `/api`. Never put
> them in a `VITE_`-prefixed var and never commit them.

4. Click **Deploy**. After ~1 minute you'll get a URL like
   `https://pushup-duel-xxxx.vercel.app`.

### 3d. Point Supabase back at your live URL

1. Back in Supabase → **Authentication → URL Configuration**:
   - Set **Site URL** to your Vercel URL.
   - Add the Vercel URL to **Redirect URLs**.

That's it — the loop is live.

---

## 4. Install it on your phones

**Android (Chrome):** open the Vercel URL → menu (⋮) → **Add to Home screen** →
open it from the home screen.

**iPhone (Safari):** open the Vercel URL → **Share** button → **Add to Home
Screen** → open it from the home screen.

> 🔔 On iPhone, push notifications **only work from the installed app**, not from
> Safari. Install first, open from the home screen, then go to **Settings →
> Daily reminder → Enable notifications**.

---

## 5. Daily reminders (Vercel Cron)

The app sends each person their daily nudge via a cron job defined in
`vercel.json`. The default schedule is `0 0 * * *` — **once a day at 00:00 UTC**
(≈ 8 PM US-Eastern / 5 PM US-Pacific) — which is what Vercel's free **Hobby**
plan allows (Hobby caps crons at once per day). On that single daily run,
`/api/send-reminders` nudges everyone who has reminders enabled.

- **Change the time:** edit the `schedule` in `vercel.json`. It's UTC, so pick
  the UTC time matching your evening (e.g. `0 1 * * *` = 8 PM US-Eastern in
  winter). Push the change and Vercel redeploys.
- **Want to-the-minute, per-person times?** That needs a frequent schedule
  (e.g. `*/15 * * * *`), which requires **Vercel Pro**. On Pro: set the schedule
  back to `*/15 * * * *` in `vercel.json` **and** add env var
  `REMINDER_PRECISE=1` — then each person is nudged at their own chosen local
  time from the Settings screen.

The "🏋️ your brother just logged N pushups" push fires instantly on submit and
works on any plan (it's not a cron — it's triggered by the app).

---

## 6. Daily dev run (when iterating locally)

Just tell Claude "start the app" — it runs the dev server for you. Or, the
scripts are:

- `npm run dev` — local dev server
- `npm run build` — production build
- `npm run icons` — regenerate app icons from the SVG

---

## Troubleshooting

- **"Finish Supabase setup" screen** → your `.env` (local) or Vercel env vars
  are missing `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
- **Magic link opens but doesn't log in** → the email's redirect URL isn't in
  Supabase's allowed Redirect URLs (step 1b / 3d).
- **Video won't upload** → make sure step 1a ran fully (it creates the `videos`
  bucket + storage policies).
- **No push on iPhone** → you must Add to Home Screen and open the installed app
  first (Apple requirement).
- **AI count is off** → that's expected; it's a first pass. Your brother's
  manual override is the official number. Tune `src/ai/repCounter.config.ts`.
