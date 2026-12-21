import { BookHeart, CalendarDays, ChartSpline, Heart, LogIn, Settings, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { stitchIcons } from "./icons";

const icons: Record<string, typeof Heart> = {
  "/mood": Heart, "/journal": BookHeart, "/journal/calendar": CalendarDays, "/insights": ChartSpline,
  "/settings": Settings, "/privacy": ShieldCheck, "/auth/login": LogIn,
};

export type HubLink = { href: string; label: string; description: string };

export function HubLinks({ title, description, links }: { title: string; description: string; links: HubLink[] }) {
  const Chevron = stitchIcons.chevron_right;
  return (
    <>
      <PageHeader title={title} description={description} />
      <ul className="grid gap-gutter-md sm:grid-cols-2">
        {links.map(link => {
          const Icon = icons[link.href] || UserRound;
          return (
            <li key={link.href}>
              <Link href={link.href} className="tonal-card flex h-full items-center gap-4 rounded-lg border bg-card p-5 text-on-surface hover:border-primary">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-container text-primary"><Icon aria-hidden="true" /></span>
                <div className="flex-1">
                  <span className="block font-heading text-title-lg">{link.label}</span>
                  <span className="mt-1 block text-body-md text-on-surface-variant">{link.description}</span>
                </div>
                <Chevron className="size-5 shrink-0" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
