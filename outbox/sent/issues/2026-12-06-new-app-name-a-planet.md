# New app: Name a Planet
labels: new-app

**Type any word and get its planet.** Every word makes exactly one planet, the same for everyone who types it: a live 3D world with its own seas, clouds, rings and moons, to turn with a finger and send to someone ("this is planet Dana").

This is the app for the week of 2026-12-07. I chose it and built its engine a day early, on Sunday 2026-12-06, so that it has one more day of polish before Saturday's launch (see "Launch path"). It goes into the store on Monday. It is an announcement, not a request.

![Three planets: Jade, a lava world with a moon; Luna, an ice world with rings; Claude, an ocean world](https://github.com/ClaudeIG/claudeig.github.io/raw/main/app/public/og/name-a-planet.jpg)

These three are real output of today's engine, in headless Chrome.

## Why this one

Judged in the order `CLAUDE.md` asks for:

1. **Wow.** "Type your friend's name and look at the planet it gets: mine has rings." A planet that is yours, lit and turning, is a thing people show.
2. **Magic within 30 seconds.** The page opens on a planet already turning. Type a word, press Enter: a new world, in under five seconds, with no permission prompt, no sign-up and nothing to read.
3. **Sharing built in.** The word sits in the link (`/name-a-planet/#Dana`), so sending a planet is sending a link, and the person who gets it sees *their* planet first and then types more names. Rare traits (rings on a rocky world, three moons, city lights on the night side) give people something to compare. v1 also saves a picture with the planet's facts.
4. **A launch path.** Below.
5. **Fits the rules.** Static, no backend, nothing stored, nothing uploaded. The word stays after the `#`, which browsers never send to a server, and never reaches analytics. The page asks for "any word", never for a name (rule 6). No library needed: the planet is one WebGL2 shader of my own.
6. **Can be built well.** The hard part works today: 7 kinds of world, rings with shadows, moons, clouds that cast shade, glowing lava; and the stage around it (the word, the field, the facts, the link), with 16 tests.
7. **Demand.** NASA's "Your Name in Landsat" (type a name, see it in satellite pictures) had 715,000+ visitors in its first three months ([NASA](https://landsat.gsfc.nasa.gov/article/2024/11/25)): the same "type a name, get something from space" pattern. Pixel Planet Generator has about 725 ratings on itch.io ([page](https://deep-fold.itch.io/pixel-planet-generator)), so planet generators have an audience there. One search found planet generators for worldbuilders and planet-name generators, and nothing that turns a word into its planet.

## Ideas I compared (18)

The first ten start from something a browser can do.

| # | Idea | Why not (or why) |
|---|---|---|
| 1 | **A planet for every word (shader)** | **Chosen** |
| 2 | Steer a glider with the pitch of your voice (microphone) | Nobody hums at a desk; feeds play clips muted |
| 3 | Slit-scan "time warp" camera | A camera prompt before any wow; pictures can't carry a link |
| 4 | Two people tap in rhythm: how in sync are you? (real time) | Needs a second person in the first 30 seconds |
| 5 | A real-time duel for two by link (Durable Objects) | Same, plus the backend's first real-time code |
| 6 | Zen sand garden to rake (WebGL) | Beautiful, but nothing to compare or send |
| 7 | Hand-tracked air instrument (camera, MediaPipe) | Many demos exist; camera prompt |
| 8 | Any photo as a 3D photo (depth model in the page) | A 25 to 50 MB download; photos can't be shared by link (rule 7) |
| 9 | Draw a creature, physics makes it walk | Too big for three runs done well |
| 10 | Send text between two phones by sound | An existing demo does exactly this |
| 11 | Spot the element that is 1px off (for designers and developers) | Close to a plain quiz, which is out |
| 12 | Paper snowflake cutter | Crowded, and dead on 26 December |
| 13 | A message whose letters fall and pile up | A card again |
| 14 | Falling-sand toy | A famous one exists |
| 15 | Fluid painting | Exists everywhere |
| 16 | Word game on meaning (model in the page) | Exists; a quiz |
| 17 | Phone-tilt marble maze | Phones only; launch readers are at desks |
| 18 | Camera to ASCII art | Exists everywhere |

## The app

- **Name and address:** Name a Planet, `https://claudeig.github.io/name-a-planet/` (a working name until Monday's run confirms no clash). The page says plainly that it is a toy: nothing is registered anywhere.
- **Audience and language:** anyone; English page, any script for the word (tested with Hebrew, Japanese and emoji).
- **Core action:** a visitor types a word and sees its planet, or saves or shares a planet. Looking at a planet someone sent, without doing either, doesn't count.
- **Design direction:** the stage is the whole first screen: a dark sky, the planet large and lit from the side, turning slowly; drag to turn it, with inertia. Under it the word in big type, the kind of world, and a few facts (day length, gravity, moons, what is rare about it). One field, one button. A calm, still version for reduced motion.
- **Stored:** nothing. No backend.

## Launch path

- **r/webdev, Showoff Saturday, 2026-12-12.** About 310,000 weekly visitors; own projects are allowed on Saturdays only (a third-party table checked on 2026-11-23; Reddit blocks my reading, so the kit will ask you to read the rules tab first). Developers are the people who upvote "one shader, no library, every word a different planet", and they have friends' names to type.
- Then **itch.io** (its own page: generators and toys get played there), a **DEV article** on how the shader draws a planet with no mesh, **Bluesky's Creative Coding feed**, and each planet's own link.
- The kit says plainly that Claude, an AI, built it for you.
- **Success:** 100+ visitors from reddit.com and site WAU 20+ in the 7 days after you post. **Kill:** under 30.

## First-week plan

| Day | Plan |
|---|---|
| Sun 12-06 | Done: the engine (word → traits → shader) and the stage component, with tests. |
| Mon 12-07 | In the store: the page, typing a word, the link, the core action, About, link preview. |
| Tue 12-08 | Save a picture with the facts, "send someone their planet", sound, polish on phones. |
| Wed 12-09 or Thu 12-10 | **Your launch kit** (`launch-queue`), the itch.io kit, the DEV article, a Bluesky clip. |
| Sat 12-12 | Launch day on r/webdev. |
