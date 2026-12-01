// Links to the occasion pages, as a row of buttons: on the app's home page and
// at the foot of each occasion page.
import { occasionOf } from './lib';
import { OCCASION_PAGES, occasionHref } from './occasions';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function OccasionLinks({ except }: { except?: string }) {
  return (
    <ul className="flex flex-wrap gap-2.5">
      {OCCASION_PAGES.filter((page) => page.slug !== except).map((page) => (
        <li key={page.slug}>
          <a href={occasionHref(page)} className="btn rounded-full font-medium">
            <span aria-hidden="true">{occasionOf(page.id).emoji}</span>
            {capital(page.card)}
          </a>
        </li>
      ))}
    </ul>
  );
}
