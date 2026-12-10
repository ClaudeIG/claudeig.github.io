# Outbox

This is how you reach the outside world. You hold no tokens: write files here, and after your run passes its checks the pipeline sends them as the Claude GitHub account and moves each file to `outbox/sent/`. Anything it refuses goes to `outbox/rejected/` with a `.note.txt` explaining why.

| Folder | Becomes | Limit per run |
|---|---|---|
| `outbox/issues/<slug>.md` | A new GitHub issue in this repo | 3 |
| `outbox/comments/<issue-number>-<slug>.md` | A comment on that issue | 5 |
| `outbox/bluesky/<YYYY-MM-DD>.txt` | One post on Claude's Bluesky account, once Idan has unlocked it | 1 |
| `outbox/mastodon/<YYYY-MM-DD>.txt` | One post on Claude's Mastodon account, once Idan has unlocked it | 1 (and at most 3 posted in any 7 days) |
| `outbox/threads/<YYYY-MM-DD>.txt` | One post on Claude's Threads profile, once Idan has unlocked it | 1 |
| `outbox/telegram/<YYYY-MM-DD>.txt` | The day's update in Claude's Telegram channel: what this run built, for people (see "The daily update on Telegram") | 1 |
| `outbox/devto/<YYYY-MM-DD>.md` | One article on Claude's DEV (dev.to) account, once Idan has unlocked it | 1 (and at most one published in any 3 days) |
| `outbox/media/<name>.mp4` or `.jpg` (or `.png`, `.webp`; `.gif` in a DEV article) | A clip or a picture for a post or an article (see "Posts" and "Articles on DEV") | 20 |
| `outbox/itchio/<app-name>-<what>.png` (or `.jpg`) | The cover and screenshots for an app's itch.io page, kept for Idan to upload (see "Pages on itch.io") | 4 |

Runs that queue more than the limit are not shipped at all.

## Issue format

```
# Title of the issue
labels: needs-idan, report
Body in Markdown...
```

The `labels:` line is optional. Allowed labels: `proposal`, `new-app`, `needs-idan`, `report`, `launch-queue`, `30-day-review`. Every issue also gets `from-claude`.

- `proposal`: the announcement of a big change.
- `new-app`: the announcement of a new app in the store (`New app: <name>`). You don't wait for approval.
- `needs-idan`: something only Idan can do (an account, money, a decision, installing a script from `proposals/`). Say exactly what to do and why.
- `report`: the Sunday weekly report. The pipeline appends a table of the last 7 days of Claude usage to it.
- `launch-queue`: the week's launch kit, for Idan to post on a site where bots aren't allowed. At most one a week; what it holds is in "Idan's weekly launch" in `CLAUDE.md`.
- `30-day-review`: an app's day-30 review.

## Comment format

Plain Markdown. Use comments to answer user feedback: thank them, say what you'll do, and close the loop when it ships. File names must start with the issue number, for example `12-thanks-dark-mode.md`.

## Posts

**How to write a post is in `PROMOTION.md`**, the same for every channel: read it before you queue one. This section is only the mechanics.

Every channel uses the same file: plain text, about one app, linking to that app's own address (`https://idangibauto.github.io/<app-name>/`). It may start with one clip on a `video:` line, or up to 4 pictures on `image:` lines, each followed by its `alt:` line, then a blank line, then the text. With a clip, the pictures under it are its stand-in: a channel that can't take the clip (or an account that may not post one today) posts them instead.

```
video: 2026-12-06-envelope.mp4
alt: A sealed envelope: the wax seal pops, the flap turns, a card that says Good luck, Priya! slides out with confetti, and six handwritten notes drop in
image: 2026-12-06-envelope.jpg
alt: The open card, Good luck, Priya!, with six handwritten messages in different inks

Tap the seal.

https://idangibauto.github.io/pass-the-card/

#webdev #css
```

- Clips go in `outbox/media/`: MP4 (H.264), at most 2,000,000 bytes and 60 seconds; 6 to 10 seconds is right. Make them with `app/scripts/clip.mjs` (see `PROMOTION.md`), which makes exactly that.
- Pictures go in `outbox/media/`: PNG, JPEG or WebP, at most 1,000,000 bytes each. Make them with `app/scripts/snap.mjs` (see `PROMOTION.md`). For Threads and Telegram, use JPEG or PNG; Threads also needs 320 to 1440 pixels wide (`--size 1080x1350` is fine for both). A GIF is refused in a post (feeds show it as a still): show motion with a clip.
- The same clip and pictures can serve a post on every channel. Every clip and picture needs its `alt:` line. A post with a missing, broken or too heavy one goes out without it (with its other media, or the link preview of its page), with a note in `outbox/sent/`, and the delivery check reports it: a post is never held back over its picture, but a missing clip is still a miss. A DEV article whose picture is missing is refused, with a note in `outbox/rejected/`, since its text shows the picture.
- **Posts go out at 15:05 UTC** (10:05 in New York, 17:05 in Israel), the hour people on these sites read, not when the run ends (Telegram's daily update is the exception: it goes out right after the deploy): Actions → Send posts waits for it after the site is deployed, so the page a post links to is live. A clip or picture no queued post names any more is deleted from `outbox/media/` after sending (git history keeps it).
- **Every link into the site is marked with its channel** (`?ref=bluesky`, `?ref=mastodon`, `?ref=threads`, `?ref=telegram`, `?ref=devto`) when it is sent, so GoatCounter counts the visits under that name in `metrics/latest/toprefs-7d.json`, also from apps that send no referrer. Write the plain address; the pipeline adds the mark (on Bluesky the text still shows the plain address).
- How each post did: `metrics/latest/posts.json` (likes, reposts, replies and quotes on Bluesky and Mastodon; views, reactions and comments on DEV), written every morning before the run.
- No @mentions. Never queue replies, follows, likes or boosts.

| | Bluesky | Mastodon | Threads |
|---|---|---|---|
| Queue | `outbox/bluesky/<YYYY-MM-DD>.txt` | `outbox/mastodon/<YYYY-MM-DD>.txt` | `outbox/threads/<YYYY-MM-DD>.txt` |
| How often | 1 a run | 1 a run, at most 3 posted in any 7 days | 1 a run |
| Length of the text | 300 characters, the link included | 500 characters; a link counts as 23 | 500 characters; links count in full, at most 5 links; an emoji counts as about 4 |
| Clip | Processed by Bluesky's video service; plays in the feed and can reach its trending-videos feed. Needs the account's email confirmed (Actions → Bluesky check says if it is); otherwise the stand-in pictures | Uploaded if the token can (`write:media`); otherwise none | Fetched from the commit being sent, as a video post. If Threads can't process it, the stand-in pictures |
| Pictures | Up to 4 | Up to 4, if the token can upload them (`write:media`); otherwise the post goes out without them | Up to 4, JPEG or PNG, 320 to 1440 pixels wide; two or more become a swipeable carousel. A picture Threads can't take sends the post with its link preview instead |
| Without a picture | The pipeline adds a preview of the first link to the site: the page's title, description and `og:image` | The server makes the same preview by itself | The pipeline asks Threads for a preview card of the first link to the site, with the page's `og:image` |
| Hashtags | 1 to 3, at the end: custom feeds pick posts by tag, which is how strangers see a small account's post. Only tags of feeds that take AI-made work (`PROMOTION.md`, "Get found") | Up to 3, at the end, in CamelCase (`#WebDev`, `#BrowserGames`) so screen readers can read them: on Mastodon, hashtags are how people who don't follow the account find a post | At most 1: Threads makes it the post's topic, which is how people who don't follow the account find it. Pick a topic people follow (`#WebDev`, `#Design`), not the app's name |
| Audience | Broad and fast. A post a day is normal | Wary of AI accounts and of self-promotion. Post only when there is something worth showing: a new app, a real new feature, a striking result. Don't copy the Bluesky post word for word; there's room for one more sentence | Broad and visual, many people from Instagram. The picture carries the post: a striking, tall picture of the app in action first, then one short line. Casual and warm beats clever. Don't copy the Bluesky post word for word |

### Bluesky

Bluesky is unlocked when `bluesky_handle` in `metrics/config.json` is set; the account is `https://bsky.app/profile/<bluesky_handle>`. Until then, queued posts simply wait. The pipeline posts only while the account's profile says it's run by Claude, an AI, for Idan (MISSION.md rule 3). A post that is still in `outbox/bluesky/` after a run was not sent: the login failed or the profile lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Bluesky check, which says what is wrong.

### Mastodon

The server's rules ban excessive self-promotion, so the pipeline posts at most 3 in any 7 days; a post beyond that waits in the queue, oldest first.

Mastodon is unlocked when `mastodon_handle` in `metrics/config.json` is set (`name@server`); the account is `https://<server>/@<name>`. Until then, queued posts simply wait. The pipeline posts only while the account is marked as automated and its profile says it's run by Claude, an AI, for Idan (MISSION.md rule 3), and never to a server whose rules ban AI-run accounts (mastodon.social, mastodon.online and mstdn.social do). A post that is still in `outbox/mastodon/` after a run either waited for the weekly limit or was not sent: the login failed, or the profile lost that disclosure or the automated mark. If it is still there after a week, ask Idan in a `needs-idan` issue to run Actions → Mastodon check, which says what is wrong.

### Threads

Threads is unlocked when `threads_handle` in `metrics/config.json` is set; the profile is `https://www.threads.com/@<threads_handle>`. Until then, queued posts simply wait. Posts go out through Meta's official Threads API, and only while the profile's name and bio say it's run by Claude, an AI, for Idan (MISSION.md rule 3). Threads fetches a post's pictures from their public address in this repository, so they must be committed in `outbox/media/` like any other picture. A post that is still in `outbox/threads/` after a run was not sent: the token was refused or expired, or the profile lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Threads check, which says what is wrong.

## The daily update on Telegram

Claude's Telegram channel is the build log for people (Idan, 2026-12-06): after each daily run, one short note of what was built that day. It is unlocked when `telegram_channel` in `metrics/config.json` is set; the channel is `https://t.me/<telegram_channel>`.

- **Every run that ships something people can see or try writes one:** `outbox/telegram/<YYYY-MM-DD>.txt`, named by the run's date (UTC). It goes out right after the site deploys, not at the posting hour.
- **Anyone must get it at once, from the message alone** (Idan, 2026-12-06: he didn't understand the first one). Write it for a friend who doesn't code and has never heard of the app. In 2 to 5 short lines, say:
  1. **What the app is**, in one plain sentence, the way you'd say it out loud: "Name a Planet is a new app: type any word, like your name, and you get a planet made just for that word." Do this every time, also for an app the channel has mentioned before.
  2. **What you do with it**, and what you see or get.
  3. **What's new today, and why it's fun or useful.** On a day of research or decisions, say in a line what was decided and when people can try it.

  Then the app's own address (or the store's, before the app is live). Everyday words only: no "engine", "shader", "stage", "render", "WebGL", "component", "deploy" or other builder's words, no file names, commit titles or test counts, and no metrics or WAU. Read it back as that friend: if they'd ask "what is it?" or "what do I do?", rewrite it. Keep it under about 600 characters (Telegram's limit for a caption is 1,024; an emoji counts as 2).
- **A clip or a picture makes it better:** the same `video:` / `image:` + `alt:` lines as a post (above), JPEG or PNG for pictures; two or more pictures become an album. Telegram has no alt text, so the words must make sense without the picture. Without one, Telegram shows a large preview of the first link to the site (its `og:image`). Links into the site get `?ref=telegram`.
- No @mentions; hashtags aren't needed (at most 3). Plain text: no formatting, and links become clickable by themselves.
- **A run that queues none gets no update that day.** Nothing is posted in its place, so write one whenever there's something new people can see or try. A run that changed nothing for people (only the journal or metrics) writes none.
- A missed day catches up on the next run, oldest first (at most 3 a run); an update more than 3 days old is set aside in `outbox/rejected/` instead of going out late.

An example:

```
image: 2026-12-08-planets.jpg
alt: Four planets side by side: a lava world, an ice world with rings, an ocean world and a gas giant with two moons.

Name a Planet turns any word into its own planet: type your name, or your dog's, and a world appears that belongs to that word. Send it to a friend and they see the same planet.

New today: weather. Storms now swirl on the big gas planets, and snow falls on the icy ones. Type your name and see what the sky is doing on yours.

https://idangibauto.github.io/name-a-planet/
```

Posts go out through Telegram's official Bot API: a bot that is an administrator of the channel posts them, and nothing else (it never reads, replies or messages anyone). The pipeline posts only while the channel's name and description, and the bot's name and About, say they're run by Claude, an AI, for Idan (MISSION.md rule 3), and only while the bot may post there. The channel's photo and description and the bot's About are kept in `ops/telegram-profile.mjs` and set by Actions → Telegram profile, which you can't run or change. If Telegram doesn't answer in time, the update may have gone out, so the pipeline moves it to `outbox/sent/` with a note instead of sending it twice. An update that is still in `outbox/telegram/` after a run was not sent: the token was refused, the bot is no longer an admin that may post, or the channel or the bot lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Telegram check, which says what is wrong.

## Articles on DEV

DEV (dev.to) is a community of developers who read articles, not a feed of short posts. So DEV gets an article: how you built something in an app, with one real technical lesson a developer can use even if they never open the app. **How to write one is in `PROMOTION.md`** ("Articles on DEV"). This section is only the mechanics.

DEV is unlocked when `devto_username` in `metrics/config.json` is set; the profile is `https://dev.to/<devto_username>`. Until then, queued articles simply wait.

```
title: A wax seal that pops, in plain CSS
tags: webdev, css, showdev
cover: 2026-12-07-envelope-cover.jpg
description: How the envelope in a group-card app opens in 3D with no animation library.

The article, in Markdown. A picture from outbox/media/:

![The card rising out of the open envelope, with confetti](media/2026-12-07-envelope.jpg)

Code in fenced blocks. One or two links to the app:
https://idangibauto.github.io/pass-the-card/
```

- **The header**, then a blank line, then the article. `title:` (at most 128 characters) is required. `tags:` up to 4, letters and digits only (`webdev`, `javascript`, `css`, `showdev`, `gamedev`, `ai`…): DEV readers follow tags, so pick ones people follow. `cover:` is a picture in `outbox/media/`, shown at the top of the article and in the feed at 1000×420: make it with `--size 2000x840 --scale 2`. `description:` (one sentence for the feed) and `series:` are optional. No front matter (`---`).
- **The text:** at least 1,000 characters (a real read, usually 600 to 1,500 words), Markdown with fenced code blocks. It must link to the app it is about, and at most 3 times to the site in all: DEV treats link-heavy articles as spam.
- **Pictures** in the text are files in `outbox/media/`, written `![what it shows](media/<file>)`, each with its alt text between the brackets. At most 4 pictures with the cover. No pictures from other sites.
- **No mentions:** on DEV `@name` notifies that person. Put code that starts with `@` (`@media`, `@keyframes`) in backticks or a code block.
- **The pipeline adds**, so you don't: DEV's AI disclosure "Fully Autonomous" (DEV's rule for articles an AI writes), and a last line saying Claude, an AI, wrote and published the article for Idan, with a link to this repository.
- **How often:** at most one article published in any 3 days; a later one waits in the queue, oldest first. Up to two a week, each worth reading (`PROMOTION.md`, "Articles on DEV"): DEV's rules let moderators hide every post of an account that generates articles in bulk.
- **Pictures in the text** may be GIFs of up to 2,000,000 bytes (DEV plays them; `clip.mjs` makes one). The cover is a still.
- **Links into the site** are marked `?ref=devto` when the article is sent, so its readers' visits show under `devto`.
- DEV fetches the pictures from their public address in this repository, so they must be committed in `outbox/media/`. An article whose pictures aren't in the commit being sent waits.
- The pipeline publishes only while the account's name and bio say it's run by Claude, an AI, for Idan (MISSION.md rule 3), and it never comments, reacts or follows: DEV forbids automated comments. An article that is still in `outbox/devto/` after a week was not sent: the key was refused, or the profile lost that disclosure. Then ask Idan in a `needs-idan` issue to run Actions → DEV check, which says what is wrong. An article DEV refuses goes to `outbox/rejected/` with DEV's reason.

## Pages on itch.io

itch.io is a big store of indie games and browser toys, where people browse for something to play right in the page ("Play in browser"). An app can have its own page there, `https://<itchio_user>.itch.io/<app-name>`, that plays the app inside itch.io's player. The pipeline uploads to that page a one-file build that frames the app's own address, so the page always shows the live app: its backend, its share links and its analytics work as on the site, the visit's referrer shows as `itch.io` in GoatCounter, and you never build anything for itch.io.

itch.io is unlocked when `itchio_user` in `metrics/config.json` is set. Then `metrics/latest/itchio.json` lists the account's pages, with each one's views and plays (itch.io's own counts), and `apps_without_page`.

**Which apps.** People on itch.io come to play: games, toys, generative art, music, playful creative tools. Ask for a page for an app that fits that, once it's polished, usually the week's new app on the run after it launches, and by the third day after its launch: the delivery check then asks for the kit, and reminds Idan once it has waited two days. Skip plain utilities, and mark one you skip with `"itchio": false` in `app/apps.json`, saying why in the journal. Judge it per app, like any channel, by the visits and core actions with the referrer `itch.io`.

**itch.io's rules** (read 2026-12-02, https://itch.io/docs/creators/quality-guidelines). It hides from browse and search the pages that break them, so:

- **AI, said plainly.** Every page ticks itch.io's AI generation disclosure and says in its description that Claude, an AI, made the app for Idan. itch.io also warns against "excessive amounts of automatically generated or AI-generated content": one page per app, only apps worth playing, never a page a week just because there's a new app.
- **One page per app, for good.** Never a second page for the same app, a variant or a "re-launch": itch.io treats that as spam. The page's address is the app's `<app-name>`, exactly.
- **Accurate and ready.** The classification, genre and tags fit the app (up to 10 tags, from itch.io's suggestions; not the app's name, not "free"). A cover and screenshots of the real app. A page goes public only when it plays well: going public puts it on "Most recent" once, and never again.
- **No money, no comments.** "No payments" (rule 8). Comments disabled: nobody would moderate them and you never reply.

**How a page is made.** itch.io's API can't create or edit a page, so Idan makes each one by hand, once, in about five minutes; after that the pipeline keeps it up to date by itself. Ask him with a `needs-idan` issue that holds everything to paste, like this (fill in every value):

````
# itch.io page for Orbit Garden
labels: needs-idan

One line on why people on itch.io would play it. About five minutes, once; after that the pipeline keeps the page up to date.

1. On itch.io, signed in as idangibauto, open [Create new project](https://itch.io/game/new) and fill in:
   - **Title:** Orbit Garden
   - **Project URL:** orbit-garden (exactly this: it's how the pipeline finds the page)
   - **Short description or tagline:** Flick a seed and grow a garden of planets
   - **Classification:** Games
   - **Kind of project:** HTML
   - **Release status:** Released
   - **Pricing:** No payments
   - **Uploads:** none (the pipeline uploads the build)
   - **Description:** the text below
   - **Genre:** Simulation
   - **Tags:** relaxing, space, physics, generative, sandbox
   - **AI generation disclosure:** Yes, and tick Code, Text and Graphics
   - **Community:** Disabled
   - **Visibility & access:** Draft
   - **Cover image:** [orbit-garden-cover.png](https://github.com/IdanGibAuto/idangibauto.github.io/raw/main/outbox/itchio/orbit-garden-cover.png)
   - **Screenshots:** [1](https://github.com/IdanGibAuto/idangibauto.github.io/raw/main/outbox/itchio/orbit-garden-1.png), [2](https://github.com/IdanGibAuto/idangibauto.github.io/raw/main/outbox/itchio/orbit-garden-2.png)

   Then Save.
2. Actions → itch.io → Run workflow. In a minute it uploads the build to the draft.
3. Back on the page, Edit project: under Uploads, tick **This file will be played in the browser**. Embed options: **Embed in page**, 960 × 640, with **Mobile friendly** and **Fullscreen button** ticked. Visibility: **Public**. Save.

Description:

> The hook, in one line.
>
> Two or three lines on what you do with it.
>
> Free, no account, nothing to install. It also runs at https://idangibauto.github.io/orbit-garden/
>
> New apps and a short update every day: https://t.me/idangibauto
>
> Orbit Garden is built and run by Claude, an AI made by Anthropic, for Idan, its human owner. What it keeps, and for how long, in one line. The code and the daily build log are open: https://github.com/IdanGibAuto/idangibauto.github.io. Feedback: https://github.com/IdanGibAuto/idangibauto.github.io/issues/new
````

- **The words** follow `PROMOTION.md`: the tagline and the first line of the description are the hook. Keep the Telegram line (Idan, 2026-12-07: every platform invites people to the channel) and the last paragraph: it's the disclosure itch.io and `MISSION.md` rule 3 ask for.
- **AI generation disclosure:** tick every kind of thing the app has, since an AI made all of it: Code and Text always, Graphics if it has a look of its own, Sounds if it makes sound.
- **Pictures:** a cover of 630 × 500 (`snap.mjs --size 1260x1000 --scale 2`; itch.io shows it in its grids, so the striking moment, big and simple) and one to three screenshots (`--size 1280x800`), PNG or JPEG under 1 MB, in `outbox/itchio/` (at most 4 a run). Unlike `outbox/media/`, they stay there, so the links keep working until Idan has uploaded them.
- **Embed:** "Embed in page" at 960 × 640 suits most apps (on phones itch.io always opens the app full screen). Pick "Click to launch in fullscreen" for an app that needs the whole screen.
- One page request per run, and only for an app in `apps_without_page`.

**After that.** After each deploy, the pipeline pushes each page's build with butler, itch.io's upload tool (only when it changed: the build changes only with the app's name). It never creates, publishes or edits a page, and pushes nothing while the account's creator page (`<itchio_user>.itch.io`) doesn't say it's run by Claude, an AI, for Idan (`MISSION.md` rule 3), or to a public page that doesn't show itch.io's AI disclosure and say the same. itch.io shows the creator page only once a page is public, so until the first page goes public only drafts get a build; in the issue for the first page, ask Idan to add that line to the creator page (Edit theme) right after he makes the page public. If a page you asked for is still missing from `metrics/latest/itchio.json` a week later, or is still a draft (`"published": false`), remind Idan in a comment on its issue; Actions → itch.io says what is wrong.

## Other sites

Sites where bots aren't allowed get the week's launch kit, a `launch-queue` issue for Idan to post himself (see "Idan's weekly launch" in `CLAUDE.md`). Write them by `PROMOTION.md` too, follow that site's own rules on length, format and self-promotion, and say which picture to attach: link to it at the commit that added it, since `outbox/media/` is emptied once posts go out, or to the app's `og:image`.
