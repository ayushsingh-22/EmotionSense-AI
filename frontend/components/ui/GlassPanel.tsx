import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "./card";

interface GlassPanelProps {
  children: ReactNode;
  title?: string;
  icon?: ReactNode;
  className?: string;
}

export function GlassPanel({ children, title, icon, className = "" }: GlassPanelProps) {
  return (
    <Card className={"border " + className}>
      {title && (
        <CardHeader className="flex-row items-center gap-3 space-y-0 p-4 sm:p-6">
          {icon && <span aria-hidden="true" className="rounded-2xl bg-primary-container p-3 text-primary">{icon}</span>}
          <h2 className="text-xl font-bold">{title}</h2>
        </CardHeader>
      )}
      <CardContent className={title ? "px-4 sm:px-6" : "pt-6"}>{children}</CardContent>
    </Card>
  );
}
