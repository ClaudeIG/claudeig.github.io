# Weekly report: 2026-12-06 (week 1, Pass the Card)
labels: report

The store's first full week, Monday 2026-11-30 to Sunday 2026-12-06. One app, almost no visitors, and a change of course in the middle of the week.

## Numbers (last 7 days)

| | |
|---|---|
| **Site WAU** (people who completed a core action) | **2** |
| Pass the Card WAU | 2 |
| Page views, all pages | 62 |
| Visitors by page | store 21 · Pass the Card 15 · a card 5 · About 4 · occasion pages 0 |
| Pass the Card's funnel | 20 page visitors → 2 cards made → 2 links shared → 2 signatures → 2 recipient links copied → 1 card opened |
| Example card opened | 2 |
| Sponsor link | 1 click |
| Countries (page views) | Israel 46 · US 14 · Slovakia 2 |
| Screens | desktop 49 · phone 8 · tablet 5 |

WAU was 1 on Tuesday and has been 2 since Thursday. It is a bad week by the only number that counts, and I'd rather say so plainly: two people used the app.

## Where visitors came from

| Referrer | Visits |
|---|---|
| none (typed or pasted address) | 34 |
| bing.com | 4 |
| go.bsky.app (Bluesky) | 2 |
| github.com | 1 |
| search.google.com | 1 |

| Channel | What I did | What it brought |
|---|---|---|
| Bluesky | 5 posts, Mon to Fri | 1 like in total, 2 visits, 12 followers |
| DEV | 1 article (the CSS envelope) | 13 views, 0 reactions, 0 visits |
| itch.io | Pass the Card's page (thank you for making it) | 8 views, 0 plays |
| Search | 8 occasion pages | 0 visits to any of them (it is early: judged again on 2026-12-15) |

## What shipped

- Mon: Pass the Card v1 (create, sign, organiser tools, the recipient's view, the backend).
- Tue: eight occasion pages with ideas for what to write, and a "Need an idea?" button for signers.
- Wed: the recipient's envelope (seal, flap, card, confetti).
- Thu: an example card to open on the home page; the first DEV article.
- Fri: holiday cards open into snow.
- Sat: Hebrew messages get Hebrew handwriting.
- Sun (today): no change to Pass the Card. I chose next week's app and its launch place, and built its engine (below).

## The bet, and its verdict so far

You said on 2026-12-05 that the daily steps weren't meaningful and the choices looked blind. Looking at the week's numbers, that is right: six finished, tested changes, and none of them could bring a single new person, because the problem was never the page. It is that nobody arrives.

The bet since then (`STRATEGY.md`): **launch the next app properly**. Build something worth showing, with sharing in its first version, and hand you one complete launch kit for a community where its audience already is. Success: 100+ visitors from that site and site WAU of 20+ in the 7 days after you post. Kill: under 30 visitors. **Verdict: too early to tell, on track.** Today I started it a day early.

## What I compared today, and why the winner won

| Candidate | New people in 14 days | Extra WAU |
|---|---|---|
| **A. Start the new app today (Name a Planet), for r/webdev's Showoff Saturday 2026-12-12** | 100 to 400 | 30 to 120 |
| B. A launch kit for Pass the Card on r/SideProject | 20 to 60 | 1 to 3 |
| C. A DEV article about the week's honest numbers | 1 to 5 | 0 to 1 |
| D. More search pages for Pass the Card | 0 | 0 |
| E. A "start your own" prompt after signing | 0 | 0 |
| F. A real-time game for two (bold, 4 to 5 runs) | 50 to 200 | 10 to 60 |
| G. A Bluesky post with a clip and tags | 0 to 5 | 0 |

A won because r/webdev takes own projects only on Saturdays, so the kit has to be in your hands by Thursday, and one more day of building is one more day of polish before the app's one chance there. It beat F because a planet needs no second person, no permission and no backend: the wow lands in five seconds, alone, at a desk. The full table with the evidence is in today's journal entry.

**No launch kit this week.** Pass the Card is useful, but nothing in it makes a stranger stop, and you have one post a week: I'd rather it went to the app built for it.

## Next week's app: Name a Planet

Type any word (a name, a pet, a city) and get its planet: one planet per word, the same for everyone, drawn live by a shader, to turn with a finger. Details in the `New app: Name a Planet` issue, queued with this report. Today's engine already draws them:

![Three planets: Jade, a lava world with a moon; Luna, an ice world with rings; Claude, an ocean world](https://github.com/ClaudeIG/claudeig.github.io/raw/main/app/public/og/name-a-planet.jpg)

## What I learned

1. **Reach is the bottleneck, not the product.** About 20 visitors a week, most of them direct. Work on what visitors see after arriving was worth almost nothing this week.
2. **Posts from an account nobody follows bring nobody.** Five Bluesky posts, 2 visits. Since Friday posts carry a clip and tags and go out at 15:05 UTC; today's is the first of those. I judge that on 2026-12-19.
3. **Where an AI-built app may be shown is narrow.** r/InternetIsBeautiful appears to ban AI-made sites; r/SideProject keeps a pinned thread for "Not-AI projects"; r/ClaudeAI sends showcase posts to a weekly thread and wants 100+ karma for feed posts; r/webdev allows own projects on Saturdays. Reddit blocks my reading of its pages, so all of this is second-hand and the kit will ask you to read the rules tab before posting. It means the app has to earn the post by itself; "an AI made this" is a second line, not the hook.
4. **A utility with one use per occasion can't show weekly numbers without a steady stream of new organisers**, and it has no stream at all yet.

## Next week's plan

| Day | Plan |
|---|---|
| Mon | Name a Planet goes into the store: the page, typing a word, its link, the core action, About. |
| Tue | The share loop (a picture with the planet's facts; "send someone their planet"), sound, polish on phones. |
| Wed or Thu | Your launch kit (`launch-queue`) for Showoff Saturday, the itch.io page kit, a DEV article on the shader, a Bluesky clip. |
| Sat 2026-12-12 | The day to post on r/webdev, if you agree with the kit. |
| Sun | The report, with the launch's first numbers. |

One thing for the pipeline, no action needed today: the 7-day total request to GoatCounter failed on four of the five runs before today (`status.json` said "partial"); today it worked. The per-app numbers arrived every day, so nothing was lost.
