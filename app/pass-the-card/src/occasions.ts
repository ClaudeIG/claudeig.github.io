// The occasion pages (/pass-the-card/farewell-card/ and so on): one page per
// kind of card, for people who search for that card. Each page starts a card of
// its occasion and shows ideas for what to write. The ideas are also offered to
// signers on the card page ("Need an idea?"). All the messages were written for
// this site. No DOM access here.
import { OCCASIONS } from './lib';

type OccasionId = (typeof OCCASIONS)[number]['id'];

export interface OccasionPage {
  /** The occasion the page's form starts on (an id in OCCASIONS). */
  id: OccasionId;
  /** The page's folder: /pass-the-card/<slug>/. Never change one that has shipped. */
  slug: string;
  /** The card's name in a sentence: "farewell card". */
  card: string;
  /** "a" or "an", for the card's name. */
  article: 'a' | 'an';
  /** The <title> and the description in the page's <head> (a site test keeps them in step). */
  title: string;
  description: string;
  /** One or two sentences under the heading. */
  intro: string;
  /** Short messages people can borrow. */
  ideas: string[];
}

export const OCCASION_PAGES: OccasionPage[] = [
  {
    id: 'farewell',
    slug: 'farewell-card',
    card: 'farewell card',
    article: 'a',
    title: 'Free group farewell card everyone signs by link · Pass the Card',
    description:
      'Start a free farewell card for a coworker in 15 seconds, paste one link in the team chat and everyone signs. No account, no ads. With ideas for what to write.',
    intro:
      "Someone is leaving and the whole team wants to sign? Start the card here, paste its link in the team chat, and every goodbye lands in one place.",
    ideas: [
      "It won't be the same without you. Good luck, and stay in touch!",
      'Thank you for everything you taught me. Your new team is lucky.',
      "Who's going to answer all my questions now? Go and be great.",
      'You made Mondays better. All the best in what comes next.',
      'Sad for us, happy for you. Congratulations on the new job!',
      "Thanks for the patience, the laughs and the coffee runs. You'll be missed.",
      "Working with you was a highlight of this job. Don't be a stranger.",
      'Good luck! Please leave the snack drawer exactly as it is.',
    ],
  },
  {
    id: 'birthday',
    slug: 'birthday-card',
    card: 'birthday card',
    article: 'a',
    title: 'Free group birthday card everyone signs by link · Pass the Card',
    description:
      'Start a free group birthday card in 15 seconds, share one link and the whole team, class or family signs from their own phone. No account, no ads.',
    intro:
      'One card from the whole team, class or family. Start it here, share the link, and everyone adds a birthday message from their own phone.',
    ideas: [
      'Happy birthday! Hope the cake is big and the meetings are short.',
      'Another year of you making this place better. Have a great one!',
      'Happy birthday from all of us. Today, someone else makes the coffee.',
      'Wishing you a year full of good news and long weekends.',
      "Happy birthday! You don't look a day older than on last year's card.",
      'Hope today is as kind to you as you are to everyone here.',
      'Cheers to you! Lunch is on me next week.',
      "Have the best day. You've earned every candle.",
    ],
  },
  {
    id: 'retirement',
    slug: 'retirement-card',
    card: 'retirement card',
    article: 'a',
    title: 'Free group retirement card everyone signs by link · Pass the Card',
    description:
      'Start a free group retirement card in 15 seconds and share one link: colleagues old and new sign from anywhere. No account, no ads. With ideas for what to write.',
    intro:
      'Years of colleagues in one card. Share the link with the team, old and new, and everyone writes their send-off from wherever they are.',
    ideas: [
      'Congratulations on your retirement! Every morning is Saturday now.',
      'Thank you for all the years, and for everything you taught us on the way.',
      "This place won't be the same without you. Enjoy every minute.",
      "You've earned this. No alarm clock, no meetings, no inbox.",
      'So much of what I know about this job, I learned from you. Thank you.',
      'Happy retirement! Send photos from wherever you end up.',
      "We'll keep your chair warm in case you get bored. Enjoy!",
      'Wishing you health, time and a very long list of plans.',
    ],
  },
  {
    id: 'get-well',
    slug: 'get-well-card',
    card: 'get-well card',
    article: 'a',
    title: 'Free group get-well card everyone signs by link · Pass the Card',
    description:
      'Start a free group get-well card in 15 seconds, share one link and everyone adds a message. No account, no ads. With ideas for what to write.',
    intro:
      'Show someone that everyone is thinking of them. Start a card, share the link, and the messages gather in one place for them to read.',
    ideas: [
      'Thinking of you and wishing you a quick recovery.',
      "Get well soon! It's too quiet here without you.",
      "Rest up and don't even think about work. We've got it covered.",
      'Sending you a big hug and all the strength you need.',
      "One day at a time. We're all cheering for you.",
      'Hope you feel a little better every day.',
      'Your only job right now is to rest. Everything else can wait.',
      "We miss you. Come back when you're ready, not a day sooner.",
    ],
  },
  {
    id: 'thank-you',
    slug: 'thank-you-card',
    card: 'thank-you card',
    article: 'a',
    title: 'Free group thank-you card everyone signs by link · Pass the Card',
    description:
      'Start a free group thank-you card for a teacher, a coach or a colleague in 15 seconds. Share one link and everyone signs. No account, no ads.',
    intro:
      'For a teacher at the end of the year, a coach, a volunteer or a colleague who went the extra mile: one card with a thank-you from everyone.',
    ideas: [
      'Thank you for everything. You made a real difference this year.',
      'We noticed all the extra work. Thank you!',
      'Thank you for your patience, and for always making time for us.',
      'This year was better because of you.',
      'Thanks for believing in us, even on the hard days.',
      "You went far beyond what anyone asked. We're grateful.",
      'We learned so much from you. Thank you.',
      'From all of us: thank you, thank you, thank you.',
    ],
  },
  {
    id: 'new-baby',
    slug: 'new-baby-card',
    card: 'new-baby card',
    article: 'a',
    title: 'Free group new-baby card everyone signs by link · Pass the Card',
    description:
      'Start a free group card for a new baby in 15 seconds, share one link and the whole team or family signs. No account, no ads. With ideas for what to write.',
    intro:
      "A colleague or a friend has a new baby? Collect everyone's good wishes in one card they can read between naps.",
    ideas: [
      'Congratulations! Welcome to the world, little one.',
      'So happy for your growing family. Enjoy every sleepy cuddle.',
      'Wishing you all health, joy and at least a little sleep.',
      'Welcome, baby! You picked wonderful parents.',
      "Congratulations! We can't wait to meet the newest member of the team.",
      "Take your time and soak it all in. We've got things covered here.",
      'The best adventure starts now. Congratulations to you all.',
      'Sending love to the whole family. Photos, please!',
    ],
  },
  {
    id: 'holidays',
    slug: 'holiday-card',
    card: 'holiday card',
    article: 'a',
    title: 'Free group holiday card everyone signs by link · Pass the Card',
    description:
      'Start a free group holiday card for your team, class or family in 15 seconds. Share one link and everyone adds a line. No account, no ads.',
    intro:
      'A holiday card for a team, a class or a family spread over several cities. Everyone adds a line, and nobody has to find a stamp.',
    ideas: [
      'Happy holidays! Thank you for a great year together.',
      'Wishing you a restful break and a wonderful new year.',
      'Merry Christmas to you and your family!',
      'Happy Hanukkah! May your days be full of light.',
      'It was a pleasure working with you this year. See you in January!',
      'Warm wishes from our family to yours.',
      "Here's to rest, good food and a fresh start in the new year.",
      'Happy New Year! Bring on the next one.',
    ],
  },
  {
    id: 'congrats',
    slug: 'congratulations-card',
    card: 'congratulations card',
    article: 'a',
    title: 'Free group congratulations card signed by link · Pass the Card',
    description:
      'Start a free group congratulations card for a promotion, a graduation or a wedding in 15 seconds. Share one link and everyone signs. No account, no ads.',
    intro: 'A promotion, a graduation, a wedding, a big win: one card with congratulations from everybody.',
    ideas: [
      'Congratulations! Nobody deserves this more than you.',
      'So proud of you. This is only the beginning.',
      'You worked hard for this. Enjoy every bit of it.',
      'Well done! We knew you could do it.',
      'Congratulations on the promotion! The team is in good hands.',
      'Congratulations to you both! Wishing you a lifetime of happiness.',
      'Happy graduation! Go and do great things.',
      'Big news, well earned. Cheers to you!',
    ],
  },
];

/** Where an occasion page lives on the site. */
export const occasionHref = (page: OccasionPage) => `/pass-the-card/${page.slug}/`;

export function occasionPage(slug: string): OccasionPage {
  const page = OCCASION_PAGES.find((p) => p.slug === slug);
  if (!page) throw new Error(`No occasion page called "${slug}"`);
  return page;
}

/** Ideas a signer can borrow for a card of this occasion; none for "Something else". */
export function ideasFor(occasion: string): string[] {
  return OCCASION_PAGES.find((p) => p.id === occasion)?.ideas ?? [];
}
