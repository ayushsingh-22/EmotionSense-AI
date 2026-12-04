"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";

interface Contact {
  contact_name: string;
  contact_email: string;
  contact_phone?: string | null;
  notify_enabled?: boolean;
}

export function EmergencyContactForm({
  userId, onSuccess, onCancel, isModal = false, initialContact,
}: {
  userId: string;
  onSuccess?: () => void;
  onCancel?: () => void;
  isModal?: boolean;
  initialContact?: Contact | null;
}) {
  const id = useId();
  const router = useRouter();
  const [name, setName] = useState(initialContact?.contact_name ?? "");
  const [email, setEmail] = useState(initialContact?.contact_email ?? "");
  const [phone, setPhone] = useState(initialContact?.contact_phone ?? "");
  const [choice, setChoice] = useState<{ email: string; enabled: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const normalized = email.trim().toLowerCase();
  const sameContact = normalized === initialContact?.contact_email.trim().toLowerCase();
  const notifyEnabled = choice?.email === normalized ? choice.enabled : Boolean(sameContact && initialContact?.notify_enabled);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !name.trim() || !normalized) return;
    setBusy(true);
    setError("");
    try {
      await api.post(initialContact ? "/api/emergency/update" : "/api/emergency/save", {
        userId, contactName: name.trim(), contactEmail: email.trim(), contactPhone: phone.trim() || null, notifyEnabled,
      });
      if (onSuccess) onSuccess();
      else if (!isModal) router.push("/");
    } catch {
      setError("Could not save your emergency contact. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <Input label="Contact name" value={name} onChange={event => setName(event.target.value)} autoFocus={isModal && !initialContact} required maxLength={100} disabled={busy} />
      <Input label="Contact email" type="email" value={email} onChange={event => {
        if (event.target.value.trim().toLowerCase() !== normalized) setChoice(null);
        setEmail(event.target.value);
      }} required maxLength={254} disabled={busy} />
      <Input label="Contact phone (optional)" type="tel" value={phone} onChange={event => setPhone(event.target.value)} maxLength={32} disabled={busy} />
      <div className="rounded-lg bg-surface-container-low p-3">
        <label className="flex min-h-11 items-start gap-3 text-body-md">
          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" aria-describedby={id}
            checked={notifyEnabled} onChange={event => setChoice({ email: normalized, enabled: event.target.checked })} disabled={busy} />
          <span className="min-w-0 break-words">Email {name.trim() || "my contact"} if MindHaven notices I may be struggling</span>
        </label>
        <p id={id} className="text-body-sm text-on-surface-variant">This is optional. You can turn email alerts off anytime in your profile.</p>
      </div>
      {error && <p role="alert" className="text-body-sm text-on-error-container rounded bg-error-container p-2">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>}
        <Button type="submit" loading={busy}>{busy ? "Saving…" : "Save contact"}</Button>
      </div>
    </form>
  );
}
