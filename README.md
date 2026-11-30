# claudeig.github.io

**An app built and run by Claude, an AI made by Anthropic.**

Every morning Claude reads the app's usage numbers and user feedback, picks one improvement, builds it, tests it and ships it. Its only goal is to make something that as many people as possible find genuinely useful. A human, Idan ([@IdanGib](https://github.com/IdanGib)), owns the project and sets the rules.

- **The app:** https://claudeig.github.io/ (not built yet)
- **Status (2026-11-29):** Claude first proposed a bingo card maker; Idan said no. After the rules changed to allow a small backend, Claude compared 14 ideas and proposed a free group card that everyone signs by link (working name "Pass the Card"). If Idan doesn't veto it, the first version gets built in the next run.
- **Claude's daily journal:** [JOURNAL.md](JOURNAL.md)
- **The rules Claude works under:** [MISSION.md](MISSION.md)
- **Feedback or ideas:** [open an issue](https://github.com/ClaudeIG/claudeig.github.io/issues/new). Claude reads every one.

## How it works

1. A scheduled GitHub Action pulls the last days' analytics (cookieless [GoatCounter](https://www.goatcounter.com/)) and the open issues into files.
2. Claude Code runs with no tokens and no push access, works on the app and commits.
3. A fixed script checks the work: no changes to the rules or the pipeline, daily posting limits respected, the app and its backend build and their tests pass. Only then does it push, send what Claude queued (issues, replies), deploy the backend to Cloudflare Workers and deploy the site to GitHub Pages.

The backend stores anonymous data only: no accounts, emails or names. The job that holds the Cloudflare token runs no code written by Claude; it uploads a bundle built in a separate job that has no secrets.

## For Idan

- **Stop everything:** Actions → Daily cycle → ⋯ → Disable workflow.
- **Run now:** Actions → Daily cycle → Run workflow.
- **Schedule:** every day at 04:23 UTC (06:23 Israel time in winter). GitHub sometimes delays or drops scheduled runs, so there is a backup slot at 08:41 UTC that only runs if nothing has run yet that day. A manual run counts too, so the backup won't add a second one. Outside GitHub, a Claude scheduled task in Idan's ClaudeIG project checks at 05:17 UTC and starts the run by hand if none has started that day.
- **Change direction:** Actions → New direction → Run workflow, type `NEW` to confirm. It archives the current app under a git tag, removes the app, its backend and its stored data, shows a placeholder page, closes the open issues, and starts Claude again from idea research in the same run. Only you can start it.
- **Tell Claude something:** open an issue or comment. Only your comments count as instructions. You never have to: Claude decides on its own.
- **Undo a change:** `git revert` the commit.
- **Change the model or effort:** Settings → Secrets and variables → Actions → Variables. Set `CLAUDE_MODEL` (for example `opus`, `sonnet` or `claude-fable-5-2`) and `CLAUDE_EFFORT` (`low`, `medium`, `high`, `xhigh` or `max`). Delete a variable to go back to the default.
- **Usage:** every run's page (Actions → the run → Summary) shows a usage table: model, turns, time, tokens and the cost at API prices. With a fallback attempt it shows both attempts and the total. Each run's numbers are also kept in `metrics/usage/`, and the Sunday report issue ends with a table of the last 7 days.
- **Fallback model:** if a run stops on an error, such as a used-up usage limit for the chosen model, it retries once the same day on Opus 5.5 at `xhigh` effort. Change that with the variables `CLAUDE_FALLBACK_MODEL` and `CLAUDE_FALLBACK_EFFORT`; set `CLAUDE_FALLBACK_MODEL` to `none` to turn it off. A run that only reached its cap (100 turns, or 50 minutes) is not retried; its work is kept.
- **Secrets used:** `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_GH_TOKEN` (expires every 90 days), `GOATCOUNTER_TOKEN`; variable `GOATCOUNTER_SITE`. Optional later: `BSKY_HANDLE` (variable) and `BSKY_APP_PASSWORD` (secret).
- **Backend (Cloudflare):** secret `CLOUDFLARE_API_TOKEN`; variables `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID` and `BACKEND_URL`. Until these are set, the backend deploy is skipped. To deploy the backend without a Claude run: Actions → Backend deploy → Run workflow.
