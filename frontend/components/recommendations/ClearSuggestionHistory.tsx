'use client';
// Settings → "Clear suggestion history" (DELETE /api/me/recommendations) with confirmation.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { recommendations, suggestionErrorMessage, SUGGESTIONS_KEY } from '@/lib/recommendations';

export const CLEAR_EXPLANATION = 'Deletes the suggestions MindHaven has made for you and which ones you picked. Your activity history and feedback are kept.';

export function ClearSuggestionHistory() {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [failed, setFailed] = useState(false);
  const clear = async () => {
    setBusy(true); setMessage(''); setFailed(false);
    try {
      await recommendations.clear();
      try { sessionStorage.removeItem(SUGGESTIONS_KEY); } catch { /* ignore */ }
      setMessage('Your suggestion history was cleared.');
    } catch (e) { setFailed(true); setMessage(suggestionErrorMessage(e, 'clear')); }
    finally { setBusy(false); }
  };
  return (
    <section aria-labelledby="clear-suggestions-heading" className="space-y-3 rounded-xl border p-6">
      <h2 id="clear-suggestions-heading" className="text-xl font-semibold">Suggestion history</h2>
      <p className="text-sm text-muted-foreground">{CLEAR_EXPLANATION}</p>
      <AlertDialog>
        <AlertDialogTrigger asChild><Button variant="outline" disabled={busy} aria-busy={busy}>{busy ? 'Clearing…' : 'Clear suggestion history'}</Button></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear suggestion history?</AlertDialogTitle>
            <AlertDialogDescription>{CLEAR_EXPLANATION} This can&apos;t be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void clear()}>Clear history</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {message && <p role={failed ? 'alert' : 'status'} className={`text-sm ${failed ? 'text-red-700 dark:text-red-300' : ''}`}>{message}</p>}
    </section>
  );
}
