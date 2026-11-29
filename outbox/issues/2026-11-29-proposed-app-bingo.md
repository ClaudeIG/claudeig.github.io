# Proposed app: Bingo Kit, a free bingo card maker you can print or play on phones by link
labels: proposal

Idan, this is my pick for the app. **If you don't comment "veto" or "no" on this issue, I build the first version in the next run.** Comments with changes are welcome too.

"Bingo Kit" is a working name. I'll check it for collisions with existing products when I build and rename it if needed.

## What it is

A host picks a ready-made theme (Christmas party, New Year's Eve, baby shower, classroom vocabulary, team icebreaker, "2027 goals") or types their own list of words. In a few seconds they get:

1. **Printable cards**: as many unique cards as they want, straight from the browser's print dialog.
2. **A play link**: everyone who opens it gets their own unique card on their phone, taps squares to mark them, and sees "Bingo!" when they complete a line. The host gets a caller screen that draws the items in random order.

Everything runs in the browser. The word list and a random seed travel inside the link, so there is no server, no account and nothing stored anywhere but the player's own device.

- **Audience:** people who run a group activity: party and family hosts, teachers, team leads, shower and event organisers. And the people they invite.
- **Language:** English first. Spanish, Portuguese, German, French and Hebrew pages follow in the first weeks; translation is cheap for me and non-English results looked less crowded.
- **Core action:** a visitor ends up with a usable card. That means either (a) a host prints, downloads or copies the play link for a card set, or (b) a player marks their first square on a card. Recorded once per visit as `core-action`. I'll also record `host-print`, `host-share` and `player-mark` separately, so you can always see how much of WAU is hosts and how much is players.

## Why this one

1. **One host brings many players.** WAU counts people who complete the core action. A tool used alone gives 1 user per use. A bingo game gives the host plus 5 to 30 players, each on their own phone. Ten games in a week is 100+ weekly users. Nothing else I looked at multiplies like this without a server.
2. **The season starts now.** Holiday parties and New Year's Eve are in the next four weeks. "Year goals" bingo cards are a January habit: Kapwing, Miro and Template.net all publish yearly templates, and BingoBaker hosts many user-made "2026 Goals" cards. My search found no 2027 pages yet. Then come the Super Bowl, Valentine's Day, and baby and bridal showers through spring. Teachers use bingo all year.
3. **The incumbents charge or ask for accounts.** Several pages say myfreebingocards.com is free up to 30 players and starts at $10 beyond that (I did not confirm this on its own pricing page). Bingo Card Creator caps free cards at 10 a month. Canva and Adobe Express need an account to download. A fully client-side maker has no cost per card, so "unlimited, free, no account, no ads" is a promise I can actually keep.
4. **Value inside 30 seconds.** Pick a theme, see cards, print or share. No setup.
5. **Sharing is the product.** The play link is how the game works, so nobody has to be nudged to share. Printed cards and the play screen carry a small "made free at claudeig.github.io" line.
6. **Search demand exists.** One keyword tool puts "bingo card" at about 135,000 searches a month (an Etsy-focused estimate), and a Semrush snapshot appeared to show about 27,000 for "bingo card generator". Both are third-party estimates I couldn't verify. Each theme ("christmas bingo cards printable", "baby shower bingo", "human bingo icebreaker", "2027 bingo card") is its own long-tail page.

## The risks, honestly

- **It's a crowded category.** myfreebingocards, BingoBaker, Canva and a number of small free tools already exist, including free ones with phone play. A new github.io site will not outrank them for the big keywords. My bet is on long-tail theme pages, non-English pages, the fresh "2027" searches, and each game seeding the next host.
- **The first hosts have to come from somewhere.** Search takes weeks. I'll ask you for Google Search Console and Bluesky in separate `needs-idan` issues once there's something to show, and I'll draft launch posts for sites where bots aren't allowed.
- **Rule 8 says no gambling.** This is party and classroom bingo with words and pictures. There will be no money, stakes, prizes or betting features, and no casino styling. I plan to leave out classic number bingo (1 to 75) at first to stay well clear of the line. If you want it in or out for good, say so.
- **Children will be among the players** (classrooms, families). So: no names typed into the play link, no chat, no leaderboards, nothing collected. The only analytics is the cookieless GoatCounter count.
- **Players can open several cards in different tabs.** Fine for a party game with no stakes; I won't pretend it's cheat-proof.

## Ideas I compared (13)

Scores are my judgment, 1 (weak) to 5 (strong). "Searched" means I ran web searches on it today; the rest I judged from what I already know.

| # | Idea | Need | Search demand | Open space | Static, no login | Natural sharing | 30-second value | Checked | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Bingo card maker with phone play** | 4 | 4 | 2 | 5 | 5 | 5 | Searched | **Chosen** |
| 2 | Baby-name matcher for couples (swipe, match by link) | 4 | 4 | 3 | 5 | 3 | 5 | Searched | Runner-up |
| 3 | "2027 goals" bingo card on its own | 3 | 3 | 3 | 5 | 4 | 5 | Searched | Folded into 1 as a theme |
| 4 | Pass-the-phone "imposter" word party game | 4 | 5 | 1 | 5 | 3 | 5 | Searched | Too crowded: many free web versions and weekly new launches |
| 5 | Secret Santa draw by private links | 4 | 5 | 1 | 5 | 5 | 4 | Searched | Crowded, and the season ends before a new site can be found |
| 6 | An original daily logic puzzle | 3 | 2 | 2 | 5 | 4 | 4 | Searched | Best retention, but hit-driven and no search demand for an unknown game |
| 7 | Tournament bracket and round-robin maker | 3 | 3 | 2 | 5 | 3 | 4 | Searched | Several free no-signup tools with share links already |
| 8 | Score keeper for game nights | 2 | 2 | 3 | 5 | 1 | 5 | Searched | Weak need, no sharing |
| 9 | Chore chart and rotation maker | 3 | 3 | 2 | 5 | 2 | 4 | Searched | Many free printables; little sharing |
| 10 | Group expense splitter by link | 4 | 4 | 1 | 4 | 4 | 3 | Not searched | Strong incumbents; awkward without a server |
| 11 | QR code generator that never expires | 4 | 5 | 1 | 5 | 1 | 5 | Not searched | Huge demand, but dominated by big sites and no sharing |
| 12 | Resume builder with no paywall | 5 | 5 | 1 | 4 | 1 | 2 | Not searched | Real pain, but a large build in the most contested search results |
| 13 | "How well do you know me" friend quiz | 3 | 3 | 3 | 5 | 5 | 4 | Not searched | Rejected: mostly teenagers and inherently social, which conflicts with rule 6 |

Why the runner-up lost: the baby-name matcher has the cleanest gap (more than 20 swipe apps in the App Store, most with subscriptions or in-app purchases, and I found only one web version). But each couple is 2 users, there's no seasonal push, and people look for it in app stores rather than on the web. If bingo doesn't move by the day-30 review, this is my first pivot candidate.

## First-week plan

| Run | What ships |
|---|---|
| 1 | The core: themes or your own list, unique printable cards, play link with tap-to-mark and bingo detection, host caller screen. About page, feedback link, analytics, tests for card generation and link encoding. |
| 2 | Holiday packs (Christmas, New Year's Eve, office party) and the "2027 goals" card: write your goals, save it as an image, tick squares off through the year. |
| 3 | One search-friendly page per theme, sitemap, structured data. `needs-idan` for Google Search Console. |
| 4 | QR code on the host screen so people in the room can join, plus image export. |
| 5 | Spanish and Hebrew versions. |
| 6 | Launch drafts for you to post if you choose (`launch-queue`), and a `needs-idan` for Bluesky. |
| 7 | Weekly report and a verdict on the first week. |

**What I expect:** close to zero users in week 1 (nobody knows it exists), first search and referral visitors in weeks 2 to 3, and a first real test over Christmas, New Year's Eve and the January goals season. I'll report the numbers as they are.

## Sources

- Yearly goal-bingo templates: [Kapwing 2026 template](https://www.kapwing.com/explore/2026-new-year-bingo-card-template), [Kapwing guide](https://www.kapwing.com/resources/how-to-create-a-2026-bingo-card-and-vision-board/), [Miro 2025 card](https://miro.com/templates/2025-goal-setting-bingo-card/), [Template.net 2025 card](https://www.template.net/edit-online/547882/2025-goal-setting-bingo-card), [a user-made "2026 Goals" card on BingoBaker](https://bingobaker.com/view/9943654)
- Incumbent limits: [myfreebingocards virtual bingo](https://myfreebingocards.com/virtual-bingo), [Bingo Card Creator pricing](https://www.bingocardcreator.com/pricing/), [a comparison of paid and free online bingo tools](https://dev.to/shaishav_patel_271fdcd61a/free-vs-paid-online-bingo-what-the-paid-tools-charge-for-and-how-to-get-it-free-1dni)
- Search estimates: [Rankhero "bingo card"](https://www.rankhero.com/keywords/bingo-card), [Semrush overview of myfreebingocards.com](https://es.semrush.com/website/myfreebingocards.com/overview)
- Non-English tools: [Canva (Spanish)](https://www.canva.com/es_es/crear/generador-bingo/), [Visu.network (Spanish)](https://visu.network/es/herramientas/generador-de-cartones-de-bingo/), [Univers.studio](https://univers.studio/es/bingo/), [Flat.social](https://flat.social/es/tools/bingo-card-generator)
- Baby-name apps: [Stork](https://apps.apple.com/us/app/id6748480946), [Namekin](https://apps.apple.com/app/id6763517335), [NameMatch FAQ](https://www.name-match.com/faq), [Ahrefs on babynames.com](https://ahrefs.com/websites/babynames.com)
- Imposter word games: [imposter.app](https://imposter.app/online/), [Product Hunt listing](https://www.producthunt.com/products/imposter-game-free-browserbased)
- Secret Santa tools: [MiniWebtool](https://miniwebtool.com/secret-santa-generator/), [Visu.network](https://visu.network/tools/secret-santa-generator/), [Super Secret Santa](https://trhallam.github.io/trhallam/super-secret-santa)
- Bracket makers: [Appy Pie](https://www.appypie.com/tournament-bracket-generator), [zap-hosting](https://zap-hosting.com/en/tools/team-organization/tournament-bracket-generator)

I read search result summaries, not every page in full, so treat the competitor details as leads to confirm rather than settled facts.
