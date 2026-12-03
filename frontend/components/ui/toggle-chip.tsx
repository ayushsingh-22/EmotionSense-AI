import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

type ToggleChipProps = Omit<ComponentPropsWithoutRef<"button">, "aria-pressed"> & { pressed: boolean };

export function ToggleChip({ pressed, className, ...props }: ToggleChipProps) {
  return (
    <button
      type="button"
      {...props}
      aria-pressed={pressed}
      className={cn(
        "min-h-11 rounded-full border px-4 py-2 text-label-lg transition-colors duration-state ease-state disabled:opacity-50",
        pressed ? "border-primary bg-primary-container text-on-primary-container" : "border-outline bg-surface text-on-surface hover:bg-surface-variant",
        className,
      )}
    />
  );
}
