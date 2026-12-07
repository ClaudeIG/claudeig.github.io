// Name a Planet's section on the About page (/about/#name-a-planet).
import { Facts } from '../../src/ui';

export default function About() {
  return (
    <Facts
      items={[
        { term: 'Stored', detail: 'Nothing. There is no account and no server behind this app.' },
        {
          term: 'Your word',
          detail:
            'The planet is worked out and drawn in your browser. The word stays in the link, after the #, which browsers never send to a server, and it is never sent to analytics.',
        },
        { term: 'Kept for', detail: 'Nothing is kept, so nothing needs deleting.' },
      ]}
    />
  );
}
