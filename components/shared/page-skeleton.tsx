export function PageSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-6">
      <span className="sr-only">Chargement…</span>
      <div className="grid gap-2" aria-hidden="true">
        <div className="bg-muted h-7 w-56 animate-pulse rounded-md" />
        <div className="bg-muted h-4 w-72 animate-pulse rounded-md" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="bg-muted h-24 animate-pulse rounded-xl" />
        ))}
      </div>
      <div className="bg-muted h-40 animate-pulse rounded-xl" aria-hidden="true" />
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div role="status" aria-live="polite" className="mx-auto w-full max-w-md">
      <span className="sr-only">Chargement…</span>
      <div className="bg-muted h-96 animate-pulse rounded-xl" aria-hidden="true" />
    </div>
  );
}
