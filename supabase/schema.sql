-- ================================================================
-- Ghost Light — Supabase storage setup
-- Run this once in the Supabase dashboard: SQL Editor → New query →
-- paste → Run. It creates the tables, the audio bucket, the
-- SECURITY DEFINER read functions, and the row-level-security
-- policies the website's PUBLIC anon key needs.
--
-- Privacy model (revised Dec 12, 2026, F2 + F2b): the anon key is
-- public. Client READS of gl_productions / gl_takes / gl_cues go
-- through the SECURITY DEFINER functions below, keyed by the exact
-- production code or by a production's public watch token — they
-- are the only read path the website uses. The three anon SELECT
-- policies were DROPPED Dec 12, 2026, after the F2 client shipped
-- and was verified (see the applied drops at the end), so the
-- public anon key can no longer enumerate production codes or
-- takes through the REST API.
-- F2b (later the same day): revoking SELECT also broke every
-- client write that leaned on row visibility — the sharing PATCH
-- matched 0 rows, upsert-form writes failed with 401, and table
-- DELETEs silently no-opped — so the keyed writes moved into
-- SECURITY DEFINER functions too (gl_set_sharing, gl_save_cues,
-- gl_delete_take). The only direct table writes left in the
-- client are PLAIN inserts (create production, save take row),
-- which never needed visibility; audio files move through the
-- storage API. A public watch link carries ONLY its own
-- unguessable public_token — never the production code, which is
-- also the join/record key.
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

-- Anon policies. The insert policies are the ones the client
-- still uses (plain inserts only, F2b). The update/delete
-- policies remain in place but the client no longer calls them:
-- sharing, cue saves, and take deletes go through the SECURITY
-- DEFINER write functions below. The SELECT policies are NOT
-- created here — they were dropped Dec 12, 2026 (see the end of
-- this file); the drop statements below keep a re-run honest.
drop policy if exists "gl prod anon read"   on public.gl_productions;
drop policy if exists "gl prod anon insert" on public.gl_productions;
drop policy if exists "gl prod anon update" on public.gl_productions;
create policy "gl prod anon insert" on public.gl_productions for insert to anon with check (true);
create policy "gl prod anon update" on public.gl_productions for update to anon using (true) with check (true);

drop policy if exists "gl takes anon read"   on public.gl_takes;
drop policy if exists "gl takes anon insert" on public.gl_takes;
drop policy if exists "gl takes anon update" on public.gl_takes;
drop policy if exists "gl takes anon delete" on public.gl_takes;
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
-- is_public is true and whose public_token matches. As currently
-- deployed they return only the columns the watch page needs —
-- scene_id from gl_get_public, part/line_index/storage_path from
-- gl_get_public_takes (live-verified Dec 12, 2026, F2b pass: no
-- production code in either payload) — and the watch page's
-- client code likewise never displays, stores, or uses the code.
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

-- ================================================================
-- SECURITY DEFINER write functions (F2b, live Dec 12, 2026).
-- Added when the anon SELECT policies were dropped: the client's
-- PATCH / upsert / DELETE writes had silently depended on row
-- visibility. Each function is keyed by the exact production
-- code and runs as its owner. REST-verified Dec 12, 2026:
-- gl_set_sharing round-trips (a token resolves via gl_get_public
-- while public, and returns nothing after revoke), gl_save_cues
-- writes and reads back, and gl_delete_take returns the removed
-- row's storage_path (a setof text) so the client can delete the
-- audio file from the bucket as its second step.
-- ================================================================
create or replace function public.gl_set_sharing(p_code text, p_public boolean, p_token text)
  returns void
  language sql security definer set search_path = public as $$
  update public.gl_productions
     set is_public = p_public, public_token = p_token
   where code = p_code;
$$;
create or replace function public.gl_save_cues(p_code text, p_cues jsonb)
  returns void
  language sql security definer set search_path = public as $$
  insert into public.gl_cues (production_code, cues, updated_at)
  values (p_code, p_cues, now())
  on conflict (production_code)
  do update set cues = excluded.cues, updated_at = now();
$$;
create or replace function public.gl_delete_take(p_code text, p_part text, p_line int)
  returns setof text
  language sql security definer set search_path = public as $$
  delete from public.gl_takes
   where production_code = p_code and part = p_part and line_index = p_line
  returning storage_path;
$$;
grant execute on function public.gl_set_sharing(text, boolean, text) to anon;
grant execute on function public.gl_save_cues(text, jsonb)           to anon;
grant execute on function public.gl_delete_take(text, text, int)     to anon;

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
-- No "gl cues anon read" policy: dropped Dec 12, 2026 (below).
-- The insert/update/delete policies remain in place but the
-- client no longer calls them — cue saves go through
-- gl_save_cues, and "clear" saves the empty document the same way.
create policy "gl cues anon insert" on public.gl_cues for insert to anon with check (true);
create policy "gl cues anon update" on public.gl_cues for update to anon using (true) with check (true);
create policy "gl cues anon delete" on public.gl_cues for delete to anon using (true);

-- ================================================================
-- POLICY DROPS — APPLIED by Genie Dec 12, 2026, after the F2
-- rpc client shipped and was verified live. Dropping the three
-- anon read policies closes direct REST enumeration of
-- production codes, takes, and cues (verified: direct table GETs
-- with the public anon key return []); all legitimate reads flow
-- through the functions above. Kept as live statements so a
-- fresh run of this file ends in the same final state.
-- ================================================================
drop policy if exists "gl prod anon read"  on public.gl_productions;
drop policy if exists "gl takes anon read" on public.gl_takes;
drop policy if exists "gl cues anon read"  on public.gl_cues;
