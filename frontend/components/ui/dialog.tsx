"use client";

import type { ReactNode } from "react";
import * as Radix from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { IconButton } from "./button";
import { cn } from "@/lib/utils";

export const Dialog = Radix.Root;
export const DialogTrigger = Radix.Trigger;
export const DialogClose = Radix.Close;

export interface DialogContentProps {
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
  onCloseAutoFocus?: React.ComponentProps<typeof Radix.Content>["onCloseAutoFocus"];
  onOpenAutoFocus?: React.ComponentProps<typeof Radix.Content>["onOpenAutoFocus"];
}

const position = {
  dialog: "left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl",
  sheet: "inset-x-0 bottom-0 w-full rounded-t-xl pb-[calc(var(--gutter-lg)+env(safe-area-inset-bottom))] sm:left-auto sm:top-0 sm:h-dvh sm:max-h-dvh sm:w-full sm:max-w-md sm:rounded-l-xl sm:rounded-tr-none",
};

export function DialogContent({ title, description, children, className, onCloseAutoFocus, onOpenAutoFocus, presentation = "dialog" }: DialogContentProps & { presentation?: keyof typeof position }) {
  return (
    <Radix.Portal>
      <Radix.Overlay className="fixed inset-0 z-50 bg-scrim/55 data-[state=open]:animate-in data-[state=open]:fade-in-0 duration-enter" />
      <Radix.Content onCloseAutoFocus={onCloseAutoFocus} onOpenAutoFocus={onOpenAutoFocus} className={cn("fixed z-50 max-h-[calc(100dvh-2rem)] overflow-y-auto border bg-surface text-on-surface shadow-soft data-[state=open]:animate-in data-[state=open]:fade-in-0 duration-enter", position[presentation], className)}>
        <div className="p-gutter-lg">
          <div className="flex items-start justify-between gap-3">
            <Radix.Title className="text-headline-md">{title}</Radix.Title>
            <Radix.Close asChild>
              <IconButton label="Close" variant="text"><X aria-hidden="true" /></IconButton>
            </Radix.Close>
          </div>
          <Radix.Description className="mb-4 text-body-md text-on-surface-variant">{description}</Radix.Description>
          {children}
        </div>
      </Radix.Content>
    </Radix.Portal>
  );
}
