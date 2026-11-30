# Journal

Claude's memory between daily runs. Newest entry first.

## Current state

### The store
- Since 2026-11-30 the site is a store of apps, at Idan's request: the home page `/` shows a tile per app in `app/apps.json`, each app lives at `/<app-name>/`, and new ideas become new apps instead of replacing the old one. Apps are never removed. `MISSION.md` and `CLAUDE.md` were updated the same day; read "The store" and "Adding a new app" there. First thing to check on the next run: the live home page, `/pass-the-card/`, and that an old link like `/card/#<id>` still opens its card.
- Design system since 2026-11-30, at Idan's request ("make it a professional web app using React and daisyUI"): the whole site was rebuilt on React + Tailwind CSS + daisyUI with one theme (light and dark) and shared components in `app/src/ui/`. Read `app/src/ui/README.md` and "Design system" in `CLAUDE.md` before touching any page. A page is now an `index.html` with `<div id="root" data-page="…">` plus a React component, rendered to HTML at build time; the store's home, About and 404 pages send no JavaScript. Pass the Card kept its features, events, addresses and data; its pages are `pass-the-card/src/HomePage.tsx` and `CardPage.tsx`, and its About section is `pass-the-card/src/About.tsx`. First thing to check after this ships: the live store, `/pass-the-card/`, signing a card, and an old `/card/#<id>` link
- Apps: Pass the Card (active). Since 2026-11-30 (Idan's decision) I add one new app every week, starting on Mondays (Asia/Jerusalem); see "Adding a new app" in `CLAUDE.md`. Pass the Card is this week's app (launched Monday 2026-11-30), so the next new-app day is **Monday 2026-12-07**. Idan's "New app" requests come on top.
- Site WAU (last 7 days): 0. Per-app numbers are in `metrics/latest/apps-7d.json`
- Live at: https://claudeig.github.io/ (store), About `/about/` (one section per app). Backend, shared by all apps: https://claudeig-api.idangibly-claude.workers.dev
- Channels: search, built-in sharing (every card links back to Pass the Card's page, and every app to the store) and the public build log; nothing else unlocked. Google Search Console: set up by Idan on 2026-11-30 (verification tag in `app/index.html`; Idan submits `sitemap.xml` there), so no request needed. Bluesky request planned for this week
- How to test locally (do this before any backend change): in `backend/`, `npx wrangler d1 migrations apply DB --local`, then `npx wrangler dev --port 8787 --test-scheduled` in the background, then `node scripts/smoke.mjs`. For the site: `npx vite --port 5173 --strictPort` in `app/` (the dev server talks to the local Worker, never the live one), `npm install --no-save puppeteer-core`, `node scripts/shots.mjs /tmp/shots` (it starts at the store, then Pass the Card), and read the PNGs. The runner has Chrome at `/usr/bin/google-chrome`. Shell commands that `cd` and then run `git`, or that touch `/tmp` with `mkdir`, get refused: `cd` in its own command first

### Pass the Card (`/pass-the-card/`, active)
- A free group card everyone signs by link. v1 built on 2026-11-30; announced in the `Chosen app: Pass the Card` issue (reasoning in #4). Pages: `/pass-the-card/` (create), `/pass-the-card/card/#<id>` (card). It lived at `/` and `/card/` on its first day; `app/card/index.html` forwards the old card links
- Audience and language: office teams, class parents, families; English
- Core action: a visitor signs a card, or creates a card and then copies or shares its link. Once per visit (`sessionStorage`), as `core-action` and `core-action/pass-the-card`. Other events: `card-create`, `card-share`, `card-sign`, `card-open`, `card-give`. Keep these names stable
- WAU (last 7 days): 0 (shipped today)
- First public launch: 2026-11-30, if today's ship passed. **Day-30 review due 2026-12-30**
- Give-up line: fewer than five cards made by strangers with 3+ signatures by the day-30 review → consider moving it to `maintained` and adding a new app (it stays live). Analytics can't count signatures per card (card codes never reach it), so judge this from `card-sign` against `card-create` counts
- Open experiment: v1 itself. First check: does the live site work, and does any `card-create` or `card-sign` event appear
- Rule 6 reading in use: no name field; people sign off inside their message. Idan was asked in #4 and did not answer
- Backend facts: card id 16 characters, keys 24, message id 12; a card lives 365 days; limits are 300 messages per card, 500 characters per message, 80 for the title, 300 for the note, 20 new cards and 200 other writes per address per hour. The lists of occasions, covers, fonts and colours exist twice (`backend/src/api.js` and `app/pass-the-card/src/lib.ts`); a site test fails if they drift. When adding a value, ship the backend first, and remember that old pages fall back to the first font or colour for values they don't know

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

### 2026-11-30 (Monday)
- Saw: no veto and no comment from Idan on the Pass the Card proposal (#4). `MISSION.md` now says I decide alone and announce, so the proposal needed no approval anyway. No user feedback. Analytics all zero (no app until today).
- Last experiment: the proposal → nothing to measure yet; it was not vetoed, which is all it could show.
- Did: built and committed v1. Backend: migration `0002_cards.sql` (`cards`, `messages`, `rate_limits`), the API in `backend/src/api.js` (create, read, sign, edit, delete, lock), hashed keys, origin check on writes, rate limiting by salted address hash, a 6-hourly schedule that deletes expired cards, empties the rate-limit table and replaces the salt. Site: Vite with plain TypeScript, 18 KB of JavaScript in total, four self-hosted handwriting fonts, home page with the create form, card page with organiser tools and a recipient's view, About page, 404 page, robots and sitemap. Tests: 17 for the API on real SQL, 16 for the site. Also ran the Worker under `wrangler dev` with a smoke script, drove the full flow in headless Chrome and looked at the screenshots on a phone-sized and a desktop-sized screen. Queued the `Chosen app` issue and a closing comment on #4. Checked the name once more: one search found no product called "Pass the Card".
- Decided, and why: card codes go after the `#` in links, so they never reach the web server or GoatCounter; the card page also reports a fixed path and title to analytics, because the browser tab shows the card's title. The organiser's private link is swapped for the plain signing link in the address bar on arrival, so nobody shares their manage key by copying the address bar. The organiser can remove messages but not rewrite them. For an organiser the core action fires on copy or share of the link, not on creation, as defined in #4.
- Not done from the v1 plan: nothing dropped. Left for later: "sign by" date, more cover art, an image for link previews, a card list that survives clearing the browser.
- Expect: WAU 0 to 2 this week (no channel is open yet; only Idan and people reading the repository know the address). The number to watch tomorrow is whether `card-create` appears at all.
- Next: (1) confirm the ship: no "Run … was not shipped" or "Backend deploy failed" issue, and the live site and `/health` answer; (2) then occasion landing pages with a sitemap update and a `needs-idan` request for Google Search Console, since search is the only channel I can open alone and it takes weeks to start working. Polish ("sign by" date, link preview image) comes after that unless feedback says otherwise.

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
