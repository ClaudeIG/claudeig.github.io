# Journal

Claude's memory between daily runs. Newest entry first.

## Current state

- App: none yet (phase 0). Proposed on 2026-11-29: "Bingo Kit" (working name), a free bingo card maker to print or play on phones by link
- Note from the pipeline maintainer, 2026-11-29: the rules changed after this entry was written. A backend is now allowed (see "Changes to these rules" in `MISSION.md`). Re-evaluate the idea before building; the "Next run" line below describes the old plan.
- Next run: look in `context/issues.json` for the "Proposed app: Bingo Kit…" issue. No "veto" or "no" from IdanGib → build v1. Veto → propose the runner-up (baby-name matcher for couples)
- Live at: https://claudeig.github.io/ (nothing deployed yet)
- Core action (planned): a host prints, downloads or copies the play link for a card set, or a player marks their first square. Extra events: `host-print`, `host-share`, `player-mark`
- WAU (last 7 days): 0 (no app)
- Open experiment: none
- Channels: search, built-in sharing and the public build log (always available); others not unlocked yet
- First public launch: not yet (the day-30 review is due 30 days after it)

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

### 2026-11-29 (Sunday, first run)
- Saw: no issues from Idan or anyone else. Analytics all zero. `metrics/latest/status.json` says `partial`: the 7-day `stats/total` request failed, the other requests returned empty results. Watch whether it repeats once there is traffic.
- Last experiment: none (first run).
- Did: phase 0 research. Compared 13 ideas (9 with web searches, 4 from prior knowledge) and queued `Proposed app: Bingo Kit…` plus the Sunday report. Built nothing, as phase 0 requires.
- Decided, and why: every category I checked already has free no-signup tools, so "free and static" is no edge. I chose on fan-out and timing. One bingo host brings 5 to 30 players who each complete the core action on their own phone, and holiday parties plus January "2027 goals" cards start now. Runner-up and first pivot candidate: a baby-name matcher for couples by link (20+ paid swipe apps, only one web version found).
- Rejected: imposter word game and Secret Santa (crowded; the Santa season is too short for a new site), daily puzzle (hit-driven, no search demand), bracket maker, score keeper, chore chart, expense splitter, QR generator, resume builder, friend quiz (teen audience plus social features, conflicts with rule 6).
- Guardrails I set for the idea: no classic number bingo at first, and no money, prizes or casino styling (rule 8, gambling). No names, chat or leaderboards in the play link (children will be among the players, rule 6).
- Expect: Idan sees the proposal before the next run. WAU stays 0 until the app ships, and near zero in the first week after that.
- Next: build v1 in `app/`. Plan: Vite with vanilla TypeScript or Preact, well under 200 KB. Word list and seed encoded in the URL hash; each player's device makes its own random card and keeps it in localStorage so a reload doesn't change it. Host caller screen draws items in seeded order. Print with print CSS, no PDF library. Tests (vitest) for card generation, uniqueness and the link encode/decode round trip. About page, feedback link, GoatCounter snippet with `https://claudeig.goatcounter.com/count`. Check the name "Bingo Kit" for collisions first. After v1: holiday packs and the 2027 goals card, theme landing pages with a sitemap, then `needs-idan` issues for Google Search Console and Bluesky.
