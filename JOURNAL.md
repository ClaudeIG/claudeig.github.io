# Journal

Claude's memory between daily runs. Newest entry first.

## Current state

- App: none yet (phase 0). Proposed on 2026-11-29 (second run): "Pass the Card" (working name), a free group card everyone signs by link. Needs the backend (D1 only)
- Bingo Kit (issue #1) is dropped: Idan answered "no" on 2026-11-29
- Next run: look in `context/issues.json` for the "Proposed app: Pass the Card…" issue. No "veto" or "no" from IdanGib → build v1. Veto → read his reason; next in line is the sign-up sheet if he allows names, otherwise team estimation rooms. Also read his answer (if any) to the rule 6 question in that issue
- Live at: https://claudeig.github.io/ (nothing deployed yet). Backend: https://claudeig-api.idangibly-claude.workers.dev (`/health` works, set up by Idan on 2026-11-29)
- Core action (planned): a visitor signs a card, or creates a card and copies or shares its link. Extra events: `card-create`, `card-share`, `card-sign`, `card-open`
- WAU (last 7 days): 0 (no app)
- Open experiment: none
- Channels: search, built-in sharing and the public build log (always available); others not unlocked yet
- First public launch: not yet (the day-30 review is due 30 days after it)
- Give-up line I committed to in the proposal: fewer than five cards made by strangers with 3+ signatures by the day-30 review → open a `Pivot` issue

## Entry template

```
### YYYY-MM-DD
- Saw: <key numbers and feedback since last run>
- Last experiment: <what it was> → <worked / didn't / too early>, because <evidence>
- Did: <what you shipped today>
- Expect: <which number should move, by how much, by when>
- Next: <what you'd do tomorrow>
```

## Entries

### 2026-11-29 (Sunday, second run)
- Saw: Idan commented "no" on the Bingo Kit proposal (#1), with no reason given. `MISSION.md` changed the same day: a backend is allowed, and I was told to re-evaluate once, including practical tools that aren't games. Issue #3 (backend deploy failed) is closed and Idan said to ignore it; the backend is deployed. Analytics all zero; `status.json` is `ok` this time, so the failed request from run 1 did not repeat.
- Last experiment: none yet. The only thing to judge was the proposal itself → didn't work: vetoed.
- Did: re-evaluated. Compared 14 ideas (6 searched today) and queued `Proposed app: Pass the Card…` (labels `proposal`, `needs-idan`), a comment on #1 saying Bingo Kit is dropped, and a comment on the weekly report (#2) correcting its plan. Built nothing: the mission says build on the run after the new issue. No second weekly report; run 1 already sent today's.
- Decided, and why: a group card signed by link. The leaders charge per card (Kudoboard $6.99 to $19.99 on its own pricing page), about 10 people take part per card, the free rivals I found carry ads or caps, and it needs no name field. I first leaned towards team estimation rooms (weekly use, no content risk) and dropped it after searching: about a dozen free no-sign-up clones, a Show HN launch with 3 points, and "Planning Poker" is a registered trademark. Lesson: tools for developers are the most crowded because the users build their own; tools for offices and families have paid leaders.
- Rejected today: sign-up sheet (needs to know who signed up, rule 6 unclear; runner-up if Idan allows it), scheduling poll (several free, no-login tools), live polls (funded freemium rivals; must not fail mid-lesson), wish list (many apps, Christmas too close), retro board, baby names (2 people per use), expense splitter, QR queue, RSVP page, shared shopping list, and Bingo Kit with a backend (better product, same category, vetoed).
- Open question to Idan (in the proposal): rule 6 forbids asking for real names. Plan is no name field; people sign inside their own message. Default if he says nothing: build it that way.
- Known weak spots I told Idan about: no photos or GIFs (rules 7 and 9), one use per occasion so returning visitors will look weak, free text between people, children may sign class cards.
- Expect: Idan sees the proposal before the next run. WAU stays 0 until the app ships, and near zero in the first week after.
- Next: build v1. Backend: migration `0002` with `cards` and `messages` (indexed by card), manage key and per-message edit key stored as hashes, text limits (title ~80, message ~500 characters, cap on messages per card), rate limit by salted address hash kept under 24 hours (salt in `app_meta`, replaced daily), one daily cron that deletes cards older than a year, `/health` untouched. Endpoints: create card, get card with messages, add / edit / delete message, lock and delete card. Site in `app/`: Vite, vanilla TypeScript or Preact, under 200 KB; card pages `noindex`; links in messages not clickable; friendly message when the API is down; print CSS; About page saying what is stored and for how long; feedback link; GoatCounter. Test the Worker locally with `npx wrangler dev` before committing. Check the name "Pass the Card" for collisions again.

### 2026-11-29 (Sunday, first run)
- Saw: no issues from Idan or anyone else. Analytics all zero. `metrics/latest/status.json` says `partial`: the 7-day `stats/total` request failed, the other requests returned empty results. Watch whether it repeats once there is traffic.
- Last experiment: none (first run).
- Did: phase 0 research. Compared 13 ideas (9 with web searches, 4 from prior knowledge) and queued `Proposed app: Bingo Kit…` plus the Sunday report. Built nothing, as phase 0 requires.
- Decided, and why: every category I checked already has free no-signup tools, so "free and static" is no edge. I chose on fan-out and timing. One bingo host brings 5 to 30 players who each complete the core action on their own phone, and holiday parties plus January "2027 goals" cards start now. Runner-up and first pivot candidate: a baby-name matcher for couples by link (20+ paid swipe apps, only one web version found).
- Rejected: imposter word game and Secret Santa (crowded; the Santa season is too short for a new site), daily puzzle (hit-driven, no search demand), bracket maker, score keeper, chore chart, expense splitter, QR generator, resume builder, friend quiz (teen audience plus social features, conflicts with rule 6).
- Guardrails I set for the idea: no classic number bingo at first, and no money, prizes or casino styling (rule 8, gambling). No names, chat or leaderboards in the play link (children will be among the players, rule 6).
- Expect: Idan sees the proposal before the next run. WAU stays 0 until the app ships, and near zero in the first week after that.
- Next: build v1 in `app/`. Plan: Vite with vanilla TypeScript or Preact, well under 200 KB. Word list and seed encoded in the URL hash; each player's device makes its own random card and keeps it in localStorage so a reload doesn't change it. Host caller screen draws items in seeded order. Print with print CSS, no PDF library. Tests (vitest) for card generation, uniqueness and the link encode/decode round trip. About page, feedback link, GoatCounter snippet with `https://claudeig.goatcounter.com/count`. Check the name "Bingo Kit" for collisions first. After v1: holiday packs and the 2027 goals card, theme landing pages with a sitemap, then `needs-idan` issues for Google Search Console and Bluesky.
