-- ================================================================
-- Ghost Light — Supabase storage setup
-- Run this once in the Supabase dashboard: SQL Editor → New query →
-- paste → Run. It creates the tables, the audio bucket, the
-- SECURITY DEFINER read functions, and the row-level-security
-- policies the website's PUBLIC anon key needs.
--
-- Privacy model (revised Dec 12, 2026, F2): the anon key is public.
-- Client READS of gl_productions / gl_takes / gl_cues go through
-- the SECURITY DEFINER functions below, keyed by the exact
-- production code or by a production's public watch token — they
-- are the only read path the website uses. Direct anon SELECT on
-- the tables is therefore unnecessary and is being REVOKED (see
-- the "POLICY DROPS" note at the end): after the F2 client shipped
-- and was verified, Genie drops the three anon read policies, so
-- the public anon key can no longer enumerate production codes or
-- takes through the REST API. Writes (insert/update/delete) stay
-- as table operations guarded by their own policies. A public
-- watch link carries ONLY its own unguessable public_token —
-- never the production code, which is also the join/record key.
-- Never add a service-role key to the website.
-- ================================================================

-- Productions: one row per production, keyed by its private code.
-- is_public (added Dec 12, 2026, F1): the production's "Share with
-- the world" choice, OFF by default.
-- public_token (added Dec 12, 2026, F2): the watch link's own
-- credential, generated client-side when sharing flips on and
-- cleared (link revoked) when it flips off.
create table if not exists public.gl_productions (
  code         text primary key,
  scene_id     text not null default 'oz-scarecrow',
  is_public    boolean not null default false,
  public_token text,
  created_at   timestamptz not null default now()
);
-- For installs created before Dec 12, 2026:
alter table public.gl_productions
  add column if not exists is_public boolean not null default false;
alter table public.gl_productions
  add column if not exists public_token text;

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

-- Anon policies. Insert/update exist so the site can create
-- productions and save the sharing choice (is_public +
-- public_token). The SELECT policies below are TRANSITIONAL:
-- they stay only until the F2 rpc-based client is verified live,
-- then Genie drops them (see POLICY DROPS at the end).
drop policy if exists "gl prod anon read"   on public.gl_productions;
drop policy if exists "gl prod anon insert" on public.gl_productions;
drop policy if exists "gl prod anon update" on public.gl_productions;
create policy "gl prod anon read"   on public.gl_productions for select to anon using (true);
create policy "gl prod anon insert" on public.gl_productions for insert to anon with check (true);
create policy "gl prod anon update" on public.gl_productions for update to anon using (true) with check (true);

drop policy if exists "gl takes anon read"   on public.gl_takes;
drop policy if exists "gl takes anon insert" on public.gl_takes;
drop policy if exists "gl takes anon update" on public.gl_takes;
drop policy if exists "gl takes anon delete" on public.gl_takes;
create policy "gl takes anon read"   on public.gl_takes for select to anon using (true);
create policy "gl takes anon insert" on public.gl_takes for insert to anon with check (true);
create policy "gl takes anon update" on public.gl_takes for update to anon using (true) with check (true);
create policy "gl takes anon delete" on public.gl_takes for delete to anon using (true);

-- ================================================================
-- SECURITY DEFINER read functions (F2, live Dec 12, 2026).
-- These run as their owner, so they keep working after direct
-- anon SELECT is revoked. Each is keyed by an exact credential:
-- the production code (for the cast) or the public watch token
-- (for anyone with the link). The two public functions only ever
-- answer for productions whose is_public is true and whose
-- public_token matches, and they never return the production
-- code to a viewer: the watch page reads only the fields it
-- needs and never displays, stores, or uses the code (the two
-- public functions as deployed return full rows — see below).
-- ================================================================
create or replace function public.gl_get_production(p_code text)
  returns setof public.gl_productions
  language sql security definer set search_path = public stable as $$
  select * from public.gl_productions where code = p_code;
$$;
create or replace function public.gl_get_takes(p_code text)
  returns setof public.gl_takes
  language sql security definer set search_path = public stable as $$
  select * from public.gl_takes where production_code = p_code order by line_index asc;
$$;
create or replace function public.gl_get_cues(p_code text)
  returns setof public.gl_cues
  language sql security definer set search_path = public stable as $$
  select * from public.gl_cues where production_code = p_code;
$$;
-- The two public functions answer ONLY for a production whose
-- is_public is true and whose public_token matches. NOTE: as
-- deployed (Dec 12, 2026) they return full rows, so the watch
-- page's client code reads only scene_id (from gl_get_public)
-- and part/line_index/storage_path (from gl_get_public_takes)
-- and never displays, stores, or uses the production code.
create or replace function public.gl_get_public(p_token text)
  returns setof public.gl_productions
  language sql security definer set search_path = public stable as $$
  select * from public.gl_productions p
  where p.is_public and p.public_token is not null and p.public_token = p_token;
$$;
create or replace function public.gl_get_public_takes(p_token text)
  returns setof public.gl_takes
  language sql security definer set search_path = public stable as $$
  select t.* from public.gl_takes t
  join public.gl_productions p on p.code = t.production_code
  where p.is_public and p.public_token is not null and p.public_token = p_token
  order by t.line_index asc;
$$;
grant execute on function public.gl_get_production(text)    to anon;
grant execute on function public.gl_get_takes(text)          to anon;
grant execute on function public.gl_get_cues(text)           to anon;
grant execute on function public.gl_get_public(text)         to anon;
grant execute on function public.gl_get_public_takes(text)   to anon;

-- Private storage bucket for the audio files. Since F2, new
-- uploads live at <random-uuid>/<part>-<line index>.<ext> — a
-- bucket listing reveals nothing about any production. Older
-- takes filed under their production code keep working: the exact
-- path is stored on each gl_takes row.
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

-- ================================================================
-- POLICY DROPS — applied by Genie AFTER the F2 client shipped
-- and was verified live (the F2 pass itself must NOT run these:
-- the site has to be proven working via rpc while SELECT is
-- still open). Dropping the three anon read policies closes
-- direct REST enumeration of production codes, takes, and cues;
-- all legitimate reads flow through the functions above.
--   drop policy if exists "gl prod anon read"  on public.gl_productions;
--   drop policy if exists "gl takes anon read" on public.gl_takes;
--   drop policy if exists "gl cues anon read"  on public.gl_cues;
-- ================================================================
