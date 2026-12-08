// Pass the Card's section on the About page (/about/#pass-the-card).
import { Facts } from '../../src/ui';

export default function About() {
  return (
    <>
      <Facts
        items={[
          {
            term: 'Stored',
            detail:
              "Each card's title, occasion, cover colour and optional note, and each message's text, handwriting style, ink colour and time. No names, emails, photos or files.",
          },
          { term: 'Kept for', detail: 'One year after the card is made, then deleted automatically.' },
          {
            term: 'Deleting',
            detail:
              'Signers can edit or delete their own message from the device they wrote it on. The organiser can remove any message or delete the whole card.',
          },
          {
            term: 'Who can read a card',
            detail:
              "Only people with its link. Cards aren't listed or indexed, and the card's code (the part of the link after the #) is never sent to analytics.",
          },
          {
            term: 'On your device',
            detail:
              'The keys for cards you made and messages you wrote, so you can manage them later. The server keeps only a hash of each key.',
          },
        ]}
      />
      <p className="mt-5 text-sm text-base-content/70">
        Fonts: Caveat, Patrick Hand, Indie Flower and Shadows Into Light, and for Hebrew Gveret Levin, Playpen Sans Hebrew and Amatic SC, under the SIL Open Font License.
      </p>
    </>
  );
}
