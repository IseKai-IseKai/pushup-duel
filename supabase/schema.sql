-- ============================================================================
-- Pushup Duel — database schema, RLS, view, and storage policies.
-- Paste this whole file into the Supabase SQL Editor and Run.
-- Safe to re-run (uses IF NOT EXISTS / OR REPLACE / DROP POLICY IF EXISTS).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- profiles: one row per user
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url   text,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- sessions: one pushup entry (= one video) per submission
-- ---------------------------------------------------------------------------
create table if not exists public.sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  session_date    date not null default current_date,
  video_path      text not null,
  rep_count_ai    int  not null default 0,
  rep_count_final int,
  status          text not null default 'pending'
                    check (status in ('pending', 'approved', 'disputed')),
  reviewed_by     uuid references public.profiles(id),
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now()
);

create index if not exists sessions_user_date_idx on public.sessions (user_id, session_date);
create index if not exists sessions_date_idx on public.sessions (session_date);

-- ---------------------------------------------------------------------------
-- push_subscriptions: Web Push endpoints + each user's reminder time
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  reminder_time time,                          -- local HH:MM the user wants a nudge; null = off
  reminder_tz   text default 'UTC',            -- IANA tz so the server fires at the right moment
  created_at    timestamptz not null default now()
);

create index if not exists push_subs_user_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- Convenience view: per-user, per-day confirmed total.
-- Uses rep_count_final when reviewed, else falls back to the AI estimate.
-- ---------------------------------------------------------------------------
create or replace view public.daily_totals as
select
  user_id,
  session_date,
  -- Disputed sets count 0 (the reviewer rejected them).
  sum(case when status = 'disputed' then 0
      else coalesce(rep_count_final, rep_count_ai) end)     as total_reps,
  count(*)                                                as set_count,
  bool_or(status = 'approved')                            as has_approved
from public.sessions
group by user_id, session_date;

-- ============================================================================
-- Row Level Security
-- ============================================================================
alter table public.profiles           enable row level security;
alter table public.sessions           enable row level security;
alter table public.push_subscriptions enable row level security;

-- ---- profiles -------------------------------------------------------------
-- Both brothers can read every profile (shared 2-person rivalry).
drop policy if exists "profiles readable by authed" on public.profiles;
create policy "profiles readable by authed"
  on public.profiles for select
  to authenticated using (true);

-- You may only create/update your own profile row.
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile"
  on public.profiles for insert
  to authenticated with check (auth.uid() = id);

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile"
  on public.profiles for update
  to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- ---- sessions -------------------------------------------------------------
-- Everyone authed can read all sessions (we review each other's clips).
drop policy if exists "sessions readable by authed" on public.sessions;
create policy "sessions readable by authed"
  on public.sessions for select
  to authenticated using (true);

-- You can only insert sessions for yourself.
drop policy if exists "insert own session" on public.sessions;
create policy "insert own session"
  on public.sessions for insert
  to authenticated with check (auth.uid() = user_id);

-- You can update your OWN session (e.g. re-running AI count before review)
-- BUT you may not flip it to approved/disputed for yourself — that's the
-- reviewer's job. So restrict self-updates to keep status = 'pending'.
drop policy if exists "update own pending session" on public.sessions;
create policy "update own pending session"
  on public.sessions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and status = 'pending');

-- You can review the OTHER person's session (set rep_count_final/status/etc).
drop policy if exists "review others session" on public.sessions;
create policy "review others session"
  on public.sessions for update
  to authenticated
  using (auth.uid() <> user_id)
  with check (auth.uid() <> user_id and reviewed_by = auth.uid());

-- Optional: let a user delete their own session (e.g. bad recording).
drop policy if exists "delete own session" on public.sessions;
create policy "delete own session"
  on public.sessions for delete
  to authenticated using (auth.uid() = user_id);

-- ---- push_subscriptions ---------------------------------------------------
-- You only see/manage your own subscriptions.
drop policy if exists "own push subs select" on public.push_subscriptions;
create policy "own push subs select"
  on public.push_subscriptions for select
  to authenticated using (auth.uid() = user_id);

drop policy if exists "own push subs insert" on public.push_subscriptions;
create policy "own push subs insert"
  on public.push_subscriptions for insert
  to authenticated with check (auth.uid() = user_id);

drop policy if exists "own push subs update" on public.push_subscriptions;
create policy "own push subs update"
  on public.push_subscriptions for update
  to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own push subs delete" on public.push_subscriptions;
create policy "own push subs delete"
  on public.push_subscriptions for delete
  to authenticated using (auth.uid() = user_id);

-- ============================================================================
-- Storage: private 'videos' bucket + policies
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('videos', 'videos', false)
on conflict (id) do nothing;

-- Authed users can read any clip (we review each other's). Access is still
-- gated by signed URLs in the app, but RLS here keeps it authed-only.
drop policy if exists "videos read authed" on storage.objects;
create policy "videos read authed"
  on storage.objects for select
  to authenticated using (bucket_id = 'videos');

-- A user can only upload into their own folder: videos/<their-uid>/...
drop policy if exists "videos insert own folder" on storage.objects;
create policy "videos insert own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "videos delete own folder" on storage.objects;
create policy "videos delete own folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'videos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- Realtime: broadcast session changes so the leaderboard updates live.
-- (In the dashboard you can also toggle Realtime on the table; this ensures it.)
-- ============================================================================
alter publication supabase_realtime add table public.sessions;

-- ============================================================================
-- Social features: reactions, banter chat, weekly stakes.
-- (Also available standalone in supabase/social.sql.)
-- ============================================================================
create table if not exists public.reactions (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  emoji       text not null,
  created_at  timestamptz not null default now(),
  unique (session_id, user_id, emoji)
);
create index if not exists reactions_session_idx on public.reactions (session_id);

create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  session_id  uuid references public.sessions(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists messages_created_idx on public.messages (created_at);
create index if not exists messages_session_idx on public.messages (session_id);

create table if not exists public.stakes (
  week_start  date primary key,
  description text not null,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.reactions enable row level security;
alter table public.messages  enable row level security;
alter table public.stakes    enable row level security;

drop policy if exists "reactions read" on public.reactions;
create policy "reactions read" on public.reactions for select to authenticated using (true);
drop policy if exists "reactions insert own" on public.reactions;
create policy "reactions insert own" on public.reactions for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "reactions delete own" on public.reactions;
create policy "reactions delete own" on public.reactions for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "messages read" on public.messages;
create policy "messages read" on public.messages for select to authenticated using (true);
drop policy if exists "messages insert own" on public.messages;
create policy "messages insert own" on public.messages for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "messages delete own" on public.messages;
create policy "messages delete own" on public.messages for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "stakes read" on public.stakes;
create policy "stakes read" on public.stakes for select to authenticated using (true);
drop policy if exists "stakes insert" on public.stakes;
create policy "stakes insert" on public.stakes for insert to authenticated with check (auth.uid() = created_by);
drop policy if exists "stakes update" on public.stakes;
create policy "stakes update" on public.stakes for update to authenticated using (true) with check (true);

alter publication supabase_realtime add table public.reactions;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.stakes;
