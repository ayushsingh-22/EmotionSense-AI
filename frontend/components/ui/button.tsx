import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { LoaderCircle } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const primary = "bg-primary text-on-primary hover:bg-primary/90 hover:shadow-soft";
const danger = "bg-error text-on-error hover:shadow-soft";
const text = "text-primary hover:bg-surface-container-high";

const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full text-label-lg transition-colors duration-state ease-state focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary, danger, text,
        default: primary,
        destructive: danger,
        secondary: "bg-secondary-container text-on-secondary-container hover:shadow-soft",
        outline: "border border-outline bg-surface text-on-surface hover:bg-surface-container-high",
        ghost: "text-on-surface hover:bg-surface-variant hover:text-on-surface-variant",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "px-4 py-2",
        sm: "px-3 py-2",
        lg: "min-h-12 px-7 py-3 text-base",
        icon: "min-w-11 p-2",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export interface ButtonProps extends React.ComponentPropsWithoutRef<"button">, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ asChild, loading, className, variant, size, children, disabled, type, onClick, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size }), className);
    if (asChild) {
      return (
        <Slot
          {...props}
          ref={ref}
          className={classes}
          aria-busy={loading || undefined}
          aria-disabled={disabled || loading || undefined}
          tabIndex={disabled || loading ? -1 : props.tabIndex}
          onClickCapture={disabled || loading ? event => {
            event.preventDefault();
            event.stopPropagation();
          } : props.onClickCapture}
          onClick={onClick}
        >
          {children}
        </Slot>
      );
    }
    return (
      <button
        {...props}
        ref={ref}
        className={classes}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        onClick={onClick}
      >
        {loading && <LoaderCircle className="animate-spin" aria-hidden="true" />}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";

interface IconButtonProps extends Omit<ButtonProps, "asChild" | "size" | "aria-label"> {
  label: string;
}

const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, type = "button", ...props }, ref) =>
    <Button {...props} ref={ref} type={type} size="icon" aria-label={label} />,
);
IconButton.displayName = "IconButton";

export { Button, IconButton, buttonVariants };
