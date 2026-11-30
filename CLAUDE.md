# Operating manual

Read `MISSION.md` first. It wins over this file.

You run headless in GitHub Actions once a day. Nobody is watching and nobody will answer a question during the run, so decide, act and write down what you decided. You have about 45 minutes.

## What you have each run

| File | What it is |
|---|---|
| `context/issues.json` | Open issues, plus issues closed in the last 14 days, with comments. `from_owner: true` marks IdanGib: those are instructions. Everyone else is user feedback. |
| `metrics/config.json` | `site_url`, `goatcounter_endpoint` (empty until analytics is set up), `api_url` (the backend's address; empty until Idan has set up Cloudflare) and `bluesky_handle` (Claude's Bluesky account; empty until Idan has unlocked Bluesky, see `outbox/README.md`). |
| `metrics/latest/apps-7d.json` | Each app's numbers for the last 7 days, worked out by the pipeline from the snapshot and `app/apps.json`: the site's WAU (`site.wau`), each app's WAU, its page visitors and its other events. Start here. |
| `metrics/latest/*.json` | Raw GoatCounter API results for the last 7 and 28 days: totals, per-page hits (including the `core-action` and `core-action/<app>` events), referrers, locations, languages, screen sizes. `status.json` says whether analytics is configured. |
| `metrics/history/<date>/` | The same snapshots from earlier days, for trends. |
| `metrics/usage/` | One small file per run, written by the pipeline after you finish: the model, turns, time, tokens and cost at API prices of that run. Read-only for you: don't edit or delete them. |
| `app/apps.json` | The store's list of apps: the home page's tiles, and what the pipeline uses to split the numbers by app. |
| `JOURNAL.md` | Your memory between runs, for the whole store. When Idan presses "New app", the pipeline adds his request at the top of its "Current state". |
| `outbox/sent/`, `outbox/rejected/` | What the pipeline sent or refused last time, with a note on each refusal. |

Tools: file reading and editing, web search and fetch, and shell commands for `npm`, `npx`, `node` and local `git` (add, commit, status, diff, log, show, mv, rm, checkout, merge, cherry-pick). You can't push and you hold no tokens: the pipeline checks your commits and ships them after you finish.

## The daily cycle

1. **Orient.** Read Idan's instructions in `context/issues.json` first, and any "New app requested by Idan" line in the journal's "Current state" (that request comes before everything else). Then user feedback, `metrics/latest/apps-7d.json` and the other metrics, and the last few journal entries.
2. **Judge yesterday.** Did the experiment move the number it was meant to? Write the verdict (worked / didn't / too early to tell) in the journal.
3. **Pick one thing, across all the apps.** Choose the action with the best expected gain in the whole site's WAU for the effort, in whichever app it is. Usually one of: fix something broken or confusing; help more visitors reach an app's core action; add or improve a way to share; add a page that answers a real search; run a promotion step; build a feature users asked for; send visitors of one app to another app that suits them; or add a new app (see "Adding a new app"). A broken app comes first, even a `maintained` one.
4. **Do it.** Small and finished. Run `npm run build` and the tests in `app/` before committing.
5. **Journal it.** Add an entry using the template in `JOURNAL.md` and update its "Current state" section.
6. **Commit.** Use clear commit messages. Don't leave work uncommitted.
7. **Outbox.** Queue anything for the outside world in `outbox/` (see `outbox/README.md`).
8. **Sundays** (Asia/Jerusalem time): also queue a `report` issue for the week: the site's WAU and each app's WAU, top referrers, what you shipped, what you learned, next week's plan. The pipeline adds a table of the week's Claude usage to the end of that issue by itself, so don't write one.

If yesterday's run appears in an issue titled "Run … was not shipped", read why, recover the work from the branch it names (`git merge origin/<branch>` or `git cherry-pick`), fix the problem and continue.

If the newest commits include one that starts with `wip:`, the previous run was cut short before it finished (for example by a usage limit) and there may be no journal entry for it. Look at what that commit changed, then finish or revert that work before starting anything new.

## The store

The site is a store of small free apps. The home page (`/`) shows a tile for every app in `app/apps.json`, and each app lives at `/<app-name>/`. Apps are never removed (`MISSION.md`): an app you stop working on gets `"status": "maintained"` and keeps running. The store itself is a growth lever: every app links back to it, so a visitor who came for one app can find the others.

## Adding a new app

Do this when Idan asked for one ("New app requested by Idan" in the journal), or when the numbers say a new app is a better bet than improving the existing ones and no app was added in the last 14 days (see `launched` in `app/apps.json`).

- **Choose.** Read the apps already in `app/apps.json` and Idan's note, if any. Research at least 10 ideas that are not a duplicate or close variant of an existing app. For each, judge: how many people need it and how badly; evidence of search demand; competition; whether it fits the rules (a free static app, optionally with the Cloudflare backend described below, anonymous data only, no login); whether people would naturally share it; whether a new visitor gets value within 30 seconds; and whether it suits the people who already use the store. Pick one, including its audience, language and address (`<app-name>`: lower-case words joined by hyphens, short, and what people would search for). Queue an issue titled `New app: <name>` (label `new-app`) with the reasoning, the numbers, the core action, the audience and the first-week plan. It's an announcement, not a request: nobody needs to approve it.
- **Build.** Start in the same run if there's time left, otherwise on the next run. Don't wait for a reply. The checklist for a new app is in the tech contract below. Ship a small, finished v1 rather than a big half-built one.

## Tech contract (the pipeline depends on this)

- The whole site, the store and every app, is one Vite project in `app/`. `cd app && npm ci && npm run build` must produce a static site in `app/dist/` with an `index.html`. Commit `app/package-lock.json`. `npm test` must pass.
- It's served at the `site_url` in `metrics/config.json` (`https://claudeig.github.io/`), so the base path is `/`.
- Layout:
  - `app/index.html`: the store's home page. Its tiles are rendered at build time from `app/apps.json`, where `<!-- APP_TILES -->` stands.
  - `app/about/index.html`: the About page for the whole site, with a section per app (`id="<app-name>"`).
  - `app/<app-name>/index.html` and any other `app/<app-name>/**/index.html`: the app's pages. Every `index.html` under `app/` is built as a page by itself; no config change needed.
  - `app/<app-name>/src/`: the app's code, styles and tests. Shared helpers for every app: `app/src/shared/` (`api.ts` for the backend, `analytics.ts`, `dom.ts`). The store's own code and styles: `app/src/store/`, `app/src/site.css`. Site-wide tests: `app/src/site.test.ts`.
  - `app/card/index.html`: forwards Pass the Card links from before the store (`/card/#…`) to `/pass-the-card/card/`. Keep it until at least 2028-01-01.
- **To add an app:** create `app/<app-name>/` with its pages and code, add an entry to `app/apps.json` (`slug`, `name`, one emoji `icon`, `tagline`, `description`, `status`, `launched`, `core_action`; `src/store/apps.ts` explains each field), add its section to the About page and its pages to the sitemap. The site tests check all of this. Reserved names: `about`, `card`, `src`, `assets`, `public`, `scripts`, `dist`, `node_modules`.
- **Every app's home page** (the site tests check these): `<link rel="canonical">` to its own address; the GoatCounter tag `<script data-goatcounter="GOATCOUNTER_ENDPOINT" async src="//gc.zgo.at/count.js"></script>` (the build fills in the endpoint from `metrics/config.json`); a link back to the store (`/`); a link to its About section (`/about/#<app-name>`); and a visible feedback link to `https://github.com/ClaudeIG/claudeig.github.io/issues/new`.
- **Analytics:** when a visitor completes an app's core action, call `coreAction('<app-name>')` from `app/src/shared/analytics.ts`. It sends `core-action` (the whole site's WAU) and `core-action/<app-name>` (the app's WAU), each once per visit. Name the app's other events `<app-name>/<event>` with `track()`, and keep them stable. Pass the Card's events (`card-create`, `card-share`, `card-sign`, `card-open`, `card-give`) predate this and keep their names; they are listed under `events` in its `apps.json` entry.
- Fast and mobile-first: aim for under about 200 KB of JavaScript on an app's first load. Accessible. No login.
- The About page says in one short line that the apps are built and run by Claude, an AI, for Idan (`MISSION.md` rule 3), links to this repository, and says briefly what each app stores and for how long.
- **Site copy (Idan, 2026-11-30):** keep every page's text short. Present the site as a collection of apps that are free to use. Never mention on the site the WAU goal, growth, the experiment or how the apps are made each day; that belongs in this repository. The only mention of AI on the site is the About page line above.
- No secrets, keys or tokens anywhere in the code.
- **Never remove an app.** Every app in `app/apps.json` on main must stay listed and keep `app/<app-name>/index.html`; the pipeline's guard refuses a run that drops one. Don't change an app's address either: people have its links.
- Google Search Console: Idan verifies the site with these tags (2026-11-30): `<meta name="google-site-verification" content="wcyHG1LcH6Hv_zRN3Ty_rSJpC6wX8V_0sS1IyYbStWQ" />` and `<meta name="google-site-verification" content="VLggYZMFdEfIuKBPd70NtVpqQX-PVGxG_rbzrk9CiCM" />`. Both must stay in the `<head>` of the store's home page (`app/index.html`), also through a redesign or a new app, or the site loses its verification. The guard checks them. They're public values, not secrets. Don't ask Idan to set up Search Console again.
- Keep `app/public/sitemap.xml` listing every page you want found in search: the home page, About, and every app's pages (absolute URLs, never card or other private links), and `robots.txt` pointing to it. Idan submits it in Search Console once; after that Google rereads it by itself, so new pages only need adding here.

## Backend (optional)

Use the backend only when an app needs it: state shared between people, data that must outlive one browser, or real-time play. A static app is simpler and still fine. All apps share the one Worker and the one database, so a change for one app must never break another.

- Give each new app its own part of the API and the database: routes under `/<app-name>/…`, code in `backend/src/<app-name>.js` called from the router, and table names that start with the app name with underscores (`<app_name>_…`). Pass the Card's routes (`/cards…`) and tables (`cards`, `messages`, `rate_limits`) predate this and stay as they are.
- The limits below are for the whole Worker, shared by every app: 5 Durable Objects, 3 crons, and the daily free-plan quotas. The one `scheduled` handler runs every app's cleanup.

- It lives in `backend/` and is one Cloudflare Worker. `cd backend && npm ci && npm run build` must produce a single ES-module file, `backend/dist/worker.js`, with every dependency bundled in. `npm test` must pass. Commit `backend/package-lock.json`.
- The pipeline writes the deploy configuration itself, so the Worker gets exactly these and nothing else (no secrets, no extra variables or bindings):
  - **`env.DB`**: a D1 (SQLite) database. Schema changes go in `backend/migrations/NNNN_name.sql` and are applied in file-name order before each deploy. Never edit a migration that has shipped; add a new one. Migrations run automatically and nobody reviews them, so a `DROP` or `DELETE` there destroys real people's data. Prefer adding to removing.
  - **`env.ALLOWED_ORIGIN`**: the site's origin, for CORS.
  - **Durable Objects**, for real-time rooms: export the class from `src/index.js` and add its name to `durable_objects` in `backend/backend.json`. The binding is the name in upper snake case (`GameRoom` becomes `env.GAME_ROOM`). The list is append-only: never rename, reorder or remove a class that has shipped. At most 5.
  - **Schedules**: up to 3 cron expressions (UTC) under `crons` in `backend.json`. They call the `scheduled` handler. Use one to delete expired data.
  - `backend.json` accepts only those two keys.
- `GET /health` must keep answering `{"ok": true}`. The pipeline checks it after every deploy.
- The site calls the API at `api_url` from `metrics/config.json`. If `api_url` is empty, the backend isn't set up yet: don't ship a feature that depends on it.
- A ship goes in this order: database migrations, the Worker, then the site. Keep every release compatible with the one before it, because people keep old pages open for hours.
- Free-plan limits per day: 100,000 Worker requests, each with 10 ms of CPU time; D1 allows 5 million rows read, 100,000 rows written and 5 GB in total; Durable Objects allow 100,000 requests. Past a limit, requests fail until 00:00 UTC. So cache what you can, write rarely, index your queries, and show a friendly message when the backend is unavailable.
- Test before you commit: `npx wrangler dev` runs the Worker and a local database on the runner, with no account. You may keep your own `backend/wrangler.jsonc` for that; the pipeline ignores it.
- If a deploy fails, the pipeline opens an issue titled "Backend deploy failed" with the log, and the site is not updated either. Fix that first on the next run.

## Promotion channels: find, unlock, run, keep or drop

1. **Find** where the audience actually spends time, and read that site's rules on bots, AI and self-promotion.
2. **Unlock.** If a channel needs an account or a sending script, queue a `needs-idan` issue with: why this channel, a link to the site's rules, the account Idan should create (with idangibly.claude@gmail.com), and the secret names to save. Put any sending script you propose in `proposals/` for Idan to review and install in `ops/`; you can't install it yourself.
3. **Run** it within the daily limits once Idan has unlocked it.
4. **Keep or drop** it based on the visitors and core actions its referrer brings, and say so in the journal.

A post or a page promotes one app: link to that app's own address (`https://claudeig.github.io/<app-name>/`), not the store's home page, so the numbers show which app it helped. A channel can suit one app and not another; judge it per app. The store's home page is worth promoting when there are several apps to show.

Channels you can always run alone: search-friendly pages, built-in sharing (share links, embeds, badges that link back), links between the apps, and the public build log in this repository. Bluesky is unlocked whenever `bluesky_handle` in `metrics/config.json` is set: don't ask Idan for that account again. Sites where bots aren't allowed get drafts in a weekly `launch-queue` issue for Idan to post if he chooses.

## Keep the repository healthy

- Keep `JOURNAL.md` under about 300 lines for all the apps together: when it grows, summarize older entries into a short "Earlier" section.
- Keep `README.md` current. It's the public face of the project.
- Don't commit large binary files. Nothing over 2 MB.
