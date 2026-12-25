-- Each student (an anonymous Supabase user) sees and changes only their own tasks.
-- Turn on Authentication > Sign In / Providers > Anonymous sign-ins before using this.

create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  box         text not null check (box in ('classes', 'placements', 'clubs', 'personal')),
  due_on      date,
  slip_count  integer not null default 0 check (slip_count >= 0),
  put_off_on  date,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);

create index tasks_user_id_idx on public.tasks (user_id);

alter table public.tasks enable row level security;

create policy "own tasks: read" on public.tasks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own tasks: add" on public.tasks
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own tasks: change" on public.tasks
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own tasks: delete" on public.tasks
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.tasks from anon;
grant select, insert, update, delete on public.tasks to authenticated;
