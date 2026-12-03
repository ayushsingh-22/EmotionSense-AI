"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { stitchIcons } from "./icons";

const destinations = [
  { label: "Home", href: "/", icon: stitchIcons.home, aliases: ["/suggestions"] },
  { label: "Talk", href: "/talk", icon: stitchIcons.chat_bubble, aliases: ["/chat", "/history", "/voice", "/text", "/multimodal"] },
  { label: "Library", href: "/library", icon: stitchIcons.local_library, aliases: [] },
  { label: "Reflect", href: "/reflect", icon: stitchIcons.edit_note, aliases: ["/journal", "/mood", "/insights"] },
  { label: "You", href: "/you", icon: stitchIcons.person, aliases: ["/profile", "/settings", "/auth", "/setup", "/privacy"] },
];

function Brand() {
  const Sun = stitchIcons.wb_sunny;
  return (
    <Link href="/" className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-full font-heading text-title-lg text-on-surface">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sunshine-container text-on-sunshine-container">
        <Sun className="size-5" aria-hidden="true" />
      </span>
      <span>MindHaven</span>
    </Link>
  );
}

function DestinationLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  return (
    <ul className={mobile ? "grid grid-cols-5 gap-1" : "grid gap-2"}>
      {destinations.map(({ label, href, aliases, icon: Icon }) => {
        const active = pathname === href || aliases.some(path => pathname === path || pathname.startsWith(path + "/"));
        return (
          <li key={href} className="min-w-0">
            <Link
              href={href}
              aria-current={active ? (pathname === href ? "page" : "location") : undefined}
              className={cn(
                "flex min-h-11 min-w-0 items-center justify-center rounded-full transition-colors duration-state ease-state",
                mobile ? "flex-col gap-1 px-0.5 py-1.5 text-label-sm" : "justify-start gap-3 px-4 py-2 text-label-lg",
                active
                  ? mobile ? "bg-surface-variant text-primary" : "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface",
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const signIn = !loading && !user && (
    <Button asChild variant="text">
      <Link href="/auth/login">Sign in</Link>
    </Button>
  );

  return (
    <div className="app-shell min-h-dvh bg-surface text-on-surface">
      <a href="#main-content" className="sr-only z-[110] rounded-full bg-primary px-4 py-3 text-on-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <header className="app-mobile-header sticky top-0 z-30 flex min-w-0 items-center justify-between gap-1 border-b bg-surface px-gutter-md lg:hidden">
        <Brand />
        <div className="flex shrink-0 items-center gap-1">
          {signIn}
          <ThemeToggle />
        </div>
      </header>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--shell-rail)] flex-col gap-gutter-xl overflow-y-auto border-r bg-surface-container-low p-gutter-lg lg:flex">
        <div className="px-2"><Brand /></div>
        <nav aria-label="Primary">
          <DestinationLinks />
        </nav>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          <ThemeToggle showLabel />
          {signIn}
        </div>
      </aside>
      <main id="main-content" tabIndex={-1} className="app-main min-w-0 focus:outline-none">
        <div key={pathname} className="app-route mx-auto min-w-0 max-w-content">{children}</div>
      </main>
      <nav aria-label="Primary tabs" className="app-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t bg-surface-container-lowest lg:hidden">
        <DestinationLinks mobile />
      </nav>
    </div>
  );
}
