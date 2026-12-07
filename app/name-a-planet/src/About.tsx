// Name a Planet's section on the About page (/about/#name-a-planet).
import { Facts } from '../../src/ui';

export default function About() {
  return (
    <Facts
      items={[
        { term: 'Stored', detail: 'Nothing on a server: there is no account and no server behind this app.' },
        {
          term: 'In your browser',
          detail:
            'The planets you find, so you can see them again, and whether you turned the sound off. They stay on your device (local storage) until you press “Forget my planets” or clear your browser’s data.',
        },
        {
          term: 'Your word',
          detail:
            'The planet is worked out and drawn in your browser. The word stays in the link, after the #, which browsers never send to a server, and it is never sent to analytics.',
        },
        { term: 'Sound', detail: 'Made by your browser as you play. No sound files are downloaded.' },
      ]}
    />
  );
}
