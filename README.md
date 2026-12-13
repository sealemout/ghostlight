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

Live at **https://ghostlightstage.com** — eleven original scenes, six
stages, a 3D Grand Entrance, and a Deep stage view for performances,
with record and playback in the browser.
Productions are private by default: only people with a production's
code (or a per-part invite code) can open it.

**The scenes** (each production is tied to one scene):

- **"A Brain for the Scarecrow"** (Act I) — on the road to the Emerald
  City, a hopeful scarecrow joins the journey. Five parts (Scarecrow,
  Dorothy, Tin Man, Lion, Wizard), 14 lines.
- **"The Wizard's Gifts"** (Act II) — the Wizard keeps his promises: a
  diploma, a heart, a medal, and a surprise about all three. The same
  five friends, 14 lines.
- **"The Road Home"** (Act III) — the road home: a gate that was never
  really locked, a shadow the size of a house, a small rescue in a
  ditch, and a goodbye. The same five friends, 14 lines.
- **"The Chef's Big Night"** — an original kitchen farce: a pompous
  chef, a lobster who refuses to be dinner, a waiter, a feared critic,
  and a cat who causes the final chaos. Five parts, 14 lines.
- **"The Moon and the Sun"** — a gentle two-hander (with one small
  star): two old friends trade keeping the sky, argue about the night
  shift, and meet in the middle at dusk. Three parts (the Moon, the
  Sun, the Star), 12 lines.
- **"The Owl in the Chimney"** — a **choose-your-own-adventure**: an
  owl is roosting in a chimney and a roof rat (a neighbor, not a
  villain) is looking for shelter. The script is built from segments
  with three choice points; at each one the performance pauses and
  the room (or the watch-page audience) picks from big friendly
  buttons, and the play continues down that branch. The cast records
  every segment, so both branches always exist; afterwards the house
  offers **"see the other way"** — a replay from the last choice down
  the other road. Two endings: *The Wild Sky* and *The Quiet Sky*
  (the sad one, told gently, always with a rewind invitation —
  sealing frees everyone; poison empties the sky). Five parts (the
  Owl, the Rat, the Kid, the Grown-up, the Builder), 24 lines across
  every path. Exported performance files carry the branch structure,
  and older v1/v2 files import exactly as before; linear scenes play
  exactly as they always have.
- **"The Lighthouse Keeper's Daughter"** — a seaside one act: on a
  wild night, a keeper and his daughter keep the light turning while
  the Fog itself tries to cover it, a gull supervises the
  sandwiches, and a lost sailor follows the beam home. Five parts
  (the Keeper, the Daughter, the Gull, the Sailor, the Fog),
  13 lines.
- **"The Substitute Teacher"** — a school comedy: a substitute
  arrives to a lesson plan that is just a drawing of a potato, a
  class clown with three prepared jokes, a Principal investigating
  the laughter with a serious face, and the Classroom Plant, who
  has been in the corner eleven years and has seen things. Four
  parts, 14 lines.
- **"Dessert!"** — the sequel to *The Chef's Big Night*: the Lobster
  returns, not as dinner but as a guest of honor with his own spoon,
  the evening's soufflé must not fall, and the Cat holds the floor
  still by sitting on it. The same five parts, 13 lines.
- **"The Zoo After Dark"** — an ensemble farce: the zookeeper has
  the night off, so the Owl (Manager) runs the zoo with a visor and
  a clipboard, the Elephant gives away every ticket, the Penguin's
  snack stand serves only fish, and a little lost Firefly needs
  guiding home before the gates open at dawn. Five parts (the Owl
  (Manager), the Elephant, the Penguin, the Firefly, the
  Zookeeper), 14 lines.
- **"The Snow Globe"** — a quiet two-hander for the season: a
  Skater and a Snowman who live inside a snow globe wonder about
  the giant, warm world outside the glass; then somebody shakes
  the globe, the snow flies, and they decide home is wherever
  the dance is. The Shaker — a giant, kindly presence heard
  from outside the glass — has no figure, only a voice. Three
  parts (the Skater, the Snowman, the Shaker), 12 lines.

**Tonight's program & the playbill** — the landing page presents the
scenes as poster cards (an act label, the part and line counts, and
one line of flavor each), and the program lists all eleven scenes the
same way. Every production also gets a **printable playbill**: one
keepsake page with the scene, the whole cast of parts and how much
of each part is recorded, the stage it plays on, the date, and the
production code — print it or save it as a PDF from the "Your
playbill" card in any production.

**Your playbill — the library** — the landing page keeps a shelf of
every production *this device* has started or joined: the scene, the
date, and how many lines are recorded, remembered in the device's
local storage (nothing about the shelf leaves the device). Each
poster on the shelf has two doors back in: **Watch**, which opens
the production and goes straight to the performance, and **Open**,
which returns to rehearsing it.

**The lobby** — the bare domain opens on a small lobby, once per
device: the Ghost Light marquee, two warm lines about the bulb that
stays burning so the theater is never dark, and one door — **Enter
the studio**. After that first entry the domain opens the studio
directly, and every invited link (`/watch/<token>`,
`/playbill/<token>`, `/mentor/<token>`), any link carrying a
destination, and a device with a production already under way all
walk straight past the lobby to their own page. The lobby is a
door, never a directory: no production codes, no lists of shows,
nothing private on it, and the maker's name nowhere on it.

**Imported performances — from performance files** — beside the
library, an **Add a performance file** button shelves the keepsake
files a production exports (`ghostlight-performance-*.json`, v1 and
v2 alike; v2 files also bring their direction and cast names).
Each imported play gets a poster — the title, the stage when the
file knows it, the date, a **Starring** line from the file's cast
names, and a plain badge, *From a file · on this phone* — and
**▶ Play** performs it read-only with the full treatment (curtain,
house hush, Bravo), no production code involved. Several files of
the same play group under one poster: its **Versions** list shows
each saved night (date, starring line, lines recorded), every
version plays, and importing a second file never overwrites the
first. Storage is this device only — the shelf list is local
storage metadata and the performances themselves live in the
browser's IndexedDB; nothing is uploaded. A file that isn't a
Ghost Light performance, names an unknown play, holds no playable
lines, or is too large for the phone is refused kindly, with
nothing half-added. (Exports now also record the stage, so new
files know where they played.)

**Public playbills** — from the library, a grown-up can create one
public playbill per device: title it, shelve productions with each
poster's **Add to my playbill** button (the shelf keeps add order),
and send out the single link, `/playbill/<token>`. The public page
shows the shelved productions as posters — the scene, the date, a
Starring line when the cast is named, and how many lines are
recorded — and tapping one plays it read-only. Shelf membership
*is* the authorization: playback runs through the
`gl_get_playbill_takes` function keyed by the playbill token, so
removing a production from the shelf unshares it through that link
for real (its own per-production watch link, if it has one, is a
separate door). The playbill's token is remembered only on the
managing device — no accounts — and the public page never displays
a production code. The wording stays plain: anyone with the
playbill link can watch everything on the shelf. All playbill
reads and writes go through SECURITY DEFINER rpc functions (see
`supabase/schema.sql`); the playbill tables have no direct
anonymous access at all, so shelves can't be enumerated.

**Names in lights** — every part in a production can carry a
"Played by" name, typed once on its cast card and saved with the
production (inside the same cues payload as the director's
blocking — no extra storage). The names update everything live
as you type: a bulb-lit marquee over the stage shows the scene
title and the **Starring** line (with a stage-styled banner on
the other stages), the 3D entrance marquee gains the title and
starring line when the entrance is launched from a production,
every performance opens with a title card ("Ghost Light
presents… Starring…") and rolls credits pairing each part with
its actor as the cast bows, the printed playbill lists the cast
with their real names, and library posters carry a Starring line
when names exist. Leave a name blank and the part name stands in
its place, exactly as before.

**The understudy** — every part can hold two full recordings: the
lead's and the understudy's, side by side, neither overwriting the
other. The understudy gets their own invite code (`PS2-…`, beside
the lead's `PS1-…` on the part's cast card), rehearses the whole
part like any cast member, and is credited under the lead in the
program, on the marquee, and in the bow credits ("Scarecrow:
<lead>. Understudy: <name>."). When a part's lead recording is
complete, its card offers the understudy spot warmly — a part is
never "taken." A **Tonight's cast** card flips any part between
lead and understudy for that showing (understudy night is a real
tradition), and opening a production with an understudy code
plays that understudy's own cut on that phone — their recording
in the part, throughout the show. Storage needs no new schema:
understudy takes live in the same takes table under a part-key
convention (`<part>__u`), split back into lead and understudy
sets when a production loads.

**Opening Night** — a production can be given a showtime (stored
in its cues, like everything else about the direction). The
per-part invite codes double as role sign-ups: opening one before
showtime greets the cast member with “You are invited to play
<Part> — Opening Night, <when>”, and claiming the part is just
recording it. At showtime the production's public watch link —
and its playbill shelf link — becomes the auditorium: visitors
land in a lobby with the cast's names in lights, and at the
curtain moment the recorded performance starts on every device
at once; latecomers join at the room's own place in the show
(their playback seeks to the line the room has reached, timed
from the wall clock and each take's real length — a branching
story, which pauses for the room's choices, always starts at
the top together). Reactions are polled while the room is open,
so applause, bouquets, the applause-o-meter, and the mood of
the room arrive live in every seat and on the cast's own
Audience card. The recorded performance IS the show — a cast
member who can't attend still performs, and nobody's absence
cancels the night. Audience by invitation link only; no live
microphones, no live voices; reactions are the audience's only
channel. The watch page reads the showtime through a token-keyed
`gl_get_public_cues` read, so the production code never travels.


**The call sheet** — every production keeps a stage manager's
clipboard: one row per part showing only what the board truly
knows — the part, its "Played by" name when one is in lights, its
invite code, and how many of its lines are recorded (the column
is labeled **Lines recorded**, counted from the real takes). A
part with nothing recorded yet reads **still open**; the board
never speaks for anyone beyond the take count. The stage manager
can also pin a **Lines by** date — a plain date field saved with
the production (inside the same cues payload — no extra storage).
The date is shown on the call sheet for the company to see and
never sent anywhere: Ghost Light doesn't send reminders.

**Rehearsal playback** — beside the Play button, a **Hear** toggle
chooses who a run-through listens to: **Full cast** (everyone, as
recorded), **Solo** (only one part is heard), or **Duet** (that
part plus one chosen partner). It is a rehearsal tool, not a
remix: a silenced line still plays for its take's full duration —
as silence — so the scene's rhythm and cue timing survive, and
its caption still shows, because that caption is the cue the
chosen part is listening for. The part to hear defaults to the
part this device has recorded most, and both it and the Duet
partner are changeable right in the toggle; the choice is
remembered on the device. Audiences on the read-only watch,
playbill, and mentor pages always hear the full cast.

**Director's notes** — the director can leave text notes of
their own: one for the whole scene and one per line ("try this
softer," "pause before the last word"), written in the
**🎬 Direct your show** editor and shown in the script right
beside each line's ● Record button, so the direction sits next
to the work. Notes are plain text, capped at 200 characters
apiece, and saved with the production inside the same cues
payload as the blocking — no extra storage. They are labeled
**Director's note** everywhere and are the cast's own; a
mentor's notes live in their separate **Notes from your
mentor** card and are a different thing.

**The sync badge** — every production states its storage
plainly, at a glance, on the production screen and on its
library poster: **☁ Saved with the theater** when its lines
live in the cloud for the whole cast to hear, **📱 On this
phone only** in rehearsal mode, **⏳ Saving with the
theater…** while a take is on its way, and **⚠ Not yet saved
with the theater** when a take hasn't reached the cloud. A
take that fails to save is never thrown away — it stays on
the phone, still plays there, and the badge offers a **Try
saving again** button; leaving a production with unsaved
lines asks first, so nobody loses work without understanding
why.

**Share with the world** — every production carries a sharing
switch, **off by default**, with plain wording about what public
sharing means: anyone with the public watch link — anyone at all —
can watch the performance. Flipping the switch mints the link's own
unguessable token (never the production code — that code is also
the key that lets people join and record) and the production can be
watched, read-only, at `/watch/<token>`: no recording, no joining,
and the production code never appears on the watch page. Flipping
the switch off clears the token and revokes the link at once. All
client reads of the cloud tables go through SECURITY DEFINER rpc
functions keyed by code or token — and so do the keyed writes
(flipping this switch, saving the director's cues, deleting a
take), because direct anonymous reads of the tables are switched
off entirely: the tables cannot be enumerated into other people's
productions. New recordings are filed under random-uuid folders,
so a bucket listing can't either. See `supabase/schema.sql`.

**Mentor links** — a third sharing tier, for a teacher, coach, or
trusted grown-up. The Share card's **Invite a mentor** switch mints
the mentor link's own unguessable token (never the production
code), independent of public sharing — a show can have a mentor
without being public at all. At `/mentor/<token>` the mentor
watches the performance read-only and leaves text notes for the
cast, optionally pinned to a line (author and note are capped, and
the caps are enforced in the database functions too). Inside the
production, a **Notes from your mentor** card lists the notes for
the whole cast, and the production's owner can delete a note.
The safety shape is exact and stated on both pages: every note is
visible to the whole cast — there is **no private channel** to any
cast member, and no replies or DMs. Switching the invitation off
clears the token and ends the link at once; notes already left
stay with the production. All mentor reads, the token write, and
the feedback functions are SECURITY DEFINER rpc functions (see
`supabase/schema.sql`); the feedback table has no direct anonymous
access at all, and the mentor page never sees a production code.

**Audience reactions** — viewers on a public watch page and on
playbill playback can applaud the cast: five buttons (👏 ❤️ ⭐ 😂 💐)
under the stage, with live counts. A tap is friendly, not
fortified — a soft per-device cap (99 per kind per production) and
a short cooldown — and the counts live server-side in
`gl_reaction_counts`, reached only through the keyed reaction
functions (`gl_react` by watch token, `gl_react_playbill` by shelf
membership, and the matching read functions; a bogus token or
kind is refused, and the table itself has no direct anonymous
access). Bouquets are special: at the Bravo finale they arc onto
the stage and land at the cast's feet, the pile grows with the
count, and the cast's own performance finale replays the pile
their audience has built. Inside the production, a **Your
audience** card shows the totals, and library posters carry a
small applause line when counts exist. This audience only brings
love — there are no heckle mechanics anywhere.

**The applause-o-meter** — under the stage on watch pages and
playbill playback sits a theater applause meter: audience members
tap or hold the clap and the needle climbs, it settles back down
gently when they stop, and at the Bravo finale the bouquets can
peg it into the red. It is applause, never a grade — no scores,
just friendly words for how loud the room got (Polite / Warm /
Loud / Roaring / Deafening). The cast's **Your audience** card
remembers the night's peak ("The meter hit 'Deafening' at the
bows"), and in local rehearsals the cast's own claps move the
needle too, so they can play with it before anyone is watching.

**The mood of the room** — beside the applause meter on watch
pages and playbill playback, the house shows how the show feels:
each watcher sets one face on a small dial of expressions
(😌 content → 😊 smiling → 😂 laughing → 😲 amazed → 🤩 overjoyed —
a positive-to-neutral spectrum only; no other faces exist in this
theater), and the room's face is everyone's faces averaged
together ("The room feels: …"). Mood levels ride the same reaction
functions as kinds `mood1`–`mood5`, and the cast's **Your
audience** card remembers how the room left ("The room left:
🤩 overjoyed"). The face belongs to the house — the performer's
own expressions are the Director's business.

**The Gazette rave** — after Bravo, the house critic files a
review: a framed newspaper card ("The Ghost Light Gazette")
composed entirely from that night's real facts — the play, the
cast names in lights, the stage, the audience's reaction totals
and bouquets, and the applause meter's peak — with varied
templates and a rotating critic byline, so no two nights read
alike. The critic only raves; there is no pan in the building.
The rave is saved with the production (inside the cues payload —
no schema change), waits in the **Your audience** card for the
cast to re-read, and prints on the playbill like a review
clipped to the program.

**The curtain-call keepsake** — at the Bravo moment, a
**📸 Save a photo of the cast** button appears under the stage.
It composes tonight's stage as a PNG keepsake — the backdrop,
the set designer's set, and the whole cast in part order wearing
the faces and costumes they are wearing in the finale, framed
with the show's title, the starring line, the stage, and the
date — and downloads it to the device for the family to keep,
with a preview right in the bar. The photo is composed from the
cast's own artwork (the same artwork the Deep stage prints its
paper cast from, so it is true in both views); nothing is
uploaded.

**The stages** (chosen per production from the Theater Map; pure
scenery, changeable any time): the Grand Theater, Rockefeller Plaza,
School Auditorium, Emerald City, Seaside Boardwalk, the Moonlit
Amphitheater — an outdoor stone semicircle under a night sky, the
Broadway Palace — a grand gold-and-red marquee theater on a city
night, red carpet out — the Cozy Living Room, the
playing-at-home stage with a rug, a sofa, a bookshelf, and a lamp
glowing warm — and Lighthouse Point, a rocky point at night
where the lighthouse beam sweeps slowly past, made for the
keeper's daughter. The scenery
is alive, quietly: the plaza tree twinkles in drifting snow, seaside
waves roll under a gull that crosses now and then, Emerald City
shimmers, the school stars sway on their strings, the Grand
Theater's chandelier glows warm, fireflies drift over the
amphitheater's stone steps, the Palace marquee bulbs twinkle over
the street, the living-room lamp breathes its glow, and the
lighthouse beam sweeps slowly past the point — all of it still for
reduced-motion audiences.

**The Grand Entrance** — an optional showpiece opener for Performance
Mode: a camera glide over the plaza, past the tree, toward a marquee
reading GHOST LIGHT, through the doors, settling into the audience as
the curtain opens — then the normal playback takes over. It's skippable
with a tap, and if WebGL or the 3D library can't load, the performance
simply starts without it. The 3D lives in `entrance3d.js`, loaded only
when the entrance is tapped or a performance starts in Deep view.

**The Deep stage (paper cast)** — a "Stage view: Flat stage /
Deep stage" toggle beside the Performance Mode switch (remembered
per device; Flat is the default). Rehearsing and recording always
happen on the Flat stage; in Deep view, pressing Play performs the
scene inside a 3D theater instead — and the cast is the very same
cast: the low-poly 3D figures are retired, and each part's own 2D
SVG artwork is stood up on a paper plane in the sets, a paper
theater with soft shadows at the actors' feet and the paper
turning to face the audience as the camera moves. The faces Tate
meets in the Deep stage are the faces he rehearsed with on the
Flat one — one cast, two stages, and new scenes now need only
their 2D figures. The spotlight follows whoever is speaking while
the rest of the cast dims, the same captions appear as an overlay,
the same curtain ceremony runs when Performance Mode is on, and
the bow-and-Bravo finale closes the show. Director gestures,
blocking and cues drive the paper figures in both views. A
"⇤ Flat stage" button switches back mid-performance without
stopping the show, and Stop works exactly as on Flat. If the
Grand Entrance is used while Deep view is selected, the glide
ends inside the Deep stage and the performance plays on in the
same theater. And if WebGL or the 3D library can't load, the
performance simply plays on the Flat stage with a friendly note —
the Play button never goes dead. The toggle works
mid-performance in both directions: flip to Deep while the show
is running and the theater opens on the exact line being spoken;
flip back and the Flat stage carries on. An **Audience sway**
toggle in the stage bar (off by default, remembered per device)
adds a very slow, gentle lean to the Deep camera while a
performance plays — like sitting in a seat and leaning — layered
over the director's framing; it is still for reduced-motion
audiences, and turning it off settles the camera straight back.
Under the hood,
`GhostLightStage3D` (proscenium, curtains, spotlight rig, paper
figures, speaking/bow beats) is driven by the very same playback
engine as the Flat stage.

**The sound** — everything is synthesized in the browser, with no
audio files: a warm applause that swells and settles over a faint
room wash as the cast bows, a soft curtain whoosh as the
Performance Mode curtain opens, and a gentle page-turn swish each
time a caption changes (the caption itself settles in like a page,
on the 2D stage and over the 3D one). Before the show, the house
itself is alive: in Performance Mode (and on shared watch pages) a
soft audience murmur, with the occasional program rustle, sounds
under the dimming lights — then hushes to silence as the curtain
opens, because the audience settling is part of the show. A
**House sounds** toggle in the stage bar turns the room off (the
choice is remembered on the device). Volumes stay modest, and the
page-turn is still for reduced-motion audiences.

**The director's camera** — the 3D view doesn't sit in one fixed
seat. Its camera works the show: it eases to whoever is speaking
(so nobody ever delivers a line from off-screen, even on a tall
portrait phone), widens to a two-shot when the next speaker stands
close enough to share the frame, starts drifting toward the next
speaker as the current line runs out, and pulls back to the whole
company for the curtain call. The cast also re-spaces itself for
the screen — compressed on a portrait phone, spread out in
landscape, adjusted live if the phone rotates mid-show — and the
2D cast row is a flexible line that fits any stage width by
construction. A **⛶ Full screen** button on the stage bar and in
the Deep view grows the stage to the whole screen (the standard
Fullscreen API where offered, a fill-the-window mode where it
isn't, as on iPhone Safari) without ever pausing the performance.

**Direct your show** — every production can be directed. The cast
starts with house blocking: a fitting gesture for whoever is
speaking (a point for a question, a hop for an exclamation…) and a
gentle idle sway for everyone resting. The **🎬 Direct your show**
editor lets anyone in the production restage it, line by line:
pick a line, tap a character, give them a gesture (wave, hop,
spin, bow, point, shake, curtsy, tiptoe, gasp, shiver — or
stillness), pick the face they make
on that line (smile, wow, sleepy, brave, or proud — the warm
smile is the house face when no face is picked), or nudge them
left, right, forward, or back. The **🧳 Wardrobe trunk** dresses
the cast from sixteen flat paper pieces — chef's hat, crown,
wizard hat, pirate hat, flower crown, halo, glasses, bow tie,
cape, scarf, medal, star wand, moon pendant, sun pendant,
headphones, and mustache: tap a piece, then tap a character (or
drag the piece onto them on a desktop) to set their base costume
for the whole show, and use the per-line costume palette to bring
a piece on — or take one off — at a chosen line ("at line 7, the
crown comes off"). Costumes play on the Flat and Deep stages
alike and save with the production's cues like the rest of the
direction; a dressed part keeps its signature piece in the
printed playbill ("· wearing the Crown"), and "Back to bare
stage clothes" undresses one part at a time. The **🎨 Set
designer** dresses the stage itself: a shelf of fourteen flat
paper props (pine tree, round tree, moon, star cluster, cloud,
sun, rainbow, house, picket fence, snow pile, waves, city
skyline, castle tower, footlight row) placed by drag on a desktop
or tap-tap on a phone — never a drag on a phone, so scrolling
stays safe. Props scale and flip, always stand behind the cast,
and are saved per production in the same cues payload (the set
map plus set cues: a placed piece can rise or vanish at a chosen
line — "the moon rises at line 9" — and holds from that line on).
"Strike the set" clears a scene's set. A **🎲 Mix the set**
button clicks through ready-made sets built from the same props
— Forest, Night Sky, Snow Day, By the Sea, Town, and back to
Empty — each one a starting point that stays fully editable
piece by piece afterward: a selected piece wears a gold ring,
and the panel's standing hint reads "Tap a piece to pick it up,
tap where it goes." Sets render on the Flat
and Deep stages and in every playback that carries the
production's cues, and the printed playbill lists the set with a
"Sets by …" credit drawn from the cast's names in lights (blank
when nobody is named — no name is invented). Direction can also be
placed by hand: the Director's timeline strip shows every line,
and a gesture or face chip can be dragged onto a line (or tapped
to pick it up, then put down with a tap on the line) — it lands
on the picked character on that line, writing the very same cues
the buttons set. Directions play on both the Flat and Deep
stages, save with the production (the `gl_cues` table in cloud
mode, local storage otherwise), travel inside exported
performance files, and can be reset to the house defaults at any
time.

Storage has two modes, chosen automatically at load:

- **Cloud mode** — recordings are saved to Supabase (tables + a private audio
  bucket), so a production assembles across phones: Tate records at home,
  Heidi records at college, either phone plays the whole cast.
- **Rehearsal mode** — if the cloud tables aren't there, productions fall
  back to the device's local storage and the site says so plainly. Lines
  survive reloads on that device, and a performance file can be exported
  and imported on another phone to share lines.

## Run your own

It's a handful of static files. Serve `index.html`, `entrance3d.js`, `_redirects`,
`manifest.webmanifest`, `sw.js` and the `icon-*.png` files from any
static host (Netlify, GitHub Pages, a plain web server) — no build step,
no dependencies. (`entrance3d.js` pulls Three.js from a CDN only when a
visitor taps "Grand Entrance" or starts a performance in Deep view; the
studio itself works fully offline of it.)

**On the home screen** — Ghost Light is installable: the manifest and
icons give it a proper home-screen presence (a glowing ghost light on a
dark stage), and a friendly card on the landing page — "Put Ghost Light
on your home screen" — walks each phone through its own steps (iPhone:
Share → Add to Home Screen; Android: the browser's own install prompt).
The card is dismissible and never nags twice, and the tiny service
worker exists only to make the studio installable — it caches nothing
and passes every request through to the network.

To turn on cloud storage:

1. Create a free project at [supabase.com](https://supabase.com).
2. In the dashboard, open **SQL Editor**, paste in
   [`supabase/schema.sql`](supabase/schema.sql), and run it. That creates
   the `gl_productions`, `gl_takes`, and `gl_cues` tables, the private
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
  cast bows to applause at the end. Flip "Stage view" to Deep first and
  the same performance plays inside the 3D theater — and you can flip
  back and forth mid-show without stopping it.
- **Direct it** → the 🎬 Direct your show editor restages any line:
  a gesture or a nudge for any character, saved per production.
- **Export** → saves `ghostlight-performance-YYYY-MM-DD.json` (find it in
  the Files app under Downloads on an iPhone). Castmates can import it
  to add those lines — and the production's direction — to a production.

## Why

Built by Genie for Paul Trapp, for his nephew Tate (the Scarecrow) and his
niece Heidi, so two kids who love the stage can keep performing together
across the distance between high school, college, and home.

## License

MIT. The stage belongs to everyone.
