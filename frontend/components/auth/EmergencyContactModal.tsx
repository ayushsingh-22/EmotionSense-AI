"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmergencyContactForm } from "./EmergencyContactForm";

export function EmergencyContactModal({
  userId, isOpen, blocking = false, onClose, onSuccess,
}: {
  userId: string;
  isOpen: boolean;
  blocking?: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);

  function close() {
    setShowForm(false);
    onClose();
  }

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open) close(); }}>
      <DialogContent title="Add an emergency contact"
        description={blocking
          ? "Add a trusted contact to start a conversation. Email alerts are optional, sent only with your consent, and can be turned off anytime."
          : "You can add someone you trust. MindHaven can email them if it notices you may be struggling, only if you choose to allow it."}
        onOpenAutoFocus={() => { returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (returnTo.current?.isConnected && returnTo.current !== document.body) returnTo.current.focus();
          else document.querySelector<HTMLElement>("[data-talk-focus], #main-content")?.focus();
          returnTo.current = null;
        }}
      >
        {showForm ? (
          <EmergencyContactForm userId={userId} isModal onCancel={close} onSuccess={() => { close(); onSuccess?.(); }} />
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>{blocking ? "Back to Talk" : "Not now"}</Button>
            <Button type="button" onClick={() => setShowForm(true)}>Add contact</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
