-- Run in Supabase SQL Editor before importing projects.
create table if not exists public.projects (
  id text primary key,
  owner text not null,
  repo text not null,
  url text not null,
  description text not null default '',
  sha text not null default '',
  branch text not null default '',
  paths jsonb not null default '[]'::jsonb,
  analysis jsonb not null default '{}'::jsonb,
  provider text not null default '',
  vision text not null default '',
  answers jsonb not null default '{}'::jsonb,
  history jsonb not null default '[]'::jsonb,
  updated timestamptz not null default now(),
  status text not null default 'ready',
  status_message text not null default '',
  error text
);

alter table public.projects enable row level security;
