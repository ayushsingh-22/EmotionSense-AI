'use client';
// Distress support block. ALWAYS rendered above suggestions; never collapsible or hidden;
// receives focus on mount and is announced to screen readers. Never links to the AI chat.
// Wording comes from the API (backend reasons.js, PENDING SAFETY REVIEW).
import { useEffect, useRef } from 'react';
import type { SupportBlock as Support } from '@/lib/recommendations';

export const telHref = (tel: string) => `tel:${tel.replace(/[^\d+]/g, '')}`;

export function SupportBlock({ support, autoFocus = true }: { support: Support; autoFocus?: boolean }) {
  const heading = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => { if (autoFocus) heading.current?.focus(); }, [autoFocus]);
  return (
    // PENDING SAFETY REVIEW (D6): the wording still needs review before launch. The review
    // status is internal only (backend SUPPORT_BLOCK.reviewStatus + tests); the API never
    // sends it, so users see only the approved text and the phone links.
    <section aria-labelledby="support-heading" data-section="support"
      className="space-y-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 text-amber-950 dark:bg-amber-950 dark:text-amber-50">
      <h2 id="support-heading" ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none focus-visible:ring-2 focus-visible:ring-amber-600">{support.title}</h2>
      <div aria-live="assertive" className="space-y-2">
        {support.body.map((line, i) => <p key={i}>{line}</p>)}
      </div>
      <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" aria-label="Support phone numbers">
        {support.contacts.map(c => (
          <li key={c.tel}>
            <a href={telHref(c.tel)} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-amber-700 px-4 py-2 font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900 sm:w-auto">
              {c.label}: {c.tel}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
