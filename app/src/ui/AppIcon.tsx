// An app's icon: its emoji on a tinted, rounded tile, like an icon on a phone's home screen.
import type { StoreApp, Tint } from '../store/apps';

// Tints are the app's "art", so they stay the same in light and dark mode.
const TINT: Record<Tint, string> = {
  rose: 'bg-[#ffe1e8] ring-[#f9c4d1]',
  amber: 'bg-[#fff0c2] ring-[#f6dc8f]',
  mint: 'bg-[#d6f5e6] ring-[#ade8cb]',
  sky: 'bg-[#dbedff] ring-[#b5d8fb]',
  lilac: 'bg-[#ebe3ff] ring-[#d3c4fb]',
  slate: 'bg-[#e8edf3] ring-[#cfd8e3]',
};

const SIZE = {
  xs: 'size-7 rounded-[0.55rem] text-base',
  sm: 'size-10 rounded-xl text-xl',
  md: 'size-14 rounded-2xl text-[1.9rem]',
  // On a phone the store's tiles are tight, so the largest size steps down there.
  lg: 'size-14 rounded-2xl text-[1.9rem] sm:size-16 sm:rounded-[1.15rem] sm:text-[2.2rem]',
} as const;

export function AppIcon({ app, size = 'md' }: { app: Pick<StoreApp, 'icon' | 'tint'>; size?: keyof typeof SIZE }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center leading-none ring-1 ring-inset ${TINT[app.tint ?? 'slate']} ${SIZE[size]}`}
    >
      {app.icon}
    </span>
  );
}
