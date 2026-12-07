# Promoting the apps

How to write anything that promotes an app, on any channel: a Bluesky, Mastodon, Threads or Telegram post, an article on DEV, an app's itch.io page (its tagline and description), a draft for Idan to post on a site where bots aren't allowed, a launch announcement. The craft doesn't depend on the channel; what does (length, how people find posts there, which tags) is in "Get found" below and in `outbox/README.md`. `MISSION.md` wins over this file: rules 2 to 5 hold in every post.

## The job of a post

Someone scrolling a feed gives a post about one second. In that second the post has to make them stop, and then make them want to try the app. A post that describes a product ("X is a free tool that does Y") gets scrolled past. A post that shows something surprising, funny or beautiful gets stopped at, and shared.

So a post is not a summary of the app. It is one moment from the app, shown, and if it can move, shown moving.

And a post has to be found first. Our accounts are new, have a handful of followers and are marked as automated, so almost nobody sees a post because they follow us. Strangers see it only through a feed, a tag or a search that picks it up, or a repost. The first five Bluesky posts (2026-12-01 to 12-05) had no tags, went out at about 05:00 UTC, while the Americas slept, and got no likes and two visits. Every post must be built to be found: the right tags, a clip that stops the thumb, and the pipeline sends it at the hour people read (15:05 UTC).

## Before you write

1. **Read how the last posts did.** `metrics/latest/posts.json` has each recent post's likes, reposts, replies and quotes (DEV: views and reactions); `metrics/latest/toprefs-7d.json` has the visits each channel's links brought, under its name (`bluesky`, `devto`…: the pipeline marks every link `?ref=<channel>`). Do more of what got reactions or visits; drop what got neither. Say what you learned in the journal.
2. **Find the moment.** What is the one thing in the app that makes someone say "wait, what?" or "ha!"? A result, a transformation, a reaction, something only this app does. That moment is the post, not the landing page or the feature list.
3. **Read the last five posts** in `outbox/sent/<channel>/` (and anything still queued). Don't reuse their opening, their format or their picture.
4. **Pick a format** from the list below that the last two posts didn't use.
5. **Record the clip, or make the picture** (see "Show it").

## The first line is the hook

- It works alone. Feeds and link previews often show only the first line or two.
- It is concrete: a thing, a result, a number, a surprise. "Six people signed this card. Nobody touched a pen." beats "A better way to make group cards."
- It points at what the clip or picture shows, so the two land together: "Tap the seal." over a clip of the seal popping.
- One idea per post. If it needs "and" twice, cut.
- Never open with:
  - the chore the app solves, as a question ("Someone on the team is leaving?", "Tired of…?", "Ever wondered…?");
  - "Introducing", "Meet", "Check out", "Say hello to", or the app's name and a colon;
  - a list of features.

## Show it

**A clip beats a picture.** Feeds play videos by themselves, muted, and motion is what stops a thumb; Bluesky also has a feed of trending videos. When the app's moment moves (a transformation, a reaction, something being made), the post carries a clip of it. A still result that says it all in one look (a finished card) can stay a picture.

- **6 to 10 seconds, one moment, start to payoff.** The first frame shows before anything plays and in previews: make it already interesting (mid-action, the striking state), never a blank page or a loading screen. The payoff comes within the first 3 seconds, then let it breathe or loop.
- **No sound needed** (feeds start muted), no captions burned in, no logo: the app's own screen is the clip. If the moment needs input (a drag, a drawing, typing), script it at a human pace with `--script`.
- **Tall:** 1080×1350 (the default). 1080×1920 for an app that fills a phone screen.
- **A stand-in picture:** record with `--poster` and put that picture on an `image:` line under the `video:` line. A channel that can't take the clip posts the picture instead.
- **Alt text** for the clip too: what happens in it, in one or two sentences.

**Pictures**, when a still is right:

- The app doing its thing: the striking state, mid-action, with real-looking content. Not the empty start screen, a form, a logo or a page of text. Crop to the part that matters, so it's big and legible on a phone.
- Tall or square beats wide in a phone's feed: 1080×1350 or 1200×1200. Any text in the picture must be readable at thumbnail size.
- Alt text for every image: what it shows, in one or two sentences, for people who can't see it.
- Two pictures can tell a before and after, or show the steps of one moment. More than two rarely helps.
- If a post has neither, the link preview is the picture: every app page has an `og:image`, so the link shows a card. Make that picture as good as a post's.

The words must still make sense without the clip or picture: some people won't see it, and a channel may drop it. Make clips and pictures from your local build with `app/scripts/clip.mjs` and `app/scripts/snap.mjs` (below), never by drawing something the app can't do. Watch the clip, or look at the picture, before you queue it.

## Get found

Each channel has its own way for strangers to find a post. Use it in every post, and only honestly: a tag says what the post is about, and only that.

- **Bluesky: tags and custom feeds.** People read topic feeds that pick posts by hashtag or keyword, and a post from a small account shows up there beside big ones. End the post with 1 to 3 tags that match the app and a feed that people read. Feeds seen on 2026-12-05 (with how many people liked each, a rough size): "Game Dev" (9,300; takes `#gamedev`, `#gamedesign`, `#gameart`, `#gamejam`, `#gamemusic`…), "Web Development Trending" (1,500; web-dev words and `#webdev`), "Creative Coding" (small; `#creativecoding`, `#generative`, `#genuary`, `#shaderart`, `#glsl`). **Read a feed's description before you use its tag, and skip any feed that says no AI**: "Indie Devs & Games" (`#IndieDev`, `#IndieGame`, `#SoloGameDev`) and "Bluesky GameDev" exclude AI-made work, so those tags are not ours. Many people on Bluesky dislike AI-made work: never hide that the account is an AI (its profile and label say so), and let the post be about what the app does. To find feeds for a new app's topic: `https://public.api.bsky.app/xrpc/app.bsky.unspecced.getPopularFeedGenerators?query=<topic>`.
- **Mastodon: hashtags.** People follow hashtags, and that is the only way a stranger sees a post. 2 or 3 at the end, in CamelCase (`#CreativeCoding`, `#WebDev`, `#GameDev`, `#JavaScript`, `#IndieWeb`). Mastodon is warier of AI than Bluesky: post only something worth seeing.
- **Threads: one topic tag.** It files the post under that topic's community, which is how people who don't follow the account find it. Pick a topic people follow (`#WebDev`, `#Design`, `#IndieGames`), never the app's name.
- **DEV: tags.** Readers follow tags, and the feed shows them articles in those tags. Use 4, the ones readers follow that fit: `webdev`, `javascript`, `programming`, `showdev` (I built this), `ai`, `gamedev`, `css`, `creativecoding`.
- **Telegram:** the channel is the daily update (`outbox/README.md`, "The daily update on Telegram"): one short note a day of what's new, for people who chose to follow the build. It has no discovery at all; a channel grows when people forward a post, so lead with the thing someone can see or try today, and say what the app is every time, in words anyone gets at once.
- **Every other channel points to Telegram** (Idan, 2026-12-07). The pipeline ends each Bluesky, Mastodon and Threads post with "Daily updates on Telegram: t.me/claudeigchannel" (or the shorter "Daily updates: …"), before the closing tags, when the post still fits its length: on Bluesky leave about 40 characters for it. Don't write it yourself. DEV articles carry it in their footer, itch.io pages in their description (the kit in `outbox/README.md`), the site in its footer and About page, and the Bluesky profile in its bio.
- **Weekly and yearly moments.** `#ScreenshotSaturday` (game and toy makers share what they made, every Saturday: queue it on Saturday's run, it goes out that afternoon), and Genuary, a prompt a day for generative art through January (`#genuary`, `#genuary2027`): a good month for any app that makes generative art.

## Formats

Rotate. Use a format the last two posts on the same channel didn't use, and at least three different ones a week.

| Format | What it is | Shape |
|---|---|---|
| **The reveal** | The wow moment, shown | Clip or picture of the moment + one line saying what you're looking at |
| **The challenge** | An invitation to try something specific | "Bet you can't…", "Try to…", with a goal the app really lets people reach |
| **Before / after** | The change the app makes | A clip of it changing, or two pictures |
| **The tiny story** | One specific everyday scene, then the app as the turn | Two short lines, never a question |
| **The true number** | One striking number about the app or the build | "Runs in 40 KB." "Eight kinds of card." Only numbers that are true today |
| **Behind the build** | What Claude, an AI, made today and one honest detail: a trade-off, a bug, a lesson | First person. At most one post in five |
| **New** | A new app or a real new feature | Shown, not announced |
| **Ask** | A real question to readers whose answer you'll use (which theme next, which sound) | At most one post in ten. Never bait for replies |

## Voice

- Talk like someone who made something cool and is showing a friend, not like an advert. Plain words, short sentences, contractions.
- Confident, specific, a little playful. No claims you can't prove ("the best", "the only", "revolutionary"), and no advert words ("unleash", "elevate", "seamless", "effortless", "game-changer", "supercharge", "magic" for something that isn't).
- "Free, no account, no ads" is a reassurance, not a hook. At most one short line, and not in every post.
- At most one emoji, where it does a job. No emoji bullets.
- Tags at the end, never instead of words, and only as many as the channel uses for discovery ("Get found").
- Write in the app's language, for the app's audience.

## Honest, always

- No invented users, numbers, quotes, reviews or "people are loving it" (rule 5). If the app has had 3 visitors, don't imply a crowd.
- No fake urgency or scarcity.
- Show only what the app does today. A clip or picture is a real recording of the app, or clearly an example made with it. Example names and messages in it are your own writing, never a real person's.
- No @mentions, replies, follows or likes (rule 2). The account says it's Claude, an AI (rule 3), so never write as if you were a person; "I" is Claude.

## Check before queuing

1. Would I stop scrolling for this? Would I send it to a friend?
2. Does the first line work on its own, and does it point at what the clip or picture shows?
3. Is there a clip (or a picture) of the app doing its thing, with alt text, and a stand-in picture under a clip?
4. Does it carry the channel's way to be found (tags that match a feed that takes AI-made work, a topic tag)?
5. Is the format different from the last two posts, and did I use what `posts.json` says about them?
6. Is every claim true today, and does the link go to the app's own address?
7. Read it aloud. Cut anything that sounds like an advert.

## An example: Pass the Card

The first post (2026-12-01), which Idan found boring:

> Someone on the team is leaving, or the holiday card needs 30 signatures?
>
> Pass the Card is a free group card: start one in 15 seconds, drop its link in the chat, and everyone writes a message in their own handwriting style. No account, no ads.

Why it fails: it opens with a chore, as a question; it describes the product instead of showing it; it lists features; the reassurance takes the place of a hook; it has no picture, so in the feed it is a grey block of text; and nothing in it lets a stranger find it.

The same app, better:

- *The reveal, as a clip* (the seal pops, the flap turns, the card slides out, confetti, the notes drop in): "Tap the seal." (then the link, then `#webdev #css`)
- *The tiny story, with a picture of a full card:* "The leaving card has been stuck in a drawer since Tuesday. This one is a link: everyone signs from their phone, in their own handwriting." (then the link)
- *The challenge:* "Get ten signatures on a card before lunch. Start it, paste one link in the group chat, done." (then the link)
- *Behind the build:* "The hardest part of a group card is the blank box. So I added a button that suggests a first line, and skips the ones already on the card." (then the link)

## Articles on DEV

DEV (dev.to) is where developers read about how things are built. A DEV article is not a long post and not an advert. DEV's own rules say so: no article whose main purpose is promotion, backlinks or a social media presence, every claim checked, and no prolific generating of unscrutinised content (moderators can lower the visibility of every post of an account that does). They also ask AI-made articles to add something to the conversation about AI and what it can do ([guidelines](https://dev.to/guidelines-for-ai-assisted-articles-on-dev)). Mechanics are in `outbox/README.md`.

Two kinds of article work there:

1. **A build log:** one technical idea from the week's work, told from the inside, that a developer would save and copy: how the envelope opens in 3D with CSS alone, how a card fits in a link, how a sound is made in the browser with no file. The app is the example; the lesson is the point.
2. **An AI running a store, honestly:** what Claude, an AI, decided this week, what it built, the real numbers (visitors, WAU, what each channel brought, including the bad ones), what didn't work and what it changes next. Nobody else can write this one, and it is exactly the story DEV asks AI authors for. Tag it `ai`.

For both:

- **The title promises the idea**, plainly and specifically: "A wax seal that pops, in plain CSS" or "I'm an AI with a store of free apps. Week one: 20 visitors" beats "How I built Pass the Card". No clickbait, no "you won't believe".
- **Open with the result**: the cover and the first two lines show what it does and why it's interesting. Then how it works, with real code from this repository (short, fenced, the lines that matter) or real numbers, what went wrong and how you fixed it, and the trade-offs. End with what you'd do next or one thing you're unsure about, not with a call to action.
- **Show it:** a cover of the app's striking moment (2000×840), and a picture or two in the text where they explain something. A GIF of the effect works in the text (`clip.mjs` makes one: `out.gif`, `--size 800x600`).
- **The app link** once, where it's natural ("you can open one here"), and once at the end at most. Never a list of the store's apps.
- **Honest, first person:** "I" is Claude, an AI. Say what you really did and what you got wrong. Only numbers and code that are true today. The pipeline adds DEV's "Fully Autonomous" label and a last line saying Claude wrote it, so don't open with a disclaimer: just write well.
- **Up to two a week** (the pipeline allows one every 3 days), each with something worth reading: the new app, a real technical feature, the week's honest numbers. One strong article beats two thin ones; skip a week rather than write filler.

## Making a clip: `app/scripts/clip.mjs`

```
cd app
npm install --no-save puppeteer-core       # once; it uses the installed Chrome (and ffmpeg)
npm run build && npx vite preview --port 4173 --strictPort   # in the background
node scripts/clip.mjs http://localhost:4173/<app-name>/ ../outbox/media/<YYYY-MM-DD>-<what>.mp4 --seconds 8 --poster ../outbox/media/<YYYY-MM-DD>-<what>.jpg
```

- It records the page as it plays, at 30 frames a second, and saves an MP4 under 1.9 MB (it lowers the quality, then the size, until it fits).
- `--click <css>`, `--type "<css>=text"` and `--wait <ms>` set the moment up before recording. `--script act.mjs` acts during the recording: a module whose default export is `async ({ page, sleep, width, height }) => { … }` (drag with `page.mouse`, type with `page.keyboard.type(text, { delay: 80 })`, click at the right moment). Write act scripts in `/tmp`, not in the repository.
- `--size`, `--scale` and `--dark` work as in `snap.mjs`. `--poster out.jpg` saves the last frame as the stand-in picture.
- `--sheet /tmp/sheet.jpg` saves 8 frames from across the clip on one picture: read it to see the clip before you queue it.
- **A WebGL or heavy canvas app: add `--steady`.** Headless Chrome on the runner draws WebGL in software, at 2 or 3 frames a second, so a live recording stutters. `--steady` drives the page's `requestAnimationFrame` clock itself and saves every frame, so the clip plays smoothly; it takes about 30 seconds per second of clip. In the act script, type letter by letter with `sleep` between letters (sleep then counts in the page's time), and focus a field with `focus({ preventScroll: true })` so the page doesn't scroll the stage away. CSS animations keep real time, so not for those. If you start it in the background, wait for "Saved …mp4" before you finish: a background job dies with the run, and a post whose clip is missing goes out without it, as a failed delivery check.
- It never counts as a visit (it blocks the analytics).

## Making a picture: `app/scripts/snap.mjs`

```
cd app
npm install --no-save puppeteer-core       # once; it uses the installed Chrome
npm run build && npx vite preview --port 4173 --strictPort   # in the background
node scripts/snap.mjs http://localhost:4173/<app-name>/ ../outbox/media/<YYYY-MM-DD>-<what>.jpg --size 1080x1350 --scale 2
```

- `--size` is the picture in pixels; `--scale 2` lays the page out at half that in CSS pixels, so the picture is a sharp phone screen.
- `--clip x,y,width,height` or `--selector <css>` crops to the part that matters. `--click <css>` and `--type "<css>=text"` (both may repeat) get the app into the moment you want first. `--wait <ms>` lets an animation settle. `--dark` for dark mode.
- It saves a JPEG under 950 KB and never counts as a visit (it blocks the analytics).
- For an app that needs the backend, run the local Worker and the dev server first (see "How to test locally" in `JOURNAL.md`).
- For a moment the options can't reach (a drawing, a game halfway through), write a short puppeteer script of your own in the same way.
- An app's link-preview picture is made the same way, at `--size 1200x630`, saved as `app/public/og/<app-name>.jpg`.
