'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CalendarDays, Check, ChevronRight, KeyRound, Mail, Pencil } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function ProfileIdentity({ settings = false }: { settings?: boolean }) {
  const { profile, user, updateProfile, googleOnly } = useAuth();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const name = profile?.full_name?.trim() || user?.name || 'Your profile';
  const email = profile?.email || user?.email;
  const joined = profile?.created_at && Number.isFinite(Date.parse(profile.created_at))
    ? new Date(profile.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;
  const initials = name.split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase();

  async function save() {
    if (!draft?.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      await updateProfile({ full_name: draft.trim() });
      setDraft(null);
    } catch {
      setError('Could not save your name. Please try again.');
    } finally { setSaving(false); }
  }

  return (
    <section aria-label="Profile information" className="overflow-hidden rounded-xl border bg-card shadow-soft">
      <div className="h-24 bg-cover sm:h-32" style={{ backgroundImage: "url('/media/images/haven.webp')", backgroundPosition: 'center 56%' }} />
      <div className="px-5 pb-5 sm:px-7">
        <div className="-mt-11 mb-3 grid size-24 place-items-center rounded-full border-[5px] border-card bg-primary-container text-3xl font-semibold text-primary" aria-hidden="true">{initials}</div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="display-face break-words text-2xl font-semibold">{name}</h2>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-body-sm text-muted-foreground">
              {email && <span className="flex min-w-0 items-center gap-2"><Mail size={16} className="shrink-0" aria-hidden="true" /><span className="break-all">{email}</span></span>}
              {joined && <span className="flex items-center gap-2"><CalendarDays size={16} aria-hidden="true" /> Member since {joined}</span>}
            </div>
          </div>
          {draft === null && <Button variant="outline" disabled={!profile} onClick={() => setDraft(profile?.full_name || '')}>
            <Pencil aria-hidden="true" /> Edit name
          </Button>}
        </div>

        {draft !== null && (
          <form className="mt-5 space-y-3 rounded-2xl bg-surface-container-low p-4"
            onSubmit={event => { event.preventDefault(); void save(); }}>
            <label htmlFor="fullName" className="block font-medium">Full name</label>
            <Input id="fullName" autoComplete="name" autoFocus value={draft} disabled={saving}
              onChange={event => setDraft(event.target.value)} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={!draft.trim() || saving} type="submit"><Check aria-hidden="true" />{saving ? 'Saving…' : 'Save changes'}</Button>
              <Button type="button" disabled={saving} variant="ghost" onClick={() => { setDraft(null); setError(''); }}>Cancel</Button>
            </div>
            {error && <p role="alert" className="text-sm text-error">{error}</p>}
          </form>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm font-medium text-primary">
          <Link href="/auth/change-password" className="inline-flex min-h-11 items-center gap-2 hover:underline">
            <KeyRound size={17} aria-hidden="true" /> {googleOnly ? 'Account security' : 'Change password'}
          </Link>
          <Link href={settings ? '/profile' : '/settings'} className="inline-flex min-h-11 items-center gap-1 hover:underline">
            {settings ? 'Full profile' : 'Settings'} <ChevronRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
