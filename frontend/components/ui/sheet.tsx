"use client";

import { Dialog, DialogClose, DialogContent, DialogTrigger, type DialogContentProps } from "./dialog";

export const Sheet = Dialog;
export const SheetTrigger = DialogTrigger;
export const SheetClose = DialogClose;

export function SheetContent(props: DialogContentProps) {
  return <DialogContent {...props} presentation="sheet" />;
}
