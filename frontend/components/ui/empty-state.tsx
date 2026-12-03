import type { ReactNode } from "react";
import { Card } from "./card";

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <Card variant="tonal" className="grid justify-items-start gap-2 p-gutter-lg">
      <h2 className="text-title-lg">{title}</h2>
      <p className="max-w-prose text-body-md text-on-surface-variant">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}
