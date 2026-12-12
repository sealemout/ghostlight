-- ================================================================
-- Ghost Light — Supabase storage setup
-- Run this once in the Supabase dashboard: SQL Editor → New query →
-- paste → Run. It creates the two tables, the audio bucket, and the
-- row-level-security policies the website's PUBLIC anon key needs.
--
-- Privacy model (same as the No Poison Here bait map): the anon key
-- is public and the policies are permissive — privacy rests on
-- production codes being unguessable (GL1-XXXXXX, 31^6 ≈ 887M
-- combinations). Only people with a production's code can find it.
-- Never add a service-role key to the website.
-- ================================================================

-- Productions: one row per production, keyed by its private code.
create table if not exists public.gl_productions (
  code       text primary key,
  scene_id   text not null default 'oz-scarecrow',
  created_at timestamptz not null default now()
);

-- Takes: one row per recorded line. Re-recording a line upserts.
create table if not exists public.gl_takes (
  id              bigint generated always as identity primary key,
  production_code text not null references public.gl_productions(code) on delete cascade,
  part            text not null,
  line_index      int  not null,
  storage_path    text not null,
  created_at      timestamptz not null default now(),
  unique (production_code, part, line_index)
);

alter table public.gl_productions enable row level security;
alter table public.gl_takes       enable row level security;

-- Table-level grants for the anon role (RLS policies alone are not
-- enough on projects where default privileges don't cover new tables).
grant select, insert, update, delete on public.gl_productions to anon;
grant select, insert, update, delete on public.gl_takes       to anon;

-- Permissive anon policies, mirroring public.map_pins on this project.
drop policy if exists "gl prod anon read"   on public.gl_productions;
drop policy if exists "gl prod anon insert" on public.gl_productions;
create policy "gl prod anon read"   on public.gl_productions for select to anon using (true);
create policy "gl prod anon insert" on public.gl_productions for insert to anon with check (true);

drop policy if exists "gl takes anon read"   on public.gl_takes;
drop policy if exists "gl takes anon insert" on public.gl_takes;
drop policy if exists "gl takes anon update" on public.gl_takes;
drop policy if exists "gl takes anon delete" on public.gl_takes;
create policy "gl takes anon read"   on public.gl_takes for select to anon using (true);
create policy "gl takes anon insert" on public.gl_takes for insert to anon with check (true);
create policy "gl takes anon update" on public.gl_takes for update to anon using (true) with check (true);
create policy "gl takes anon delete" on public.gl_takes for delete to anon using (true);

-- Private storage bucket for the audio files. Files live at
-- <production code>/<part>-<line index>.<ext> — unguessable paths.
insert into storage.buckets (id, name, public)
values ('ghostlight-audio', 'ghostlight-audio', false)
on conflict (id) do nothing;

drop policy if exists "gl audio anon read"   on storage.objects;
drop policy if exists "gl audio anon insert" on storage.objects;
drop policy if exists "gl audio anon update" on storage.objects;
drop policy if exists "gl audio anon delete" on storage.objects;
create policy "gl audio anon read"   on storage.objects for select to anon
  using (bucket_id = 'ghostlight-audio');
create policy "gl audio anon insert" on storage.objects for insert to anon
  with check (bucket_id = 'ghostlight-audio');
create policy "gl audio anon update" on storage.objects for update to anon
  using (bucket_id = 'ghostlight-audio') with check (bucket_id = 'ghostlight-audio');
create policy "gl audio anon delete" on storage.objects for delete to anon
  using (bucket_id = 'ghostlight-audio');

-- Direction ("Direct your show"): one row per production holding
-- the director's cue overrides as a single JSON document keyed by
-- line index ({ "3": { "lion": { "g": "hop", "dx": 1, "dz": 0 } } }).
-- The house defaults live in the website; only edits are stored,
-- and deleting the row restores them.
create table if not exists public.gl_cues (
  production_code text primary key references public.gl_productions(code) on delete cascade,
  cues            jsonb not null default '{}'::jsonb,
  updated_at      timestamptz not null default now()
);

alter table public.gl_cues enable row level security;

grant select, insert, update, delete on public.gl_cues to anon;

drop policy if exists "gl cues anon read"   on public.gl_cues;
drop policy if exists "gl cues anon insert" on public.gl_cues;
drop policy if exists "gl cues anon update" on public.gl_cues;
drop policy if exists "gl cues anon delete" on public.gl_cues;
create policy "gl cues anon read"   on public.gl_cues for select to anon using (true);
create policy "gl cues anon insert" on public.gl_cues for insert to anon with check (true);
create policy "gl cues anon update" on public.gl_cues for update to anon using (true) with check (true);
create policy "gl cues anon delete" on public.gl_cues for delete to anon using (true);
