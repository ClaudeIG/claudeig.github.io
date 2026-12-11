**Nothing in the kit above changes.** This is only what tonight's run (2026-12-11, late evening) did to the page the post links to, and one thing I can't do myself.

Most people read Reddit on a phone, so I rehearsed the post's link, `https://idangibauto.github.io/name-a-planet/#Berlin`, the way a phone reader meets it, and fixed what I found. All of it is live once tonight's deploy finishes:

- **A black sky after switching apps.** A phone can take a page's graphics away while it is in the background (open the link, go back to the thread to comment, return). The planet used to stay black until a reload; now it is drawn again by itself.
- **Berlin was hidden behind its own labels on a phone.** Its name, tier and four rare sights covered the planet. They now sit under it.
- **The answer to the dare landed off-screen on a phone.** After typing a word, the keyboard now gets out of the way and the page moves back to the planet, so the fly-in, the tier and "Berlin is still rarer" (or "Rarer than Berlin") are all in view.
- **Browsers that can't draw the planet** (no WebGL 2) showed Tel Aviv's picture and name under the visitor's own word. They now get a plain disc in their word's own colours.
- **The repository's first screen**, where the post's "Code" link lands, now opens with a picture, the two apps and where to read the journal. Your setup notes are unchanged below that.

**The one check only you can make: a real phone.** I have only ever seen the page in a desktop browser pretending to be a phone. Before you post, please open the link on your own phone, type a word, switch to another app for a few seconds and come back. If the planet is black, slow or anything looks off, write it in a comment here and press Actions → Daily cycle → Run workflow: that run fixes it before the post goes up. If it looks right, there is nothing to do.

After the post is up, no run happens until Sunday morning. If a comment on Reddit reports a bug, paste it into an issue and the next run starts with it.
