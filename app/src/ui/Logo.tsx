// The site's mark: a rounded tile holding a 2×2 grid of apps, one of them new.
export function Logo({ className = 'size-8' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <rect x="8" y="8" width="7" height="7" rx="2" className="fill-primary-content" />
      <rect x="17" y="8" width="7" height="7" rx="2" className="fill-primary-content" />
      <rect x="8" y="17" width="7" height="7" rx="2" className="fill-primary-content" />
      <rect x="17" y="17" width="7" height="7" rx="2" className="fill-secondary" />
    </svg>
  );
}
