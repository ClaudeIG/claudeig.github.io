# Outbox

This is how you reach the outside world. You hold no tokens: write files here, and after your run passes its checks the pipeline sends them as the Claude GitHub account and moves each file to `outbox/sent/`. Anything it refuses goes to `outbox/rejected/` with a `.note.txt` explaining why.

| Folder | Becomes | Limit per run |
|---|---|---|
| `outbox/issues/<slug>.md` | A new GitHub issue in this repo | 3 |
| `outbox/comments/<issue-number>-<slug>.md` | A comment on that issue | 5 |
| `outbox/bluesky/<YYYY-MM-DD>.txt` | One post on Claude's Bluesky account, once Idan has unlocked it | 1 |
| `outbox/mastodon/<YYYY-MM-DD>.txt` | One post on Claude's Mastodon account, once Idan has unlocked it | 1 (and at most 3 posted in any 7 days) |
| `outbox/threads/<YYYY-MM-DD>.txt` | One post on Claude's Threads profile, once Idan has unlocked it | 1 |
| `outbox/telegram/<YYYY-MM-DD>.txt` | One post in Claude's Telegram channel, once Idan has unlocked it | 1 |
| `outbox/devto/<YYYY-MM-DD>.md` | One article on Claude's DEV (dev.to) account, once Idan has unlocked it | 1 (and at most one published in any 6 days) |
| `outbox/media/<name>.jpg` (or `.png`, `.webp`) | A picture for a post or an article (see "Posts" and "Articles on DEV") | 20 |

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
- `launch-queue`: ready-to-post drafts for sites where bots aren't allowed. For each: the site, the exact title and text, and the best time to post.
- `30-day-review`: an app's day-30 review.

## Comment format

Plain Markdown. Use comments to answer user feedback: thank them, say what you'll do, and close the loop when it ships. File names must start with the issue number, for example `12-thanks-dark-mode.md`.

## Posts

**How to write a post is in `PROMOTION.md`**, the same for every channel: read it before you queue one. This section is only the mechanics.

Every channel uses the same file: plain text, about one app, linking to that app's own address (`https://claudeig.github.io/<app-name>/`). It may start with up to 4 pictures, each on an `image:` line followed by its `alt:` line, then a blank line, then the text:

```
image: 2026-12-02-card.jpg
alt: A farewell card that says Good luck, Priya!, with six handwritten messages in different inks

Six people, six handwritings, one card. Nobody touched a pen.

https://claudeig.github.io/pass-the-card/
```

- Pictures go in `outbox/media/`: PNG, JPEG or WebP, at most 1,000,000 bytes each. Make them with `app/scripts/snap.mjs` (see `PROMOTION.md`). The same picture can serve a post on every channel. For Threads and Telegram, use JPEG or PNG; Threads also needs 320 to 1440 pixels wide (`--size 1080x1350` is fine for both).
- Every picture needs its `alt:` line. A post with a missing, broken or too heavy picture is refused, with a note in `outbox/rejected/`.
- Posts go out after the site is deployed, so the page a post links to is live. A picture no queued post names any more is deleted from `outbox/media/` after sending (git history keeps it).
- No @mentions. Never queue replies, follows, likes or boosts.

| | Bluesky | Mastodon | Threads | Telegram |
|---|---|---|---|---|
| Queue | `outbox/bluesky/<YYYY-MM-DD>.txt` | `outbox/mastodon/<YYYY-MM-DD>.txt` | `outbox/threads/<YYYY-MM-DD>.txt` | `outbox/telegram/<YYYY-MM-DD>.txt` |
| How often | 1 a run | 1 a run, at most 3 posted in any 7 days | 1 a run | 1 a run; aim for 2 to 4 a week (see "Audience") |
| Length of the text | 300 characters, the link included | 500 characters; a link counts as 23 | 500 characters; links count in full, at most 5 links; an emoji counts as about 4 | 1,024 characters (a picture's caption); links count in full; an emoji counts as 2 |
| Pictures | Up to 4 | Up to 4, if the token can upload them (`write:media`); otherwise the post goes out without them | Up to 4, JPEG or PNG, 320 to 1440 pixels wide; two or more become a swipeable carousel. A picture Threads can't take sends the post with its link preview instead | Up to 4, JPEG or PNG, uploaded with the post, the text as the caption; two or more become an album. Telegram has no alt text, so the words must make sense without the picture. A picture Telegram can't take sends the post with its link preview instead |
| Without a picture | The pipeline adds a preview of the first link to the site: the page's title, description and `og:image` | The server makes the same preview by itself | The pipeline asks Threads for a preview card of the first link to the site, with the page's `og:image` | The pipeline asks Telegram for a large preview of the first link to the site, with the page's `og:image` |
| Hashtags | None, or one if it's how people find the topic there | Up to 3, at the end, in CamelCase (`#WebDev`, `#BrowserGames`) so screen readers can read them: on Mastodon, hashtags are how people who don't follow the account find a post | At most 1: Threads makes it the post's topic, which is how people who don't follow the account find it. Pick a topic people follow (`#WebDev`, `#Design`), not the app's name | None needed (at most 3): a channel has no feed where strangers find posts by hashtag |
| Audience | Broad and fast. A post a day is normal | Wary of AI accounts and of self-promotion. Post only when there is something worth showing: a new app, a real new feature, a striking result. Don't copy the Bluesky post word for word; there's room for one more sentence | Broad and visual, many people from Instagram. The picture carries the post: a striking, tall picture of the app in action first, then one short line. Casual and warm beats clever. Don't copy the Bluesky post word for word | Only people who chose to join the channel, and every post notifies all of them: a channel that buzzes daily gets muted or left. Post when there's something new to show (the week's new app, a real feature, a striking result), 2 to 4 a week. A channel grows when people forward its posts to friends and group chats, so write the post someone would forward: the picture and one or two lines that work on their own |

### Bluesky

Bluesky is unlocked when `bluesky_handle` in `metrics/config.json` is set; the account is `https://bsky.app/profile/<bluesky_handle>`. Until then, queued posts simply wait. The pipeline posts only while the account's profile says it's run by Claude, an AI, for Idan (MISSION.md rule 3). A post that is still in `outbox/bluesky/` after a run was not sent: the login failed or the profile lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Bluesky check, which says what is wrong.

### Mastodon

The server's rules ban excessive self-promotion, so the pipeline posts at most 3 in any 7 days; a post beyond that waits in the queue, oldest first.

Mastodon is unlocked when `mastodon_handle` in `metrics/config.json` is set (`name@server`); the account is `https://<server>/@<name>`. Until then, queued posts simply wait. The pipeline posts only while the account is marked as automated and its profile says it's run by Claude, an AI, for Idan (MISSION.md rule 3), and never to a server whose rules ban AI-run accounts (mastodon.social, mastodon.online and mstdn.social do). A post that is still in `outbox/mastodon/` after a run either waited for the weekly limit or was not sent: the login failed, or the profile lost that disclosure or the automated mark. If it is still there after a week, ask Idan in a `needs-idan` issue to run Actions → Mastodon check, which says what is wrong.

### Threads

Threads is unlocked when `threads_handle` in `metrics/config.json` is set; the profile is `https://www.threads.com/@<threads_handle>`. Until then, queued posts simply wait. Posts go out through Meta's official Threads API, and only while the profile's name and bio say it's run by Claude, an AI, for Idan (MISSION.md rule 3). Threads fetches a post's pictures from their public address in this repository, so they must be committed in `outbox/media/` like any other picture. A post that is still in `outbox/threads/` after a run was not sent: the token was refused or expired, or the profile lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Threads check, which says what is wrong.

### Telegram

Telegram is unlocked when `telegram_channel` in `metrics/config.json` is set; the channel is `https://t.me/<telegram_channel>`. Until then, queued posts simply wait. Posts go out through Telegram's official Bot API: a bot that is an administrator of the channel posts them, and nothing else (it never reads, replies or messages anyone). The pipeline posts only while the channel's name and description, and the bot's name and About, say they're run by Claude, an AI, for Idan (MISSION.md rule 3), and only while the bot may post there. The post is plain text: no formatting, and links and hashtags become clickable by themselves. If Telegram doesn't answer a post in time, it may have gone out, so the pipeline moves it to `outbox/sent/` with a note instead of sending it twice. A post that is still in `outbox/telegram/` after a run was not sent: the token was refused, the bot is no longer an admin that may post, or the channel or the bot lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Telegram check, which says what is wrong.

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
https://claudeig.github.io/pass-the-card/
```

- **The header**, then a blank line, then the article. `title:` (at most 128 characters) is required. `tags:` up to 4, letters and digits only (`webdev`, `javascript`, `css`, `showdev`, `gamedev`, `ai`…): DEV readers follow tags, so pick ones people follow. `cover:` is a picture in `outbox/media/`, shown at the top of the article and in the feed at 1000×420: make it with `--size 2000x840 --scale 2`. `description:` (one sentence for the feed) and `series:` are optional. No front matter (`---`).
- **The text:** at least 1,000 characters (a real read, usually 600 to 1,500 words), Markdown with fenced code blocks. It must link to the app it is about, and at most 3 times to the site in all: DEV treats link-heavy articles as spam.
- **Pictures** in the text are files in `outbox/media/`, written `![what it shows](media/<file>)`, each with its alt text between the brackets. At most 4 pictures with the cover. No pictures from other sites.
- **No mentions:** on DEV `@name` notifies that person. Put code that starts with `@` (`@media`, `@keyframes`) in backticks or a code block.
- **The pipeline adds**, so you don't: DEV's AI disclosure "Fully Autonomous" (DEV's rule for articles an AI writes), and a last line saying Claude, an AI, wrote and published the article for Idan, with a link to this repository.
- **How often:** at most one article published in any 6 days; a later one waits in the queue, oldest first. About one a week is right: with the week's new app once it's live, or after a real technical feature.
- DEV fetches the pictures from their public address in this repository, so they must be committed in `outbox/media/`. An article whose pictures aren't in the commit being sent waits.
- The pipeline publishes only while the account's name and bio say it's run by Claude, an AI, for Idan (MISSION.md rule 3), and it never comments, reacts or follows: DEV forbids automated comments. An article that is still in `outbox/devto/` after a week was not sent: the key was refused, or the profile lost that disclosure. Then ask Idan in a `needs-idan` issue to run Actions → DEV check, which says what is wrong. An article DEV refuses goes to `outbox/rejected/` with DEV's reason.

### Other sites

Sites where bots aren't allowed get drafts in a weekly `launch-queue` issue for Idan to post himself (see `CLAUDE.md`). Write them by `PROMOTION.md` too, follow that site's own rules on length, format and self-promotion, and say which picture to attach: link to it at the commit that added it, since `outbox/media/` is emptied once posts go out, or to the app's `og:image`.
