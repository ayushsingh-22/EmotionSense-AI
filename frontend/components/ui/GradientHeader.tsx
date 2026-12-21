import type { ReactNode } from "react";

interface GradientHeaderProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  className?: string;
}

export function GradientHeader({ title, subtitle, icon, className = "" }: GradientHeaderProps) {
  return (
    <header className={"flex flex-col gap-2 " + className}>
      <div className="flex items-center gap-3">
        {icon && <span aria-hidden="true">{icon}</span>}
        <h1 className="text-headline-lg-mobile sm:text-headline-lg">{title}</h1>
      </div>
      {subtitle && <p className="text-body-md text-muted-foreground">{subtitle}</p>}
    </header>
  );
}
