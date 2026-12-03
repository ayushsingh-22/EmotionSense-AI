import type { ReactNode } from "react";

export interface FieldLabelProps {
  label?: string;
  error?: string;
}

export function Field({ id, label, error, children }: FieldLabelProps & { id: string; children: ReactNode }) {
  if (!label && !error) return children;

  return (
    <div className="grid min-w-0 gap-2">
      {label && <label htmlFor={id} className="text-label-lg text-on-surface">{label}</label>}
      {children}
      {error && <p id={id + "-error"} className="text-body-sm text-error">{error}</p>}
    </div>
  );
}
