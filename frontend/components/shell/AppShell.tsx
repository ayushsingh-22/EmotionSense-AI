"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { AuthGuard } from "@/components/auth/AuthGuard";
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

const protectedHeadings: Record<string, string> = {
  "/talk": "Log in to talk with MindHaven",
  "/chat": "Log in to talk with MindHaven",
  "/history": "Log in to view your past conversations",
  "/text": "Log in to use text analysis",
  "/voice": "Log in to use voice analysis",
  "/multimodal": "Log in to use text and voice analysis",
  "/library": "Log in to use your library",
  "/reflect": "Log in to use your reflection tools",
  "/journal": "Log in to view your journal",
  "/journal/calendar": "Log in to view your journal calendar",
  "/mood": "Log in to use your mood check-ins",
  "/insights": "Log in to view your insights",
  "/suggestions": "Log in to view your suggestions",
  "/you": "Log in to manage your account",
  "/profile": "Log in to view your profile",
  "/settings": "Log in to manage your settings",
  "/setup/emergency-contact": "Log in to set up your emergency contact",
  "/auth/change-password": "Log in to change your password",
};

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

function DestinationLinks({ mobile = false, signedOut }: { mobile?: boolean; signedOut: boolean }) {
  const pathname = usePathname();
  return (
    <ul className={mobile ? "grid grid-cols-5 gap-1" : "grid gap-2"}>
      {destinations.map(({ label, href, aliases, icon: Icon }) => {
        const active = pathname === href || aliases.some(path => pathname === path || pathname.startsWith(path + "/"));
        const locked = signedOut && href !== "/";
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
              <span className="flex items-center gap-1">
                {label}
                {locked && <span className="sr-only"> (log in required)</span>}
                {locked && mobile && <Lock className="size-3 shrink-0" aria-hidden="true" />}
              </span>
              {locked && !mobile && <Lock className="ml-auto size-3.5 shrink-0" aria-hidden="true" />}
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
  const signedOut = !loading && !user;
  const heading = protectedHeadings[pathname];
  const logIn = signedOut && (
    <Button asChild variant="text">
      <Link href={heading ? { pathname: "/auth/login", query: { returnTo: pathname } } : "/auth/login"}>Log in</Link>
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
          {logIn}
          <ThemeToggle />
        </div>
      </header>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--shell-rail)] flex-col gap-gutter-xl overflow-y-auto border-r bg-surface-container-low p-gutter-lg lg:flex">
        <div className="px-2"><Brand /></div>
        <nav aria-label="Primary">
          <DestinationLinks signedOut={signedOut} />
        </nav>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          <ThemeToggle showLabel />
          {logIn}
        </div>
      </aside>
      <main id="main-content" tabIndex={-1} className="app-main min-w-0 focus:outline-none">
        <div key={pathname} className="app-route mx-auto min-w-0 max-w-content">
          {heading ? <AuthGuard heading={heading}>{children}</AuthGuard> : children}
        </div>
      </main>
      <nav aria-label="Primary tabs" className="app-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t bg-surface-container-lowest lg:hidden">
        <DestinationLinks mobile signedOut={signedOut} />
      </nav>
    </div>
  );
}
