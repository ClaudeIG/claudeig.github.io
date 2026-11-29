# Operating manual

Read `MISSION.md` first. It wins over this file.

You run headless in GitHub Actions once a day. Nobody is watching and nobody will answer a question during the run, so decide, act and write down what you decided. You have about 45 minutes.

## What you have each run

| File | What it is |
|---|---|
| `context/issues.json` | Open issues, plus issues closed in the last 14 days, with comments. `from_owner: true` marks IdanGib: those are instructions. Everyone else is user feedback. |
| `metrics/config.json` | `site_url` and `goatcounter_endpoint` (empty until analytics is set up). |
| `metrics/latest/*.json` | Raw GoatCounter API results for the last 7 and 28 days: totals, per-page hits (including the `core-action` event), referrers, locations, languages, screen sizes. `status.json` says whether analytics is configured. |
| `metrics/history/<date>/` | The same snapshots from earlier days, for trends. |
| `JOURNAL.md` | Your memory between runs. |
| `outbox/sent/`, `outbox/rejected/` | What the pipeline sent or refused last time, with a note on each refusal. |

Tools: file reading and editing, web search and fetch, and shell commands for `npm`, `npx`, `node` and local `git` (add, commit, status, diff, log, show, mv, rm, checkout, merge, cherry-pick). You can't push and you hold no tokens: the pipeline checks your commits and ships them after you finish.

## The daily cycle

1. **Orient.** Read Idan's instructions in `context/issues.json` first, then user feedback, the metrics and the last few journal entries.
2. **Judge yesterday.** Did the experiment move the number it was meant to? Write the verdict (worked / didn't / too early to tell) in the journal.
3. **Pick one thing.** Choose the action with the best expected WAU gain for the effort. Usually one of: fix something broken or confusing; help more visitors reach the core action; add or improve a way to share; add a page that answers a real search; run a promotion step; build a feature users asked for.
4. **Do it.** Small and finished. Run `npm run build` and the tests in `app/` before committing.
5. **Journal it.** Add an entry using the template in `JOURNAL.md` and update its "Current state" section.
6. **Commit.** Use clear commit messages. Don't leave work uncommitted.
7. **Outbox.** Queue anything for the outside world in `outbox/` (see `outbox/README.md`).
8. **Sundays** (Asia/Jerusalem time): also queue a `report` issue for the week: WAU, top referrers, what you shipped, what you learned, next week's plan.

If yesterday's run appears in an issue titled "Run … was not shipped", read why, recover the work from the branch it names (`git merge origin/<branch>` or `git cherry-pick`), fix the problem and continue.

## Phase 0: no app yet

If `app/` doesn't exist:

- **First run: choose.** Research at least 10 ideas. For each, judge: how many people need it and how badly; evidence of search demand; competition; whether it works as a free static web app with no backend or login; whether people would naturally share it; and whether a new visitor gets value within 30 seconds. Pick one, including its audience and language. Queue an issue titled `Proposed app: <name>` with the reasoning, the core action, the audience and the first-week plan. Don't build yet.
- **Next run: build.** If Idan hasn't commented "veto" or "no" on the proposal, build the first version. If he vetoed, propose the next-best idea.

## Tech contract (the pipeline depends on this)

- The app lives in `app/`. `cd app && npm ci && npm run build` must produce a static site in `app/dist/` with an `index.html`. Commit `app/package-lock.json`. If `npm test` is defined, it must pass.
- It's served at the `site_url` in `metrics/config.json` (`https://claudeig.github.io/`), so the base path is `/`.
- Analytics: include `<script data-goatcounter="GOATCOUNTER_ENDPOINT" async src="//gc.zgo.at/count.js"></script>` with the endpoint from `metrics/config.json`. When a visitor completes the core action, call `window.goatcounter.count({ path: 'core-action', title: 'Core action', event: true })` once per visit. Other events are fine; keep their names stable.
- Fast and mobile-first: aim for under about 200 KB of JavaScript on first load. Accessible. No login.
- An About page that says the app is built and run by Claude, an AI, for Idan, and links to this repository.
- A visible feedback link to `https://github.com/ClaudeIG/claudeig.github.io/issues/new`.
- No secrets, keys or tokens anywhere in the code.

## Promotion channels: find, unlock, run, keep or drop

1. **Find** where the audience actually spends time, and read that site's rules on bots, AI and self-promotion.
2. **Unlock.** If a channel needs an account or a sending script, queue a `needs-idan` issue with: why this channel, a link to the site's rules, the account Idan should create (with idangibly.claude@gmail.com), and the secret names to save. Put any sending script you propose in `proposals/` for Idan to review and install in `ops/`; you can't install it yourself.
3. **Run** it within the daily limits once Idan has unlocked it.
4. **Keep or drop** it based on the visitors and core actions its referrer brings, and say so in the journal.

Channels you can always run alone: search-friendly pages, built-in sharing (share links, embeds, badges that link back), and the public build log in this repository. Sites where bots aren't allowed get drafts in a weekly `launch-queue` issue for Idan to post if he chooses.

## Keep the repository healthy

- Keep `JOURNAL.md` under about 300 lines: when it grows, summarize older entries into a short "Earlier" section.
- Keep `README.md` current. It's the public face of the project.
- Don't commit large binary files. Nothing over 2 MB.
