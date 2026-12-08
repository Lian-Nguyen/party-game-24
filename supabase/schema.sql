-- Party Game 24 schema. Run this in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Party Game 24',
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists games_updated_at_idx on public.games(updated_at desc);

-- The application accesses the database only through the Express server using
-- the Supabase service-role key. Do not expose that key in browser code.
alter table public.games enable row level security;

-- No anon/authenticated policies are intentionally created. Browser clients
-- cannot read or modify games directly; public reads go through Express API.
