import * as React from "react";
import { cn } from "@/lib/utils";
import { Field, type FieldLabelProps } from "./field";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input"> & FieldLabelProps>(
  ({ className, label, error, id, type, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    return (
      <Field id={inputId} label={label} error={error}>
        <input
          {...props}
          ref={ref}
          id={inputId}
          type={type}
          aria-invalid={error ? true : props["aria-invalid"]}
          aria-describedby={[props["aria-describedby"], error && inputId + "-error"].filter(Boolean).join(" ") || undefined}
          className={cn(
            "min-h-11 w-full min-w-0 rounded border border-input bg-surface px-3 py-2 text-base text-on-surface placeholder:text-on-surface-variant aria-[invalid=true]:border-error disabled:opacity-50",
            className,
          )}
        />
      </Field>
    );
  },
);
Input.displayName = "Input";

export { Input };
