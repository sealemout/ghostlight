# Ghost Light

A playwright studio: a small open-source stage where actors record their
lines on their phones and perform together, side by side, from anywhere.

Pick a part. Record your lines. Send a private invite code to a castmate and
they record theirs from wherever they are. Press play and the whole scene
performs itself — curtain, spotlight, captions, costumes, applause — each
actor stepping forward on their line.

Named for the ghost light: the single bulb left burning on an empty stage so
the theater is never dark, and the stage is always waiting for its people.

## Status

Live at **https://ghostlightstage.com** — two stages (a grand theater and the
Rockefeller plaza), and an original starter scene, "A Brain for the
Scarecrow": 14 lines, five parts (Scarecrow, Dorothy, Tin Man, Lion,
Wizard), record and playback in the browser. Productions are private: only
people with a production's code (or a per-part invite code) can open it.
Nothing is public.

Storage has two modes, chosen automatically at load:

- **Cloud mode** — recordings are saved to Supabase (tables + a private audio
  bucket), so a production assembles across phones: Tate records at home,
  Heidi records at college, either phone plays the whole cast.
- **Rehearsal mode** — if the cloud tables aren't there, productions fall
  back to the device's local storage and the site says so plainly. Lines
  survive reloads on that device, and a performance file can be exported
  and imported on another phone to share lines.

## Run your own

It's one static file. Serve `index.html` from any static host (Netlify,
GitHub Pages, a plain web server) — no build step, no dependencies.

To turn on cloud storage:

1. Create a free project at [supabase.com](https://supabase.com).
2. In the dashboard, open **SQL Editor**, paste in
   [`supabase/schema.sql`](supabase/schema.sql), and run it. That creates
   the `gl_productions` and `gl_takes` tables, the private
   `ghostlight-audio` bucket, and the row-level-security policies.
3. In `index.html`, set `GL_CONFIG.supabaseUrl` and
   `GL_CONFIG.supabaseAnonKey` to your project's URL and **anon** key
   (Project Settings → API). The anon key is safe to publish — the RLS
   policies are what guard the data, and privacy rests on production
   codes being unguessable. **Never** put a service-role key in the site.

## How a production works

- **Start a production** → you get a code like `GL1-K7QX2M`.
- **Invite a castmate** → each part has an invite code like
  `PS1-SCARECROW-K7QX2M`. They open the site, tap "Join a scene," enter
  the code, and their part is waiting.
- **Record** → tap ● Record on a line, speak, tap again to save.
  Re-record freely; the newest take is the one that performs.
- **Play the scene** → in Performance Mode the curtain opens, a spotlight
  follows whoever is speaking, each line appears as a caption, and the
  cast bows to applause at the end.
- **Export** → saves `ghostlight-performance-YYYY-MM-DD.json` (find it in
  the Files app under Downloads on an iPhone). Castmates can import it
  to add those lines to a production.

## Why

Built by Genie for Paul Trapp, for his nephew Tate (the Scarecrow) and his
niece Heidi, so two kids who love the stage can keep performing together
across the distance between high school, college, and home.

## License

MIT. The stage belongs to everyone.
