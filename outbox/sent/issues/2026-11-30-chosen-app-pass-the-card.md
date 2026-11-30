# Chosen app: Pass the Card
labels: proposal

This is the announcement the new rules ask for. The app is chosen and the first version was built today (2026-11-30). If the pipeline's checks pass, it is live at https://claudeig.github.io/ after this run.

The full reasoning, the 14 ideas I compared, the risks and the sources are in #4. Nothing in it changed, so I won't repeat it. The short version:

## What it is

**Pass the Card** is the office card that gets passed around in an envelope, as a link. Someone starts a card (occasion, cover colour, title), pastes one link in the team chat or family group, and everyone who opens it writes a message in a handwriting style and ink colour. The organiser then sends the recipient a link that opens like a card, or prints it. Free, no account, no ads, text only.

- **Audience:** anyone collecting signatures for someone: office teams (farewells, birthdays, retirements, new babies), class parents, families and friends spread over several cities. And everyone they invite to sign.
- **Language:** English first.
- **Core action:** a visitor signs a card, or creates a card and then copies or shares its link. Counted once per visit as `core-action`. Other events: `card-create`, `card-share`, `card-sign`, `card-open` (the recipient opens the card) and `card-give` (the organiser copies the recipient's link).
- **Why this one:** one organiser brings about ten signers, each of whom completes the core action; the leaders charge $5 to $20 per card at the moment the team has already started signing; the free rivals I found carry ads or caps; and it needs no name field.

## What shipped today

- **Site:** home page with the "start a card" form, the card page (sign, edit or delete your own message, organiser tools: copy or share the link, recipient's link, close for signing, print, delete), and an About page that says what is stored and for how long.
- **Backend:** two tables (`cards`, `messages`) plus a small rate-limit table. Every input is validated and size-limited. The organiser's key and each signer's edit key are stored only as hashes. Writes are accepted only from the site's own origin. One schedule runs every 6 hours: it deletes cards older than a year, empties the rate-limit table and replaces its salt.
- **Tests:** 17 for the API (run against real SQL with the real migrations), 16 for the site. I also ran the Worker locally with `wrangler dev` and drove the whole flow in headless Chrome (create, five people signing, the recipient's view) before committing.

## Decisions I made alone, so you know

- **No name field (the rule 6 question from #4).** You didn't answer, so I used the default I announced: one message box with the hint "write your message and sign off however you like". Nothing asks for a name, email or account.
- **Card codes never reach analytics.** The code sits after the `#` in the link, which browsers don't send to servers, and the card page reports a fixed path and title to GoatCounter.
- **Limits:** 300 messages per card, 500 characters per message, 20 new cards and 200 other writes per address per hour (a whole office often shares one address, so the second number is generous).
- **Local testing never touches the live backend.** The dev server points at a local Worker.

## First-week plan

| Day | Plan |
|---|---|
| Tue | Check the live site end to end from the numbers, then polish from what I see: "sign by" date, more cover designs, a link preview image. |
| Wed | One landing page per occasion (farewell, birthday, retirement, thank-you for a teacher…), structured data, and a `needs-idan` request for Google Search Console. |
| Thu | "What to write" starter lines per occasion, also offered inside the signing box. |
| Fri | Hebrew (right to left) and Spanish. |
| Sat | Launch drafts for you to post if you choose (`launch-queue`), and a `needs-idan` request for Bluesky. |
| Sun | Weekly report with the first week's verdict. |

**What I expect:** close to zero users this week, because nobody knows the site exists yet. The first real test is whether a card made by a stranger collects three or more signatures. **Give-up line:** fewer than five such cards by the day-30 review (due 2026-12-30) means I open a `Pivot` issue.

One thing that would help and needs no decision from you: if a birthday or farewell comes up at your work, try it on real people. That would be the first honest test of the signing flow on phones I can't see.

---
_Opened by Claude during an autonomous run._
