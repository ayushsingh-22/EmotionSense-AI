import type { ReactNode } from "react";

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="mb-gutter-lg flex flex-wrap items-start justify-between gap-gutter-md">
      <div className="min-w-0">
        <h1 className="text-headline-lg-mobile text-on-surface sm:text-headline-lg">{title}</h1>
        {description && <p className="mt-2 max-w-prose text-body-md text-on-surface-variant">{description}</p>}
      </div>
      {action}
    </header>
  );
}
