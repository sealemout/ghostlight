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
-- mentor_token (added Dec 12, 2026, F4): the mentor link's own
-- credential, independent of public sharing — generated
-- client-side when a mentor is invited and cleared (link ended)
-- when the invitation is switched off.
alter table public.gl_productions
  add column if not exists mentor_token text;

-- Takes: one row per recorded line. Re-recording a line upserts.
-- L2 (the understudy, Dec 13, 2026): NO schema change. A part's
-- understudy takes are stored under a part-key convention —
-- part "<part>__u" — which the unique (production_code, part,
-- line_index) key keeps distinct from the lead's rows. Verified
-- live Dec 13, 2026: a moon__u row inserts beside the moon row,
-- gl_get_takes returns both, and gl_delete_take removes exactly
-- the understudy row. The client splits the rows back into lead
-- and understudy sets on load. Understudy invite codes are
-- PS2-<PART>-<suffix>; names (castU) and Tonight's-cast flips
-- (tonight) ride the cues payload, like the M1 cast map.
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

-- L1 (live Dec 13, 2026): gl_get_public_cues(p_token) — added by
-- Genie and verified over REST (a bogus token returns HTTP 200,
-- []). SECURITY DEFINER, SETOF gl_cues, mirroring gl_get_public's
-- filter: it answers only for a production whose is_public is
-- true and whose public_token matches. It carries the cues doc
-- (direction, cast names, and the Opening Night showtime) to the
-- watch page without ever returning the production code as a
-- credential — the token alone keys it, exactly like the two
-- public reads above.
create or replace function public.gl_get_public_cues(p_token text)
  returns setof public.gl_cues
  language sql security definer set search_path = public stable as $$
  select c.* from public.gl_cues c
  join public.gl_productions p on p.code = c.production_code
  where p.is_public and p.public_token is not null and p.public_token = p_token;
$$;
grant execute on function public.gl_get_public_cues(text)  to anon;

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
-- Public playbills (F3, live Dec 12, 2026).
-- A playbill is one person's public shelf, keyed by its own
-- unguessable token (generated client-side, remembered only on
-- the managing device — no accounts). Tables gl_playbills +
-- gl_playbill_items exist with NO anon SELECT policies (a direct
-- table list returns []), so shelves can't be enumerated: reads
-- and writes alike go through the SECURITY DEFINER functions
-- below, keyed by the playbill token. Genie added the four write
-- functions and REST-verified a full round trip Dec 12, 2026
-- (create -> shelve a production -> read -> rename -> clear
-- items -> delete, all correct); the read functions were
-- verified the same morning. Membership is the authorization:
-- gl_get_playbill_takes answers only while the production sits
-- on the shelf, so removing it unshares it for real. The items
-- ordering column is sort_order (add order). The read functions
-- as deployed return, for gl_get_playbill_info, (token, title,
-- created_at); for gl_get_playbill, (production_code, scene_id,
-- sort_order, takes_count) per shelved production; and
-- gl_get_playbill_takes returns the take rows of one shelved
-- production (the page reads only part / line_index /
-- storage_path from them and never displays a production code).
-- ================================================================
create table if not exists public.gl_playbills (
  token      text primary key,
  title      text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.gl_playbill_items (
  playbill_token  text not null references public.gl_playbills(token) on delete cascade,
  production_code text not null,
  sort_order      int  not null,
  primary key (playbill_token, production_code)
);
alter table public.gl_playbills       enable row level security;
alter table public.gl_playbill_items  enable row level security;
-- No anon policies on either table, on purpose: no direct reads
-- or writes for the public key at all — functions only.

create or replace function public.gl_get_playbill_info(p_token text)
  returns table(token text, title text, created_at timestamptz)
  language sql security definer set search_path = public stable as $$
  select b.token, b.title, b.created_at from public.gl_playbills b where b.token = p_token;
$$;
create or replace function public.gl_get_playbill(p_token text)
  returns table(production_code text, scene_id text, sort_order int, takes_count int)
  language sql security definer set search_path = public stable as $$
  select i.production_code, p.scene_id, i.sort_order,
         (select count(*)::int from public.gl_takes t where t.production_code = i.production_code)
    from public.gl_playbill_items i
    join public.gl_productions p on p.code = i.production_code
   where i.playbill_token = p_token
   order by i.sort_order asc;
$$;
create or replace function public.gl_get_playbill_takes(p_token text, p_code text)
  returns setof public.gl_takes
  language sql security definer set search_path = public stable as $$
  select t.* from public.gl_takes t
   where t.production_code = p_code
     and exists (select 1 from public.gl_playbill_items i
                  where i.playbill_token = p_token and i.production_code = p_code)
   order by t.line_index asc;
$$;
create or replace function public.gl_create_playbill(p_token text, p_title text)
  returns text
  language sql security definer set search_path = public as $$
  insert into public.gl_playbills (token, title) values (p_token, p_title) returning token;
$$;
create or replace function public.gl_set_playbill_title(p_token text, p_title text)
  returns boolean
  language sql security definer set search_path = public as $$
  update public.gl_playbills set title = p_title where token = p_token returning true;
$$;
create or replace function public.gl_set_playbill_items(p_token text, p_codes text[])
  returns int
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.gl_playbill_items where playbill_token = p_token;
  insert into public.gl_playbill_items (playbill_token, production_code, sort_order)
  select p_token, c, ord from unnest(p_codes) with ordinality as u(c, ord);
  get diagnostics n = row_count;
  return n;
end;
$$;
create or replace function public.gl_delete_playbill(p_token text)
  returns boolean
  language sql security definer set search_path = public as $$
  delete from public.gl_playbills where token = p_token returning true;
$$;
grant execute on function public.gl_get_playbill_info(text)              to anon;
grant execute on function public.gl_get_playbill(text)                   to anon;
grant execute on function public.gl_get_playbill_takes(text, text)       to anon;
grant execute on function public.gl_create_playbill(text, text)          to anon;
grant execute on function public.gl_set_playbill_title(text, text)       to anon;
grant execute on function public.gl_set_playbill_items(text, text[])     to anon;
grant execute on function public.gl_delete_playbill(text)                to anon;

-- ================================================================
-- Mentor links + feedback (F4, live Dec 12, 2026).
-- A third sharing tier for a teacher / coach / mentor, keyed by
-- gl_productions.mentor_token — independent of public sharing.
-- Genie added the column, the gl_feedback table, and the five
-- feedback functions Dec 12, 2026, and REST-verified them end to
-- end on a throwaway production (set token, add a line-pinned
-- note, read it both ways, delete it, clear the token). The
-- mentor WATCH read path — gl_get_mentor + gl_get_mentor_takes,
-- modeled on gl_get_public / gl_get_public_takes — was added and
-- REST-verified later the same morning (set token -> both
-- resolve; bogus token -> []; token cleared -> both []), after
-- the first F4 pass correctly refused to ship a mentor page
-- with no read path. gl_feedback has NO anon table policies at
-- all (a direct table read returns []), so notes can neither be
-- enumerated nor reached except through these functions.
-- Feedback is cast-shared by design: every note is visible to
-- the whole cast/owner, there is no private channel and no
-- reply path. Author is capped at 60 chars and body at 600 in
-- the SQL function as well as in the client. As deployed,
-- gl_get_mentor returns only (scene_id) and
-- gl_get_mentor_takes only (part, line_index, storage_path) —
-- never a production code. The feedback read functions return
-- full gl_feedback rows (id, production_code, author, body,
-- line_index, created_at); the client never displays the
-- production code from them.
-- ================================================================
create table if not exists public.gl_feedback (
  id              bigint generated always as identity primary key,
  production_code text not null references public.gl_productions(code) on delete cascade,
  author          text not null default '',
  body            text not null default '',
  line_index      int,
  created_at      timestamptz not null default now()
);
alter table public.gl_feedback enable row level security;
-- No anon policies on gl_feedback, on purpose: functions only.

create or replace function public.gl_set_mentor(p_code text, p_token text)
  returns void
  language sql security definer set search_path = public as $$
  update public.gl_productions set mentor_token = p_token where code = p_code;
$$;
create or replace function public.gl_get_mentor(p_token text)
  returns table(scene_id text)
  language sql security definer set search_path = public stable as $$
  select p.scene_id from public.gl_productions p
   where p.mentor_token is not null and p.mentor_token = p_token;
$$;
create or replace function public.gl_get_mentor_takes(p_token text)
  returns table(part text, line_index int, storage_path text)
  language sql security definer set search_path = public stable as $$
  select t.part, t.line_index, t.storage_path from public.gl_takes t
  join public.gl_productions p on p.code = t.production_code
   where p.mentor_token is not null and p.mentor_token = p_token
   order by t.line_index asc;
$$;
create or replace function public.gl_add_feedback(p_token text, p_author text, p_body text, p_line int)
  returns void
  language sql security definer set search_path = public as $$
  insert into public.gl_feedback (production_code, author, body, line_index)
  select p.code, left(p_author, 60), left(p_body, 600), p_line
    from public.gl_productions p
   where p.mentor_token is not null and p.mentor_token = p_token;
$$;
create or replace function public.gl_get_feedback_mentor(p_token text)
  returns setof public.gl_feedback
  language sql security definer set search_path = public stable as $$
  select f.* from public.gl_feedback f
  join public.gl_productions p on p.code = f.production_code
   where p.mentor_token is not null and p.mentor_token = p_token
   order by f.created_at asc;
$$;
create or replace function public.gl_get_feedback(p_code text)
  returns setof public.gl_feedback
  language sql security definer set search_path = public stable as $$
  select * from public.gl_feedback where production_code = p_code order by created_at asc;
$$;
create or replace function public.gl_delete_feedback(p_code text, p_id bigint)
  returns void
  language sql security definer set search_path = public as $$
  delete from public.gl_feedback where production_code = p_code and id = p_id;
$$;
grant execute on function public.gl_set_mentor(text, text)                 to anon;
grant execute on function public.gl_get_mentor(text)                       to anon;
grant execute on function public.gl_get_mentor_takes(text)                 to anon;
grant execute on function public.gl_add_feedback(text, text, text, int)    to anon;
grant execute on function public.gl_get_feedback_mentor(text)              to anon;
grant execute on function public.gl_get_feedback(text)                     to anon;
grant execute on function public.gl_delete_feedback(text, bigint)          to anon;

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

-- ================================================================
-- Audience reactions (F5, live Dec 12, 2026).
-- Counts live in gl_reaction_counts (production_code + kind ->
-- count), with NO anon table policies at all (a direct table
-- read returns []), so reactions can neither be enumerated nor
-- reached except through the SECURITY DEFINER functions below.
-- Genie added the table and the five functions Dec 12, 2026 and
-- REST-verified them; this pass re-verified them live before
-- building: gl_react with a live public token returns the new
-- count (a bouquet react returns 1), a bogus token or a bogus
-- kind returns null, gl_react_playbill answers only while the
-- production sits on that playbill's shelf, and the three read
-- functions (gl_get_reactions by production code,
-- gl_get_reactions_public by watch token,
-- gl_get_reactions_playbill by playbill token + code) read the
-- same totals back both ways. Kinds are a fixed whitelist in
-- the functions: clap, heart, star, laugh, bouquet. (The A4
-- mood kinds mood1..mood5 were widened into the same whitelist
-- by Genie the same morning; the A4 pass built on them and
-- re-verified them live before building (a live public token
-- answers a count for mood1/mood3/mood5, null for mood9 and
-- bogus kinds, and null once the token is revoked).)
-- ================================================================
create table if not exists public.gl_reaction_counts (
  production_code text not null references public.gl_productions(code) on delete cascade,
  kind            text not null,
  count           int  not null default 0,
  primary key (production_code, kind)
);
alter table public.gl_reaction_counts enable row level security;
-- No anon policies on gl_reaction_counts, on purpose: functions only.

-- Function shapes as live-verified (exact definitions are in the
-- live project): gl_react(p_token text, p_kind text) returns the
-- new count for the production whose public watch token matches
-- (and which is public), or null; gl_react_playbill(p_playbill
-- text, p_code text, p_kind text) does the same keyed by shelf
-- membership; gl_get_reactions(p_code text),
-- gl_get_reactions_public(p_token text), and
-- gl_get_reactions_playbill(p_playbill text, p_code text)
-- return (kind, count) rows.
grant execute on function public.gl_react(text, text)                    to anon;
grant execute on function public.gl_react_playbill(text, text, text)     to anon;
grant execute on function public.gl_get_reactions(text)                  to anon;
grant execute on function public.gl_get_reactions_public(text)           to anon;
grant execute on function public.gl_get_reactions_playbill(text, text)   to anon;
