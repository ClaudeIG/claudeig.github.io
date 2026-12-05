// The recipient's opening: the card arrives in a sealed envelope. Pressing it
// breaks the seal, the flap opens, the card rises out with a burst of confetti
// (snow for a holiday card), and then the page shows the card with its messages arriving one by one
// (.view-open in app.css). With "reduce motion" on, the card simply opens.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { confetti, snow } from './confetti';
import { COVERS, known } from './lib';

function calm(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The envelope's drawing. Its size follows the CSS variable --w (its width). */
export function EnvelopeArt({
  cover,
  emoji,
  className = '',
  style,
  children,
}: {
  cover: string;
  emoji: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const liner = `cover-${known(COVERS, cover)}`;
  return (
    <div className={`envelope ${className}`} style={style} aria-hidden="true">
      <div className="env-shadow" />
      <div className={`env-back ${liner}`} />
      <div className="env-flap">
        <div className="env-flap-out" />
        <div className={`env-flap-in ${liner}`} />
      </div>
      {children}
      <div className="env-pocket" />
      <div className="env-fold" />
      <div className="env-seal">{emoji}</div>
    </div>
  );
}

export function Envelope({
  cover,
  emoji,
  title,
  burst = 'confetti',
  heading,
  level: Heading = 'h1',
  sub,
  button,
  onOpen,
  onDone,
}: {
  cover: string;
  emoji: string;
  /** The words on the front of the card inside. */
  title: string;
  /** What flies out with the card (burstOf in lib.ts). */
  burst?: 'confetti' | 'snow';
  heading: string;
  /** The heading's level: h1 on the recipient's page, h2 where the page has its own h1. */
  level?: 'h1' | 'h2';
  sub?: string;
  /** The label of the button that opens it. */
  button: string;
  /** Called at once when the visitor opens the envelope. */
  onOpen?: () => void;
  /** Called when the card is out: show the open card now. */
  onDone: () => void;
}) {
  const [opening, setOpening] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  function open(): void {
    if (opening) return;
    onOpen?.();
    if (calm()) {
      onDone();
      return;
    }
    setOpening(true);
    try {
      navigator.vibrate?.(12);
    } catch {
      // No haptics here.
    }
    timers.current.push(
      window.setTimeout(() => {
        const box = stage.current?.querySelector('.envelope')?.getBoundingClientRect();
        if (box) (burst === 'snow' ? snow : confetti)(box.left + box.width / 2, box.top + box.height * 0.15);
      }, 850),
      window.setTimeout(() => {
        // Where the browser can, the small card grows into the open one.
        const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
        if (typeof doc.startViewTransition === 'function') doc.startViewTransition(() => flushSync(onDone));
        else onDone();
      }, 1550),
    );
  }

  // The envelope leans towards a mouse. Touch screens get the floating only.
  function lean(event: PointerEvent<HTMLElement>): void {
    if (event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--tx', (((event.clientX - box.left) / box.width - 0.5) * 2).toFixed(3));
    event.currentTarget.style.setProperty('--ty', (((event.clientY - box.top) / box.height - 0.5) * 2).toFixed(3));
  }

  function settle(event: PointerEvent<HTMLElement>): void {
    event.currentTarget.style.setProperty('--tx', '0');
    event.currentTarget.style.setProperty('--ty', '0');
  }

  const liner = `cover-${known(COVERS, cover)}`;
  return (
    <section
      ref={stage}
      className={`stage${opening ? ' is-opening' : ''}`}
      aria-label="A card in an envelope"
      onPointerMove={lean}
      onPointerLeave={settle}
    >
      <div className={`stage-glow ${liner}`} aria-hidden="true" />
      <div className="stage-head">
        <Heading className="stage-title text-3xl font-bold tracking-tight sm:text-4xl">{heading}</Heading>
        {sub && <p className="mt-2 text-base-content/75">{sub}</p>}
      </div>
      <div className="env-press" onClick={open}>
        <EnvelopeArt cover={cover} emoji={emoji}>
          <div className={`env-card cover ${liner}`}>
            <div className="cover-emoji">{emoji}</div>
            <p className="cover-title" dir="auto">
              {title}
            </p>
          </div>
        </EnvelopeArt>
      </div>
      <p className="stage-action">
        <button className="btn btn-primary btn-lg rounded-full px-8" type="button" onClick={open}>
          {button}
        </button>
      </p>
    </section>
  );
}
