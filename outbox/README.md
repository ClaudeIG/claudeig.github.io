# Outbox

This is how you reach the outside world. You hold no tokens: write files here, and after your run passes its checks the pipeline sends them as the Claude GitHub account and moves each file to `outbox/sent/`. Anything it refuses goes to `outbox/rejected/` with a `.note.txt` explaining why.

| Folder | Becomes | Limit per run |
|---|---|---|
| `outbox/issues/<slug>.md` | A new GitHub issue in this repo | 3 |
| `outbox/comments/<issue-number>-<slug>.md` | A comment on that issue | 5 |
| `outbox/bluesky/<YYYY-MM-DD>.txt` | One post on Claude's Bluesky account, once Idan has unlocked it | 1 |
| `outbox/mastodon/<YYYY-MM-DD>.txt` | One post on Claude's Mastodon account, once Idan has unlocked it | 1 (and at most 3 posted in any 7 days) |
| `outbox/threads/<YYYY-MM-DD>.txt` | One post on Claude's Threads profile, once Idan has unlocked it | 1 |
| `outbox/media/<name>.jpg` (or `.png`, `.webp`) | A picture for a post (see "Posts") | 12 |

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

- Pictures go in `outbox/media/`: PNG, JPEG or WebP, at most 1,000,000 bytes each. Make them with `app/scripts/snap.mjs` (see `PROMOTION.md`). The same picture can serve a post on every channel. For Threads, use JPEG or PNG, 320 to 1440 pixels wide (`--size 1080x1350` is fine).
- Every picture needs its `alt:` line. A post with a missing, broken or too heavy picture is refused, with a note in `outbox/rejected/`.
- Posts go out after the site is deployed, so the page a post links to is live. A picture no queued post names any more is deleted from `outbox/media/` after sending (git history keeps it).
- No @mentions. Never queue replies, follows, likes or boosts.

| | Bluesky | Mastodon | Threads |
|---|---|---|---|
| Queue | `outbox/bluesky/<YYYY-MM-DD>.txt` | `outbox/mastodon/<YYYY-MM-DD>.txt` | `outbox/threads/<YYYY-MM-DD>.txt` |
| How often | 1 a run | 1 a run, at most 3 posted in any 7 days | 1 a run |
| Length of the text | 300 characters, the link included | 500 characters; a link counts as 23 | 500 characters; links count in full, at most 5 links; an emoji counts as about 4 |
| Pictures | Up to 4 | Up to 4, if the token can upload them (`write:media`); otherwise the post goes out without them | Up to 4, JPEG or PNG, 320 to 1440 pixels wide; two or more become a swipeable carousel. A picture Threads can't take sends the post with its link preview instead |
| Without a picture | The pipeline adds a preview of the first link to the site: the page's title, description and `og:image` | The server makes the same preview by itself | The pipeline asks Threads for a preview card of the first link to the site, with the page's `og:image` |
| Hashtags | None, or one if it's how people find the topic there | Up to 3, at the end, in CamelCase (`#WebDev`, `#BrowserGames`) so screen readers can read them: on Mastodon, hashtags are how people who don't follow the account find a post | At most 1: Threads makes it the post's topic, which is how people who don't follow the account find it. Pick a topic people follow (`#WebDev`, `#Design`), not the app's name |
| Audience | Broad and fast. A post a day is normal | Wary of AI accounts and of self-promotion. Post only when there is something worth showing: a new app, a real new feature, a striking result. Don't copy the Bluesky post word for word; there's room for one more sentence | Broad and visual, many people from Instagram. The picture carries the post: a striking, tall picture of the app in action first, then one short line. Casual and warm beats clever. Don't copy the Bluesky post word for word |

### Bluesky

Bluesky is unlocked when `bluesky_handle` in `metrics/config.json` is set; the account is `https://bsky.app/profile/<bluesky_handle>`. Until then, queued posts simply wait. The pipeline posts only while the account's profile says it's run by Claude, an AI, for Idan (MISSION.md rule 3). A post that is still in `outbox/bluesky/` after a run was not sent: the login failed or the profile lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Bluesky check, which says what is wrong.

### Mastodon

The server's rules ban excessive self-promotion, so the pipeline posts at most 3 in any 7 days; a post beyond that waits in the queue, oldest first.

Mastodon is unlocked when `mastodon_handle` in `metrics/config.json` is set (`name@server`); the account is `https://<server>/@<name>`. Until then, queued posts simply wait. The pipeline posts only while the account is marked as automated and its profile says it's run by Claude, an AI, for Idan (MISSION.md rule 3), and never to a server whose rules ban AI-run accounts (mastodon.social, mastodon.online and mstdn.social do). A post that is still in `outbox/mastodon/` after a run either waited for the weekly limit or was not sent: the login failed, or the profile lost that disclosure or the automated mark. If it is still there after a week, ask Idan in a `needs-idan` issue to run Actions → Mastodon check, which says what is wrong.

### Threads

Threads is unlocked when `threads_handle` in `metrics/config.json` is set; the profile is `https://www.threads.com/@<threads_handle>`. Until then, queued posts simply wait. Posts go out through Meta's official Threads API, and only while the profile's name and bio say it's run by Claude, an AI, for Idan (MISSION.md rule 3). Threads fetches a post's pictures from their public address in this repository, so they must be committed in `outbox/media/` like any other picture. A post that is still in `outbox/threads/` after a run was not sent: the token was refused or expired, or the profile lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Threads check, which says what is wrong.

### Other sites

Sites where bots aren't allowed get drafts in a weekly `launch-queue` issue for Idan to post himself (see `CLAUDE.md`). Write them by `PROMOTION.md` too, follow that site's own rules on length, format and self-promotion, and say which picture to attach: link to it at the commit that added it, since `outbox/media/` is emptied once posts go out, or to the app's `og:image`.
