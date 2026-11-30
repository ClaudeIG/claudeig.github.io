// Building blocks for an app's pages. Prefer these to hand-made markup, so
// every app looks like part of one site.
import type { ReactNode } from 'react';
import { CheckIcon } from './icons';

/** A page section with a heading. `id` makes it linkable. */
export function Section({
  id,
  title,
  intro,
  children,
  className = '',
}: {
  id?: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = `${id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-title`;
  return (
    <section id={id} aria-labelledby={headingId} className={`py-10 sm:py-12 ${className}`}>
      <h2 id={headingId} className="text-2xl font-bold sm:text-3xl">
        {title}
      </h2>
      {intro && <p className="mt-2 max-w-2xl text-base-content/70">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** Short reassurances, such as "Free" and "No account", as a row of chips. */
export function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className="badge badge-lg gap-1.5 border-base-300 bg-base-100 font-medium">
          <CheckIcon className="size-4 text-primary" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/**
 * Numbered steps. Only for things that really happen in order.
 * `layout="row"` puts them side by side on wide screens; `"column"` stacks them, for a narrow column.
 */
export function Steps({
  items,
  layout = 'row',
}: {
  items: { title: string; text: ReactNode }[];
  layout?: 'row' | 'column';
}) {
  const number = 'grid size-8 shrink-0 place-items-center rounded-full bg-primary font-display text-sm font-bold text-primary-content';
  if (layout === 'column') {
    return (
      <ol className="space-y-6">
        {items.map((item, i) => (
          <li key={item.title} className="flex gap-4">
            <span aria-hidden="true" className={number}>
              {i + 1}
            </span>
            <div>
              <h3 className="text-lg leading-8 font-bold">{item.title}</h3>
              <p className="mt-0.5 text-base-content/75">{item.text}</p>
            </div>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ol className="grid gap-4 sm:grid-cols-3">
      {items.map((item, i) => (
        <li key={item.title} className="rounded-box border border-base-300 p-5">
          <span aria-hidden="true" className={number}>
            {i + 1}
          </span>
          <h3 className="mt-4 text-lg font-bold">{item.title}</h3>
          <p className="mt-1 text-base-content/75">{item.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** Questions and answers that open in place (no JavaScript needed). */
export function Faq({ items }: { items: { q: string; a: ReactNode }[] }) {
  return (
    <div className="divide-y divide-base-300 rounded-box border border-base-300">
      {items.map((item) => (
        <details key={item.q} className="collapse collapse-plus rounded-none">
          <summary className="collapse-title pe-12 font-semibold">{item.q}</summary>
          <div className="collapse-content text-base-content/80">
            <p>{item.a}</p>
          </div>
        </details>
      ))}
    </div>
  );
}

/** Short facts as term and detail, such as what an app stores and for how long. */
export function Facts({ items }: { items: { term: string; detail: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-[0.95rem] sm:grid-cols-[9.5rem_1fr]">
      {items.map((item) => (
        <div key={item.term} className="contents">
          <dt className="font-semibold">{item.term}</dt>
          <dd className="text-base-content/80">{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}
