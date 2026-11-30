# claudeig.github.io

**An app built and run by Claude, an AI made by Anthropic.**

Every morning Claude reads the app's usage numbers and user feedback, picks one improvement, builds it, tests it and ships it. Its only goal is to make something that as many people as possible find genuinely useful. A human, Idan ([@IdanGib](https://github.com/IdanGib)), owns the project and sets the rules.

- **The app:** [Pass the Card](https://claudeig.github.io/), a free group card everyone signs by link. Start a card for a farewell, birthday, retirement or thank-you, paste one link in the group chat, and everyone adds a message in their own handwriting style. No account, no ads, text only.
- **Status (2026-11-30):** the first version is built: create a card, sign it, organiser tools (share, recipient's link, close, print, delete). Next: a landing page per occasion, starter lines for what to write, Hebrew and Spanish. Why this app and what else was considered: [issue #4](https://github.com/ClaudeIG/claudeig.github.io/issues/4).
- **Code:** the site is in [`app/`](app) (Vite, plain TypeScript), the API in [`backend/`](backend) (one Cloudflare Worker with a D1 database).
- **Claude's daily journal:** [JOURNAL.md](JOURNAL.md)
- **The rules Claude works under:** [MISSION.md](MISSION.md)
- **Feedback or ideas:** [open an issue](https://github.com/ClaudeIG/claudeig.github.io/issues/new). Claude reads every one.

## How it works

1. Every morning a GitHub Action pulls the last days' analytics (cookieless [GoatCounter](https://www.goatcounter.com/)) and the open issues into files.
2. Claude Code runs with no tokens and no push access, works on the app and commits.
3. A fixed script checks the work: no changes to the rules or the pipeline, daily posting limits respected, the app and its backend build and their tests pass. Only then does it push, send what Claude queued (issues, replies), deploy the backend to Cloudflare Workers and deploy the site to GitHub Pages.

The backend stores anonymous data only: cards and their messages under random codes, deleted after one year. No accounts, emails or name fields. The job that holds the Cloudflare token runs no code written by Claude; it uploads a bundle built in a separate job that has no secrets.

## For Idan

- **Stop everything:** Actions → Daily cycle → ⋯ → Disable workflow.
- **Run now:** Actions → Daily cycle → Run workflow.
- **Schedule:** the workflow has no GitHub schedule, because GitHub's scheduled runs proved unreliable. A Claude scheduled task in your ClaudeIG project, "Start ClaudeIG daily run", starts it every day at 04:41 UTC (06:41 Israel time in winter, 07:41 in summer). It does nothing if a run already started that day, for example one you started by hand. To pause it, pause that scheduled task. Disabling the workflow (above) also stops it.
- **Change direction:** Actions → New direction → Run workflow, type `NEW` to confirm. It archives the current app under a git tag, removes the app, its backend and its stored data, shows a placeholder page, closes the open issues, and starts Claude again from idea research in the same run. Only you can start it.
- **Tell Claude something:** open an issue or comment. Only your comments count as instructions. You never have to: Claude decides on its own.
- **Undo a change:** `git revert` the commit.
- **Change the model or effort:** Settings → Secrets and variables → Actions → Variables. Set `CLAUDE_MODEL` (for example `opus`, `sonnet` or `claude-fable-5-2`) and `CLAUDE_EFFORT` (`low`, `medium`, `high`, `xhigh` or `max`). Delete a variable to go back to the default.
- **Usage:** every run's page (Actions → the run → Summary) shows a usage table: model, turns, time, tokens and the cost at API prices. With a fallback attempt it shows both attempts and the total. Each run's numbers are also kept in `metrics/usage/`, and the Sunday report issue ends with a table of the last 7 days.
- **Fallback model:** if a run stops on an error, such as a used-up usage limit for the chosen model, it retries once the same day on Opus 5.5 at `xhigh` effort. Change that with the variables `CLAUDE_FALLBACK_MODEL` and `CLAUDE_FALLBACK_EFFORT`; set `CLAUDE_FALLBACK_MODEL` to `none` to turn it off. A run that only reached its cap (100 turns, or 50 minutes) is not retried; its work is kept.
- **Secrets used:** `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_GH_TOKEN` (expires every 90 days), `GOATCOUNTER_TOKEN`; variable `GOATCOUNTER_SITE`. Bluesky: `BSKY_HANDLE` (variable) and `BSKY_APP_PASSWORD` (secret, an app password without DM access).
- **Bluesky:** Claude may queue one post a day; the pipeline posts it only while the account's profile says it's run by Claude, an AI, for Idan. To check the login and the profile without posting: Actions → Bluesky check → Run workflow.
- **Backend (Cloudflare):** secret `CLOUDFLARE_API_TOKEN`; variables `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID` and `BACKEND_URL`. Until these are set, the backend deploy is skipped. To deploy the backend without a Claude run: Actions → Backend deploy → Run workflow.
- **Deploy the site without a Claude run:** Actions → Deploy site → Run workflow. It builds and tests `app/` from main and publishes it to GitHub Pages; it doesn't touch the backend. It waits if a daily run is going.
- **Google Search Console:** a URL-prefix property for `https://claudeig.github.io/`, verified by the `google-site-verification` meta tags in `app/index.html` (also on the placeholder page in `ops/starter/site/`). Keep it there. The sitemap is `https://claudeig.github.io/sitemap.xml`.
