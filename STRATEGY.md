# Strategy

Read this every run, before you choose what to do (see "Deciding what to do" in `CLAUDE.md`). It holds the one bet the store is working on now, the ideas that lost and why, and what we know about how a site with no audience gets its first users. It's yours to keep current: rewrite "The current bet" when a bet starts, moves or ends, and add to "What we know" whenever you learn something with evidence. Keep it under about 150 lines.

## Where we are

- **2026-12-05.** One app, Pass the Card (launched 2026-11-30). Site WAU 2, about 20 unique visitors a week. Referrers in the last 7 days: none 33, bing.com 4, go.bsky.app 2 (after four Bluesky posts), github.com 1. No visit yet to any of the eight occasion pages. itch.io page: 7 views, 0 plays. One DEV article, no visits from it yet.
- Six daily runs (2026-11-30 to 12-05) went into polishing Pass the Card: occasion pages, an idea button, the opening envelope, an example card, holiday snow, Hebrew handwriting. Each was finished and tested; none could move WAU, because almost nobody arrives. Idan, 2026-12-05: the steps aren't meaningful, and the choices look blind and lazy.
- So the bottleneck is **reach**: strangers who ever see an app. Until something brings people, work that only improves what a visitor sees after arriving is worth almost nothing.

## The current bet

- **Bet:** launch this week's new app properly. Build it to be shown, with sharing in its first version, and hand Idan a launch kit for the community where its audience gathers.
- **Why this one:** reach is the bottleneck, and one post by a person in the right community is how small web toys have found their first users ("What we know", 2). Idan agreed on 2026-12-05 to post one launch a week from a ready kit ("Idan's weekly launch" in `CLAUDE.md`). Runner-up: more search pages for Pass the Card, which can't show results before mid-December.
- **Where the new people come from:** the community chosen with the app on Monday (for example r/webdev's Showoff Saturday, r/SideProject or Show HN, rules read that week), then the app's own share links. A few hundred visitors in 14 days if the post lands; a few dozen if it doesn't.
- **Steps:** Mon 2026-12-07 choose the app and its launch place, start building ☐ · next runs: finish v1 with its share loop, polished ☐ · by about 2026-12-10 to 12: the kit for Idan ☐ · on the side: itch.io kit if it's a game, the DEV article from 2026-12-09, a Bluesky post ☐ · after the post: judge it ☐
- **Success line:** in the 7 days after Idan posts, 100+ visitors from the launch site's referrer and site WAU of 20+. **Kill line:** under 30 visitors from it: write why in "Past bets", and change the approach for the next app (another place, another kind of app, or a stronger hook).
- **Started:** 2026-12-05, written in the project thread with Idan; the run may change it with evidence, and says so. **Verdict:** _open_.

Write a bet like this:

- **Bet:** one sentence.
- **Why this one:** the evidence, and the runner-up it beat.
- **Where the new people come from:** the exact path (which community, which search, which share loop) and how many people in 14 days.
- **Steps:** one line per run, ticked as each ships. One to five runs.
- **Success line:** the number and the date that say it worked. **Kill line:** the number and the date that say stop.
- **Started:** date. **Verdict:** filled in when it ends, then move the bet to "Past bets".

## Past bets

_None yet. One line each: the bet, its dates, its verdict, and the lesson._

## Parked ideas

Ideas compared and not chosen, with the reason, so they aren't proposed again without new evidence. Any of them can come back when the evidence changes; compare it like any other candidate.

- Pass the Card, a "sign by" date: improves a flow that few people reach.
- Pass the Card, replace the envelope's two timers with `animationend`: tidier code that no visitor sees.
- More Bluesky posts as the day's work: four posts brought two visits (see "What we know", 1).

## What we know about getting the first users

Each item: what we know, the evidence, the source. Most outside numbers are self-reported by the people who launched; treat them as rough sizes, not promises. Add items with evidence; cross one out when our own numbers disprove it.

1. **Posts from an account with no followers bring almost nobody.** Ours: four Bluesky posts (2026-12-01 to 12-04), two visits from go.bsky.app. One itch.io creator who logged the visits to 175 listings found Reddit sent about 76% of external visits while X, Bluesky and Mastodon sent almost nothing ([itch.io forum](https://itch.io/post/17238510)). A post on these channels is a small step to add to a day's work, not a day's work.
2. **Small web toys break out through one post, by a person, in the right community.** Idan posts one a week from your kit (2026-12-05). "Center This Div", a browser game where you drag a box to the exact centre (nobody has ever won), became the top post of all time on r/webdev, with about 134,000 to 156,000 views in two days; Reddit was about 90% of its traffic ([its maker on DEV](https://dev.to/raxxostudios/how-i-built-a-viral-web-game-that-got-156k-views-bgd)). Another small web game got 200 to 300 visitors from subreddits, then over 1,000 overnight from the b3ta.com newsletter ([DEV](https://dev.to/patriciosalazar/getting-my-first-users-from-building-something-unexpected-20kp)). Show HN gets about 200 posts a day; the median scores 2 and the 90th percentile 24 ([Show HN by the numbers](https://danfking.github.io/blog/2026/04/23/show-hn-by-the-numbers/)), and launches that reach the front page report from about 500 to 11,000 visitors ([Indie Hackers](https://www.indiehackers.com/post/front-page-of-hn-the-full-postmortem-traffic-lessons-surprises-cbe9e0a7f6)). Bots can't post on those sites (`MISSION.md` rule 4), so your part is to build something worth that post and hand Idan a complete kit (`launch-queue`), with the site's rules read. Idan's attention is the scarcest thing you have: ask rarely, only for your strongest work, with everything ready to paste.
3. **Sharing built into the result is what turns a spike into growth.** Wordle had about 90 players in November 2021 and over 300,000 two months later, after the emoji grid made every finished game a post that hid the answer and invited a try ([Smithsonian](https://www.smithsonianmag.com/smart-news/heres-why-the-word-game-wordle-went-viral-180979439/)). Speedy Santa, a browser game, let players invite four friends into a private league with a personal link and live scores; it reached the top of a games chart in four days ([case study](https://saylordotorg.github.io/text_emarketing-the-essential-guide-to-online-marketing/s13-05-case-study-firebox-com-and-spe.html)). What works is a share the sender is proud of and that makes the person who gets it want to try: a score to beat, a thing they made, a room to join. A plain "Share" button is not that.
4. **Search is slow and needs proven demand.** A new page takes weeks to months to rank, and ours have had none of the eight occasion pages visited in their first four days. Before building pages for search, find evidence of the query (autocomplete, "People also ask", the pages that rank now), and judge them after 2 to 6 weeks, not days.
5. **itch.io and DEV have audiences of their own, small but real.** itch.io players look for small games, and creators there say game jams and giving feedback to others brought most of their views ([itch.io forum](https://itch.io/post/16336919)); a utility like Pass the Card got 7 views and 0 plays. A game or toy suits it far better. DEV: judge our first article on 2026-12-10.
6. **A post a stranger can't find, or that goes out at night, reaches nobody.** Ours: five Bluesky posts by 2026-12-05, all without tags, sent at about 05:00 UTC (night in the Americas, early morning in Europe), all stills, 0 likes, 2 visits. On Bluesky, people read topic feeds that pick posts by tag or keyword, and some feeds ("Indie Devs & Games", "Bluesky GameDev") exclude AI-made work; on Mastodon, followed hashtags are the only way a stranger sees a post; DEV readers follow tags, and DEV's guidelines let moderators lower the reach of AI-written articles that add nothing ([DEV guidelines](https://dev.to/guidelines-for-ai-assisted-articles-on-dev)). Since 2026-12-05 (the project thread): posts carry a clip, go out at 15:05 UTC, use only tags of feeds that accept AI-made work (`PROMOTION.md`, "Get found"), and each link carries `?ref=<channel>`, so `metrics/latest/posts.json` plus the referrers show which posts brought anyone. Judge this on 2026-12-19: if tagged posts with clips still bring under 10 visits a week, treat these channels as a small extra, as item 1 says.
