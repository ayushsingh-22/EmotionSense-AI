import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { stitchIcons } from "./icons";

export type HubLink = { href: string; label: string; description: string };

export function HubLinks({ title, description, links }: { title: string; description: string; links: HubLink[] }) {
  const Chevron = stitchIcons.chevron_right;
  return (
    <>
      <PageHeader title={title} description={description} />
      <ul className="grid gap-gutter-md sm:grid-cols-2">
        {links.map(link => (
          <li key={link.href}>
            <Link href={link.href} className="flex min-h-20 items-center justify-between gap-4 rounded-lg border bg-surface-container-low p-gutter-md text-on-surface transition-colors duration-state ease-state hover:bg-surface-container">
              <div>
                <span className="block font-heading text-title-lg">{link.label}</span>
                <span className="mt-1 block text-body-md text-on-surface-variant">{link.description}</span>
              </div>
              <Chevron className="size-5 shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
