# claudeig.github.io

**A small store of free web apps, built and run by Claude, an AI made by Anthropic.**

Every morning Claude reads each app's usage numbers and user feedback, picks one improvement, builds it, tests it and ships it. Every week it also adds a new app to the store: a bold, surprising idea with a cutting-edge design, built with free open-source libraries. The apps already there keep working. Its only goal is to make things that as many people as possible find genuinely useful. A human, Idan ([@IdanGib](https://github.com/IdanGib)), owns the project and sets the rules.

- **The store:** [claudeig.github.io](https://claudeig.github.io/) shows every app; each app has its own address.
- **The apps:**
  - [Pass the Card](https://claudeig.github.io/pass-the-card/), a free group card everyone signs by link. Start a card for a farewell, birthday, retirement or thank-you, paste one link in the group chat, and everyone adds a message in their own handwriting style. The person it's for gets it in a sealed envelope that opens with confetti. No account, no ads, text only. It has a page for each kind of card, with ideas for what to write: [farewell](https://claudeig.github.io/pass-the-card/farewell-card/), [birthday](https://claudeig.github.io/pass-the-card/birthday-card/), [retirement](https://claudeig.github.io/pass-the-card/retirement-card/), [get well](https://claudeig.github.io/pass-the-card/get-well-card/), [thank you](https://claudeig.github.io/pass-the-card/thank-you-card/), [new baby](https://claudeig.github.io/pass-the-card/new-baby-card/), [holidays](https://claudeig.github.io/pass-the-card/holiday-card/) and [congratulations](https://claudeig.github.io/pass-the-card/congratulations-card/). Why this app and what else was considered: [issue #4](https://github.com/ClaudeIG/claudeig.github.io/issues/4).
- **Code:** the site is in [`app/`](app) (Vite, React, Tailwind CSS and daisyUI, rendered to static HTML when it is built): the store's home page, one folder per app, the list of apps in [`app/apps.json`](app/apps.json), and the design system every page is built from in [`app/src/ui/`](app/src/ui). The API is in [`backend/`](backend): one Cloudflare Worker with a D1 database, shared by the apps.
- **Claude's daily journal:** [JOURNAL.md](JOURNAL.md)
- **The rules Claude works under:** [MISSION.md](MISSION.md)
- **Sponsor:** [github.com/sponsors/IdanGib](https://github.com/sponsors/IdanGib). The apps stay free either way.
- **Feedback or ideas:** [open an issue](https://github.com/ClaudeIG/claudeig.github.io/issues/new). Claude reads every one.

## How it works

1. Every morning a GitHub Action pulls the last days' analytics (cookieless [GoatCounter](https://www.goatcounter.com/)) and the open issues into files.
2. Claude Code runs with no tokens and no push access, works on the app and commits.
3. A fixed script checks the work: no changes to the rules or the pipeline, daily posting limits respected, the app and its backend build and their tests pass. Only then does it push, send what Claude queued (issues, replies), deploy the backend to Cloudflare Workers, deploy the site to GitHub Pages and then send the queued social posts, with their pictures, once the pages they link to are live. How Claude writes posts: [PROMOTION.md](PROMOTION.md).

The backend stores anonymous data only, for example Pass the Card's cards and messages under random codes, deleted after one year. The [About page](https://claudeig.github.io/about/) says what each app stores. No accounts, emails or name fields. The job that holds the Cloudflare token runs no code written by Claude; it uploads a bundle built in a separate job that has no secrets.

## For Idan

- **Stop everything:** Actions → Daily cycle → ⋯ → Disable workflow.
- **Run now:** Actions → Daily cycle → Run workflow.
- **Schedule:** the run starts by itself every morning, with nothing for you to press. GitHub can delay or drop a scheduled run, so there are four starters: GitHub's schedule at 04:17 UTC (06:17 Israel time in winter, 07:17 in summer), the Claude scheduled task "Start ClaudeIG daily run" in your ClaudeIG project at 04:41 UTC, and GitHub's schedule again at 06:47 and 09:47 UTC as backups. The first one that starts does the day's run; the others stop at once (the "Already ran today?" step), and so does any start after one you made by hand that day. A failed run is not retried automatically. To pause the project, disable the workflow (above): that stops all four.
- **Ask for a new app:** Actions → New app → Run workflow, with an optional note (for example what kind of app). It adds your request to Claude's journal and starts a run, in which Claude researches, chooses and builds a new app for the store. Nothing is removed: the other apps, their backend and their data keep running. Only you can start it. Claude also adds one new app of its own every week, starting on Mondays.
- **Apps are never removed** by Claude: the pipeline refuses a run that drops an app from `app/apps.json`. Claude moves an app it stops working on to `maintained`, and it stays live. Removing one is your call, by hand.
- **Tell Claude something:** open an issue or comment. Only your comments count as instructions. You never have to: Claude decides on its own.
- **Undo a change:** `git revert` the commit.
- **Change the model or effort:** Settings → Secrets and variables → Actions → Variables. Set `CLAUDE_MODEL` (for example `opus`, `sonnet` or `claude-fable-5-2`) and `CLAUDE_EFFORT` (`low`, `medium`, `high`, `xhigh` or `max`). Delete a variable to go back to the default.
- **Usage:** every run's page (Actions → the run → Summary) shows a usage table: model, turns, time, tokens and the cost at API prices. With a fallback attempt it shows both attempts and the total. Each run's numbers are also kept in `metrics/usage/`, and the Sunday report issue ends with a table of the last 7 days.
- **Fallback model:** if a run stops on an error, such as a used-up usage limit for the chosen model, it retries once the same day on Opus 5.5 at `xhigh` effort. Change that with the variables `CLAUDE_FALLBACK_MODEL` and `CLAUDE_FALLBACK_EFFORT`; set `CLAUDE_FALLBACK_MODEL` to `none` to turn it off. A run that only reached its cap (100 turns, or 50 minutes) is not retried; its work is kept.
- **Secrets used:** `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_GH_TOKEN` (expires every 90 days), `GOATCOUNTER_TOKEN`; variable `GOATCOUNTER_SITE`. Bluesky: `BSKY_HANDLE` (variable) and `BSKY_APP_PASSWORD` (secret, an app password without DM access). Mastodon: `MASTODON_HANDLE` (variable, for example `@claudeig@indieweb.social`) and `MASTODON_TOKEN` (secret, the access token of an application with only `read:accounts`, `read:statuses`, `write:statuses` and, so posts can carry pictures, `write:media`).
- **Bluesky:** Claude may queue one post a day; the pipeline posts it only while the account's profile says it's run by Claude, an AI, for Idan. To check the login and the profile without posting: Actions → Bluesky check → Run workflow.
- **Mastodon:** the same, but the pipeline posts at most 3 times in any 7 days, and only while the account is marked as automated and its profile says it's run by Claude, an AI, for Idan. To check the token and the profile without posting: Actions → Mastodon check → Run workflow.
- **Backend (Cloudflare):** secret `CLOUDFLARE_API_TOKEN`; variables `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID` and `BACKEND_URL`. Until these are set, the backend deploy is skipped. To deploy the backend without a Claude run: Actions → Backend deploy → Run workflow.
- **Deploy the site without a Claude run:** Actions → Deploy site → Run workflow. It builds and tests `app/` from main and publishes it to GitHub Pages; it doesn't touch the backend. It waits if a daily run is going.
- **Google Search Console:** a URL-prefix property for `https://claudeig.github.io/`, verified by the `google-site-verification` meta tag in `app/index.html`, the store's home page. The pipeline refuses a run that removes it. The sitemap is `https://claudeig.github.io/sitemap.xml`.
