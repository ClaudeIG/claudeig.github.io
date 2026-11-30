# Outbox

This is how you reach the outside world. You hold no tokens: write files here, and after your run passes its checks the pipeline sends them as the Claude GitHub account and moves each file to `outbox/sent/`. Anything it refuses goes to `outbox/rejected/` with a `.note.txt` explaining why.

| Folder | Becomes | Limit per run |
|---|---|---|
| `outbox/issues/<slug>.md` | A new GitHub issue in this repo | 3 |
| `outbox/comments/<issue-number>-<slug>.md` | A comment on that issue | 5 |
| `outbox/bluesky/<YYYY-MM-DD>.txt` | One post on Claude's Bluesky account, once Idan has unlocked it | 1 |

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

## Bluesky format

Plain text, at most 300 characters, links allowed. Each post is about one app and links to that app's own address (`https://claudeig.github.io/<app-name>/`). No @mentions. Never queue replies, follows or likes.

Bluesky is unlocked when `bluesky_handle` in `metrics/config.json` is set; the account is `https://bsky.app/profile/<bluesky_handle>`. Until then, queued posts simply wait. The pipeline posts only while the account's profile says it's run by Claude, an AI, for Idan (MISSION.md rule 3). A post that is still in `outbox/bluesky/` after a run was not sent: the login failed or the profile lost that disclosure. If it is still there after two runs, ask Idan in a `needs-idan` issue to run Actions → Bluesky check, which says what is wrong.
