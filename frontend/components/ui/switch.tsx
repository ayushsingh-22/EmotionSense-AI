"use client";

import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root> & { label?: string }
>(({ className, label, id, ...props }, ref) => {
  const generatedId = React.useId();
  const controlId = id ?? generatedId;
  const control = (
    <SwitchPrimitives.Root
      {...props}
      ref={ref}
      id={controlId}
      className={cn("group/switch inline-grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full disabled:opacity-50", className)}
    >
      <span className="flex h-6 w-11 items-center rounded-full border border-outline bg-surface-container-high p-0.5 transition-colors duration-state ease-state group-data-[state=checked]/switch:border-primary group-data-[state=checked]/switch:bg-primary">
        <SwitchPrimitives.Thumb className="block size-4 rounded-full bg-on-surface-variant transition-transform duration-state ease-state data-[state=checked]:translate-x-5 data-[state=checked]:bg-on-primary" />
      </span>
    </SwitchPrimitives.Root>
  );

  return label ? (
    <div className="flex items-center gap-3">
      {control}
      <label htmlFor={controlId} className="text-label-lg">{label}</label>
    </div>
  ) : control;
});
Switch.displayName = "Switch";

export { Switch };
