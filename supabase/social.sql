-- ============================================================================
-- Pushup Duel — social features: reactions, banter chat, weekly stakes.
-- Run this in the Supabase SQL Editor if you already ran schema.sql.
-- (schema.sql also contains these, so a fresh setup doesn't need this file.)
-- Safe to re-run.
-- ============================================================================

-- ---- reactions: emoji on a clip ----
create table if not exists public.reactions (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  emoji       text not null,
  created_at  timestamptz not null default now(),
  unique (session_id, user_id, emoji)
);
create index if not exists reactions_session_idx on public.reactions (session_id);

-- ---- messages: banter (session_id null = general chat, else a clip comment) ----
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  session_id  uuid references public.sessions(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists messages_created_idx on public.messages (created_at);
create index if not exists messages_session_idx on public.messages (session_id);

-- ---- stakes: one wager per Mon-Sun week ----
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

-- reactions: read all, write only your own
drop policy if exists "reactions read" on public.reactions;
create policy "reactions read" on public.reactions for select to authenticated using (true);
drop policy if exists "reactions insert own" on public.reactions;
create policy "reactions insert own" on public.reactions for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "reactions delete own" on public.reactions;
create policy "reactions delete own" on public.reactions for delete to authenticated using (auth.uid() = user_id);

-- messages: read all, write/delete only your own
drop policy if exists "messages read" on public.messages;
create policy "messages read" on public.messages for select to authenticated using (true);
drop policy if exists "messages insert own" on public.messages;
create policy "messages insert own" on public.messages for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "messages delete own" on public.messages;
create policy "messages delete own" on public.messages for delete to authenticated using (auth.uid() = user_id);

-- stakes: both brothers can read; either may set/update the week's stake
drop policy if exists "stakes read" on public.stakes;
create policy "stakes read" on public.stakes for select to authenticated using (true);
drop policy if exists "stakes insert" on public.stakes;
create policy "stakes insert" on public.stakes for insert to authenticated with check (auth.uid() = created_by);
drop policy if exists "stakes update" on public.stakes;
create policy "stakes update" on public.stakes for update to authenticated using (true) with check (true);

-- realtime
alter publication supabase_realtime add table public.reactions;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.stakes;
