'use client';
// Distress support block. ALWAYS rendered above suggestions; never collapsible or hidden;
// receives focus on mount and is announced to screen readers. Never links to the AI chat.
// Wording comes from the API (backend reasons.js, PENDING SAFETY REVIEW).
import { useEffect, useRef } from 'react';
import { Phone } from 'lucide-react';
import type { SupportBlock as Support } from '@/lib/recommendations';

export const telHref = (tel: string) => `tel:${tel.replace(/[^\d+]/g, '')}`;

export function SupportBlock({ support, autoFocus = true, headingId = "support-heading" }: { support: Support; headingId?: string; autoFocus?: boolean }) {
  const heading = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => { if (autoFocus) heading.current?.focus(); }, [autoFocus]);
  return (
    // PENDING SAFETY REVIEW (D6): the wording still needs review before launch. The review
    // status is internal only (backend SUPPORT_BLOCK.reviewStatus + tests); the API never
    // sends it, so users see only the approved text and the phone links.
    <section aria-labelledby={headingId} data-section="support"
      className="space-y-gutter-md rounded-xl border border-outline-variant bg-surface-container-low p-gutter-lg text-on-surface sm:p-gutter-xl">
      <h2 id={headingId} ref={heading} tabIndex={-1} className="text-headline-lg-mobile sm:text-headline-lg">{support.title}</h2>
      <div aria-live="assertive" className="max-w-prose space-y-2 text-body-md text-on-surface-variant">
        {support.body.map((line, i) => <p key={i}>{line}</p>)}
      </div>
      <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" aria-label="Support phone numbers">
        {support.contacts.map(c => (
          <li key={c.tel}>
            <a href={telHref(c.tel)} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-outline bg-surface-container-lowest px-5 py-2 text-label-lg text-on-surface hover:bg-surface-variant sm:w-auto">
              <Phone className="size-4 shrink-0" aria-hidden="true" />
              {c.label}: {c.tel}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
