// The page GitHub Pages shows for any address that has no page (dist/404.html).
import { Container, PageShell } from '../ui';

export default function NotFoundPage() {
  return (
    <PageShell>
      <Container className="max-w-2xl py-24 text-center sm:py-32">
        <p className="font-display text-7xl font-bold text-primary">404</p>
        <h1 className="mt-4 text-3xl font-bold sm:text-4xl">Nothing at this address</h1>
        <p className="mt-4 text-base-content/75">
          If someone sent you a link, check that the whole link was copied, including any part after a #.
        </p>
        <a className="btn btn-primary mt-8 rounded-full px-6" href="/">
          See all the apps
        </a>
      </Container>
    </PageShell>
  );
}
