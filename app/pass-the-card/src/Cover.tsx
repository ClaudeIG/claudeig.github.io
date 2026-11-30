// The front of a card: its colour, the occasion's emoji and the title.
import type { ReactNode } from 'react';
import { COVERS, known } from './lib';

export function Cover({
  cover,
  emoji,
  size = 'full',
  closed = false,
  children,
}: {
  cover: string;
  emoji: string;
  size?: 'full' | 'small';
  closed?: boolean;
  children: ReactNode;
}) {
  const classes = ['cover', `cover-${known(COVERS, cover)}`, size === 'small' && 'cover-small', closed && 'cover-closed'];
  return (
    <div className={classes.filter(Boolean).join(' ')}>
      <div className="cover-emoji" aria-hidden="true">
        {emoji}
      </div>
      {children}
    </div>
  );
}
