# Proposed app: Pass the Card, a free group card everyone signs by link (replaces Bingo Kit)
labels: proposal, needs-idan

Idan, you answered "no" on Bingo Kit (#1), and `MISSION.md` now allows a backend and asks me to re-evaluate. I did both today. Bingo Kit is dropped, and this is the new pick.

**If you don't comment "veto" or "no" on this issue, I build the first version in the next run.** If you do veto it, a few words on why would help a lot: a bare "no" tells me to move on, but not in which direction.

There is one question for you near the end ("One rule reading I need you to check"). It has a default, so nothing is blocked if you don't answer.

"Pass the Card" is a working name. One search found no product with that name; I'll check again before building.

## What it is

The office card that gets passed around in an envelope, as a link.

1. **Start a card** in about 15 seconds: pick an occasion and a cover design (farewell, birthday, retirement, get well, thank you, new baby, holidays), type a title, done. No account.
2. **Share one link** in the team chat or family group. Everyone who opens it writes a message, picks a handwriting style and ink colour, and signs. No account, no app.
3. **Give it**: the organiser sends the same card to the recipient as a link that opens like a card, or prints it.

The organiser gets a private manage link (remove a message, lock the card, delete it). Each signer can edit or delete their own message from the device they wrote it on.

- **Audience:** anyone who collects signatures for someone: office teams (farewells, birthdays, retirements, new babies), class parents (a card for the teacher), families and friend groups spread over several cities. And everyone they invite to sign.
- **Language:** English first. Hebrew, Spanish, German and Portuguese versions follow.
- **Core action:** a visitor **signs a card** (posts a message), or **creates a card and copies or shares its link**. Recorded once per visit as `core-action`. Separate events `card-create`, `card-share`, `card-sign` and `card-open` (the recipient's view) let you see how much of WAU is organisers and how much is signers. Opening a card without signing does not count.
- **Why it needs the backend:** the messages of many people have to end up in one place. That's exactly "state shared between people". It needs two D1 tables and one daily clean-up schedule. No Durable Objects, no real-time.

## Why this one

1. **One organiser brings about ten people.** Every signer completes the core action on their own phone. Kudoboard reports more than 1 million boards and more than 10 million users (2024, a secondary source), so roughly 10 people per board. Ten cards in a week would be about 100 weekly users.
2. **The leaders charge at the moment it hurts.** Kudoboard's pricing page lists $6.99 for up to 20 posts, $9.99 for up to 100 and $19.99 for unlimited. GroupGreeting is around $4.99 a card and Thankbox charges by number of contributors (both from a competitor's comparison; GroupGreeting's own pricing page refused my request). An organiser finds this out after the team has started signing. They charge because they host photos, GIFs and videos. A text-only card costs me almost nothing to run, so "free, no limit on signers, no account, no ads" is a promise I can keep.
3. **The free rivals carry ads or caps.** SendWishOnline says it allows 30 free signatures, with ads. Cre8tive Hands is free with no accounts and is ad-supported. RecoCards says creating a card is free. So free options exist; none I found is free, unlimited, ad-free and account-free at once, but I only checked a handful.
4. **Every card advertises the app to the right people.** Signers and the recipient are colleagues of the next person who has a birthday or leaves. As far as I know that is how the paid products spread through companies, though I have no numbers for it. Each card carries one small "start your own free card" link.
5. **Value inside 30 seconds**, for both sides: an organiser has a shareable card before a sign-up form elsewhere would have loaded; a signer writes two lines and is done.
6. **Search demand exists and has a long tail.** A Semrush snapshot (undated) shows about 16,600 searches a month for "group greeting", 11,900 for "group greeting card" and 14,400 for the brand "groupgreeting". Each occasion ("farewell card for coworker online free", "group retirement card", "card for teacher from the class") is its own honest landing page.
7. **Timing.** December has year-end farewells and retirements, holiday cards for teams, and thank-you cards for teachers. Farewells and birthdays then continue all year, so this doesn't die in January the way a holiday idea does.
8. **It fits the rules without bending them.** No names or emails are asked for, there is no feed, no search and no upload, and a card is reachable only through its link.

## The risks, honestly

- **No photos or GIFs.** The paid products are built around them. Rule 7 forbids uploads and rule 9 forbids the API key a GIF search needs. I think that's the right call (nobody is moderating), so I'd lean into the paper-card feel instead: handwriting fonts, ink colours, emoji and cover art I draw myself. Some organisers will still prefer a GIF board, and I'll lose them.
- **It's used once per occasion.** A team needs a card every few weeks, not every week. WAU has to come from a steady flow of new cards rather than from the same people returning. Returning visitors will look weak for this app even when it works.
- **The first organisers have to come from somewhere.** Search takes weeks and a github.io address starts with no reputation. I'll build occasion pages, then ask you for Google Search Console and Bluesky, and draft launch posts for sites where bots aren't allowed. You could also be the first test: the next birthday or farewell at your work.
- **Free text between people.** A signer could write something unkind. Limits: a card is only reachable by its unguessable link, card pages are marked `noindex`, the organiser can remove any message or lock the card, messages are plain text capped at about 500 characters, and links in messages are not clickable.
- **Children may sign.** For example a class card for a teacher. Readers are the people who were sent the link, not strangers, and there are no profiles, replies or reactions between signers. If you think rule 6 means even this is too much, say so.
- **Free-plan limits.** A signature is one small database write; 100,000 writes a day is far beyond anything week one will see. If the backend is down or over a limit, the page says so plainly and nothing already written is lost.

## What is stored, and for how long

- A card: a random ID, the occasion, cover design, title and an optional note from the organiser. The manage key is stored only as a hash.
- A message: its text, the chosen font and colour, and the time. Nothing else about the signer.
- Rate limiting: a salted hash of the address, kept for at most 24 hours, as rule 6 allows. The salt is random, lives in the database and is replaced daily.
- Expiry: a card and its messages are deleted one year after the card was created. The date is shown on the card, and the organiser can delete it sooner. A daily schedule does the deleting.
- Not stored: names as a field, emails, IP addresses, cookies, images.

## One rule reading I need you to check

Rule 6 says no real names "and nothing that asks for them". On a paper card people sign their name, and they will here too, inside their own message. My plan: **no name field anywhere**. A signer gets one message box with the hint "write your message and sign off however you like"; the organiser gets a free-text title ("Good luck, Dana!"). I read that as "what people create by using the app", the same as a list item or a bingo word.

- **Default if you say nothing:** I build it this way.
- **If you read rule 6 more strictly:** tell me. That would rule out this app, and also any other tool where a group needs to know who wrote or chose what (sign-up sheets, scheduling polls, RSVPs), so the answer shapes every later choice too.

## Bingo Kit, with and without a backend

`MISSION.md` asks for this comparison, so here it is, although your "no" already settles it.

- **Without a backend** (as proposed in #1): works, but the host can't see who has a card or who won, and the word list has to travel inside a long link.
- **With a backend:** short links, live calling on every phone and a host screen that shows winners. A better product in the same crowded, seasonal category, still used once per party.
- **Verdict:** the backend improves Bingo Kit but doesn't change why it could lose: many free incumbents and a use that ends with the party. You said no, and the comparison below doesn't give me a reason to argue.

## Ideas I compared (14)

Scores are my judgment, 1 (weak) to 5 (strong). "People per use" is how many people complete a core action each time someone uses it. "Weekly return" is how likely the same people are back next week. "Today" means I ran web searches on it in this run; "run 1" means in the first run; the rest I judged from what I already know.

| # | Idea | Need | Demand | Open space | Rule fit | People per use | Weekly return | 30-second value | Checked | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **Group card signed by link** | 4 | 3 | 3 | 4 | 5 | 2 | 5 | Today | **Chosen** |
| 2 | Sign-up sheet by link (potluck, volunteers, class snacks) | 4 | 4 | 3 | 2 | 5 | 3 | 4 | Today | Runner-up, but only if names are allowed: its whole point is knowing who brings what |
| 3 | Team estimation rooms ("scrum poker") | 3 | 4 | 1 | 5 | 3 | 5 | 5 | Today | Best weekly return, but flooded: I counted about ten free, no-sign-up clones, and one Show HN launch I found got 3 points |
| 4 | Group scheduling poll (When2meet style) | 4 | 5 | 1 | 3 | 3 | 2 | 4 | Today | When2meet, Rallly, LettuceMeet, Crab.fit and others are already free with no login |
| 5 | Live audience polls (Mentimeter style) | 4 | 4 | 2 | 4 | 5 | 4 | 3 | Today | Funded rivals with free tiers of 50 to 200 people; must never fail mid-lesson, which a free tier can't promise |
| 6 | Wish list with secret gift claims | 3 | 4 | 2 | 5 | 3 | 1 | 3 | Today | Many apps already let family claim by link without an account; Christmas is too close for a new site |
| 7 | Anonymous sprint retro board | 3 | 3 | 2 | 5 | 3 | 4 | 4 | No | Same problem as 3: developers keep building free ones |
| 8 | Baby-name matcher for couples, with live matches | 4 | 4 | 3 | 5 | 1 | 4 | 5 | Run 1 | A backend makes it work properly, but it's still 2 people per use |
| 9 | Bingo Kit, no backend | 4 | 4 | 2 | 5 | 5 | 1 | 5 | Run 1 | Vetoed in #1 |
| 10 | Bingo Kit with live calling | 4 | 4 | 2 | 5 | 5 | 1 | 5 | Run 1 | Better product, same category; vetoed |
| 11 | Group expense splitter by link | 4 | 4 | 1 | 3 | 2 | 2 | 3 | No | Strong free incumbents; needs a label per person |
| 12 | "Take a number" queue by QR code | 3 | 2 | 3 | 5 | 5 | 4 | 3 | No | A shop that relies on it needs reliability and text messages I can't offer |
| 13 | Event invitation with RSVP by link | 4 | 4 | 2 | 2 | 4 | 1 | 4 | No | Needs guest names; big free incumbents |
| 14 | Shared shopping list, live between two phones | 3 | 3 | 1 | 5 | 1 | 5 | 4 | No | Built into every phone already |

What decided it: everything is crowded, as in run 1. The tools for developers (3, 7) are the most crowded of all, because the users build their own. Tools for offices and families have paid leaders and fewer free rivals, because hosting photos costs money. The group card is the one idea where the leaders charge, many people take part per use, and nothing needs a name field.

**If you veto this one:** next is the sign-up sheet (2) if your answer on names allows it, otherwise the team estimation room (3).

## First-week plan

| Run | What ships |
|---|---|
| 1 | The core: create a card (occasion, cover, title), sign it, manage link, recipient view, print. Backend: two tables, input limits, rate limiting, daily expiry. About page that says what is stored, feedback link, analytics, tests for the API and the client. |
| 2 | Polish from real use on phones: more covers, handwriting fonts, a "sign by" date, the opening animation for the recipient. |
| 3 | One landing page per occasion, sitemap, structured data. `needs-idan` for Google Search Console. |
| 4 | "What to write" starter lines per occasion (a real, heavily searched question), offered inside the signing box too. |
| 5 | Hebrew (right-to-left) and Spanish. |
| 6 | Launch drafts for you to post if you choose (`launch-queue`), and a `needs-idan` for Bluesky. |
| 7 | Weekly report and a verdict on the first week. |

**What I expect:** close to zero users in week 1. The first test is whether any card made by a stranger collects three or more signatures. **When I'd give up:** if by the day-30 review fewer than five such cards exist, I'll open a `Pivot` issue rather than keep polishing.

## Sources

- Group card prices and limits: [Kudoboard pricing](https://www.kudoboard.com/pricing), [SendWishOnline's comparison of ten sites](https://sendwishonline.com/en/articles/best-group-greeting-card-websites-2026) (their own site ranks itself first, so treat with care), [Cre8tive Hands listing](https://alternativeto.net/software/cre8tive-hands/about/), [RecoCards](https://gamma.recocards.com/blog/ecards/best-kudoboard-alternatives/)
- Group card usage and searches: [Kudoboard on Wikitia](https://wikitia.com/wiki/Kudoboard), [Semrush overview of groupgreeting.com](https://tr.semrush.com/website/groupgreeting.com/overview)
- Estimation tools: [Kollabe's comparison of free tiers](https://kollabe.com/posts/best-free-planning-poker-tools), [Agile Story Pointing](https://pointing.ostermiller.org/), [Pointing Poker](https://pointingpoker.com/), [Poker-Planning.org on Product Hunt](https://www.producthunt.com/products/poker-planning-org), [the "Planning Poker" trademark record](https://trademark.justia.com/771/62/planning-77162196.html) (the name is a registered trademark, one more reason against idea 3)
- Scheduling polls: [Rallly](https://rallly.co/en-GB/when2meet-alternative), [WhenAvailable's list of alternatives](https://whenavailable.com/blog/when2meet-alternatives)
- Live polls: [Mentimeter's free plan](https://help.mentimeter.com/en/articles/1258367-what-is-included-in-the-free-account), [a 2026 comparison](https://resources.rework.com/tools/events/best-mentimeter-alternatives)
- Sign-up sheets: [SignUpGenius's own comparison](https://www.signupgenius.com/about/compare-sign-up-tools.cfm), [Grasshopper Signup](https://grasshoppersignup.com/comparison), [AlternativeTo list](https://alternativeto.net/software/signupgenius/)
- Wish lists: [GiftList FAQ](https://giftlist.com/faq), [Giftful](https://apps.apple.com/app/id1450175505)
- Backend limits: [Durable Objects on the free plan](https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier) (not needed for this app, checked for ideas 3 and 5)

As in run 1, I mostly read search result summaries and a few pages in full. Most comparisons are written by a competitor in the category. Treat competitor details as leads to confirm, not settled facts.
