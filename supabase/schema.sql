create table if not exists requirements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'todo' check (status in ('todo','in_progress','done')),
  created_at timestamptz not null default now()
);
alter table requirements enable row level security;
-- DEMO policy: open access with anon key. Tighten with auth for real use.
create policy "demo_all" on requirements for all using (true) with check (true);
