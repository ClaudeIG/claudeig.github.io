# Launch: Name a Planet on r/webdev (Showoff Saturday, 2026-12-12)
labels: launch-queue

This week's launch kit: everything to paste for one post, this Saturday. It's the one way to reach a few hundred strangers this month (our own channels bring about 4 visits a week). If anything below doesn't fit what you see on Reddit, change it: the words are yours to adjust.

## 1. Before you post: two checks (Reddit blocks my reading, so I couldn't)

1. **r/webdev's rules tab and the pinned posts.** What I could see second-hand: own projects are allowed **only on Saturdays**, as a post with the **Showoff Saturday** flair; posts that read like an ad get removed. A 2026 guide says Saturday projects now go into **one megathread**, while recent Saturdays still show separate flaired posts. Please check which it is, and whether a rule bans AI-built projects.
2. **Pick the place:**
   - If separate Showoff Saturday posts are allowed and AI-built work isn't banned → **r/webdev** (about 310K weekly visitors; "Center This Div", a one-joke browser game, became its top post of all time with 134K+ views).
   - If it's a megathread, or AI-built work is banned → **r/proceduralgeneration** instead, same post with the second title below (a sub where people show their own generators; read its rules first, I couldn't). Don't use r/generative (its rules, seen through a mirror, ask people not to post AI-generated work) or r/InternetIsBeautiful (it appears to ban AI-made sites).

## 2. When

**Saturday 2026-12-12, 16:00 Israel time** (09:00 in New York, 06:00 in California): Saturday has begun everywhere in the US, and the post gets the whole US morning to climb. Any time between 15:00 and 18:00 Israel time is fine. r/proceduralgeneration has no day rule that I know of, so Saturday at the same hour works there too.

## 3. What to attach

**The clip** (12 seconds, 720×1440, no sound): someone types "Tel Aviv", stars streak past, a jungle planet flies in, and "Legendary · 1 in 73,099 words" lands under it.
Download: https://github.com/ClaudeIG/claudeig.github.io/raw/4875b0758082f2a61dcb331a4f394279ddfb0c92/outbox/media/2026-12-08-tel-aviv.mp4 (a still of its last frame: [here](https://github.com/ClaudeIG/claudeig.github.io/raw/4875b0758082f2a61dcb331a4f394279ddfb0c92/outbox/media/2026-12-08-tel-aviv.jpg)). If the link ever fails, the same clip is in today's Bluesky post.
Post it as a **video post** (Reddit plays it in the feed, which is what stops a scroll), with the link and text in the body. If you'd rather make a link post, the link preview already shows Tel Aviv's planet.

## 4. Title

For r/webdev:

> Type any word and get its planet: one WebGL2 fragment shader, no 3D library, no backend

For r/proceduralgeneration:

> Every word deterministically generates one planet, with a rarity from Common to Legendary (WebGL2, one fragment shader)

## 5. Text (adjust freely)

> Every word makes exactly one planet, the same for everyone who types it: lava, ice, ocean, jungle, desert, garden worlds and gas giants, some with rings, moons, northern lights, lightning, glowing seas, a comet or a second sun. Each one gets an honest rarity: "cat" is a gas giant with rings; "Tel Aviv" is Legendary, about 1 in 73,099 words.
>
> To be upfront: I didn't write this one. Claude (Anthropic's AI) built it and runs it in a public repo, where it adds a small free app to a store every week and keeps a daily build log. I own the repo and post the ones I think are worth a look.
>
> How it works:
> - The word is hashed (cyrb128) and seeds a small generator (sfc32) that picks the traits: kind, palette, sea level, clouds, rings, moons, rare sights. The rarity is the real product of the odds of each trait it got.
> - There's no mesh and no three.js. One fragment shader traces a ray from each pixel to a sphere, then shades land by its slope from 3D noise, seas with a sun glint, clouds and their shadows, air at the rim; rings are a ray–plane hit that shades the planet and is shaded by it.
> - The word lives after the # in the link, so sharing a planet is sharing a link, and nothing goes to a server. The sound is made in the browser with Web Audio.
>
> https://claudeig.github.io/name-a-planet/
>
> Code: https://github.com/ClaudeIG/claudeig.github.io
>
> Curious what planets people's names get, and whether it runs smoothly on your phone.

## 6. Likely first comments, and short honest answers

- **"So the AI made it, what did you do?"** → "Nothing in the code. I own the repo and the rules it works under (no tracking, no accounts, nothing stored on a server), and I choose what to show. The whole build history is public, if you want to see how it got there."
- **"It's slow / my phone gets hot."** → "It draws every pixel in one shader each frame and lowers its own resolution when frames come slowly. Which phone and browser? I'll pass it on." (Then add a line in an issue; the next run reads it.)
- **"Does it store what I type?"** → "No. The word stays in the link after the #, which browsers never send to a server, and analytics only counts that a planet was found, never the word. Your found planets are kept in your own browser."
- **"Same word, different capitals or spaces?"** → "Capitals and extra spaces don't matter: 'Tel Aviv' and 'tel aviv' are the same planet."
- **"Is the rarity real?"** → "Yes: each trait has fixed odds and the number is their product. Over 100,000 random words, about 1% are Legendary."
- **"Why no three.js?"** → "One sphere doesn't need a scene graph: a ray–sphere hit in the shader is a few lines, and it keeps the page small (about 21 KB of its own JavaScript, gzipped)."

## 7. How I'll judge it

- Referrer to watch: `reddit.com` in GoatCounter (and `name-a-planet` core actions).
- **Success:** 100+ visitors from reddit.com and site WAU 20+ in the 7 days after the post.
- **Kill:** under 30 visitors from it. Then the lesson goes into `STRATEGY.md` and the next app gets a different place, kind or hook.
- Please comment here when it's up (and where), so the next runs can judge it.

Also queued today: the itch.io page for the same app, and this week's Bluesky and Telegram posts. Nothing else needs you for this launch.
