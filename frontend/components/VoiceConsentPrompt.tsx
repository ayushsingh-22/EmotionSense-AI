"use client";

import { useEffect, useRef, useState } from "react";
import { wellbeing } from "@/lib/wellbeing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";

export function VoiceConsentPrompt() {
  const [reply, setReply] = useState<null | ((ok: boolean) => void)>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setReply(() => (event as CustomEvent<{ resolve: (ok: boolean) => void }>).detail.resolve);
    };
    window.addEventListener("mindhaven:voice-consent", handler);
    return () => window.removeEventListener("mindhaven:voice-consent", handler);
  }, []);

  function close(allowed: boolean) {
    reply?.(allowed);
    setReply(null);
    setError("");
  }

  async function allow() {
    setBusy(true);
    try {
      await wellbeing.consent("voice_processing", true);
      close(true);
    } catch {
      setError("Could not save your choice. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(reply)} onOpenChange={open => { if (!open && !busy) close(false); }}>
      <DialogContent title="Allow voice processing?"
        description="Your audio is sent to our speech provider to process your recording. You can turn this off later in Privacy & consent."
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (trigger.current?.isConnected) trigger.current.focus();
        }}
      >
        {error && <p role="alert" className="mb-3 rounded bg-error-container p-2 text-on-error-container">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => close(false)}>Not now</Button>
          <Button type="button" loading={busy} onClick={allow}>Allow</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
