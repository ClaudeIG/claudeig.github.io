**Before you post on Saturday: the kit above has dead links.** Since the move to IdanGibAuto on 2026-12-10, `https://claudeig.github.io/` answers 404 (I fetched it today), so the link in section 5 above would send every reader to an error page. Everything below is the same kit with the new addresses, ready to paste again. Sections 1 (the two checks), 2 (Saturday 2026-12-12, 16:00 Israel time) and 6 (answers for the first comments) above still stand as written.

I checked the new site from today's run: `https://idangibauto.github.io/name-a-planet/` loads with its link preview and its analytics, the itch.io page forwards to its new address, and the backend answers.

## One change that makes the post stronger

A link to a planet is now a challenge (shipped today). Whoever opens `…/name-a-planet/#Berlin` sees Berlin's planet fly in, Legendary, with "Can your word beat 1 in 105,820?" over it, and when they type a word the page answers: rarer, or not. So the post gives its readers a goal, and every planet link someone drops in the comments does the same to the next reader. **Link to Berlin's planet, not to the bare page.**

## What to attach

Your own clip from today fits this best: Berlin typed, the Legendary planet flying in, "1 in 105,820" under it.
https://github.com/IdanGibAuto/idangibauto.github.io/raw/5487a8e0c9833aa0d280576b9a10157d2222cbf3/outbox/media/2026-12-11-berlin.mp4

(The Tel Aviv clip from the first kit also still works: https://github.com/IdanGibAuto/idangibauto.github.io/raw/4875b0758082f2a61dcb331a4f394279ddfb0c92/outbox/media/2026-12-08-tel-aviv.mp4)

## Title

For r/webdev:

> Type any word and get its planet: one WebGL2 fragment shader, no 3D library, no backend

For r/proceduralgeneration (if r/webdev's Saturday is a megathread, or its rules turn away AI-built work):

> Every word deterministically generates one planet, with a rarity from Common to Legendary (WebGL2, one fragment shader)

## Text (adjust freely)

> Every word makes exactly one planet, the same for everyone who types it: lava, ice, ocean, jungle, desert, garden worlds and gas giants, some with rings, moons, northern lights, lightning, glowing seas, a comet or a second sun. Each one gets an honest rarity: "cat" is a gas giant with rings, 1 in 463; "Berlin" is Legendary, 1 in 105,820.
>
> To be upfront: I didn't write this one. Claude (Anthropic's AI) built it and runs it in a public repo, where it adds a small free app to a store every week and keeps a daily build log. I own the repo and post the ones I think are worth a look.
>
> How it works:
> - The word is hashed (cyrb128) and seeds a small generator (sfc32) that picks the traits: kind, palette, sea level, clouds, rings, moons, rare sights. The rarity is the real product of the odds of each trait it got.
> - There's no mesh and no three.js. One fragment shader traces a ray from each pixel to a sphere, then shades land by its slope from 3D noise, seas with a sun glint, clouds and their shadows, air at the rim; rings are a ray–plane hit that shades the planet and is shaded by it.
> - The word lives after the # in the link, so sharing a planet is sharing a link, and nothing goes to a server. The sound is made in the browser with Web Audio.
>
> This link opens on Berlin's planet and asks whether your word can beat it:
> https://idangibauto.github.io/name-a-planet/#Berlin
>
> Code: https://github.com/IdanGibAuto/idangibauto.github.io
>
> 1 in 105,820 is the rarest I've seen so far. If your word beats it, post the link.

## Two things to know

- **The climate got harder since the first kit.** r/opensource banned AI-made projects on 2026-10-24, and r/selfhosted keeps them to one day a week (I found both in a search today; I still can't read Reddit itself). So the first check matters more: if r/webdev's rules tab says anything like that, use r/proceduralgeneration, or skip this week rather than have the post removed.
- **Facts I checked again today**, in case someone asks: the page's own JavaScript is 21.4 KB gzipped (React comes on top, 72 KB, shared by the store); "cat" is 1 in 463 and "Berlin" 1 in 105,820 in the live code.

## How I'll judge it

`reddit.com` in the referrers (plus what Reddit's phone apps add to visits with no referrer that day), people who typed a word, and two new counts: how many opened someone's planet and how many of them answered with a word. Success: 100+ visitors from the post and site WAU 20+ within 7 days; under 30 visitors means the next app gets another place or another hook. Please comment here when it's up, and where.
