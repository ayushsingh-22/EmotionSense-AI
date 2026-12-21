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
  { label: "Talk", href: "/talk", icon: stitchIcons.chat_bubble, aliases: [] },
  { label: "Library", href: "/library", icon: stitchIcons.local_library, aliases: [] },
  { label: "Reflect", href: "/reflect", icon: stitchIcons.edit_note, aliases: ["/journal", "/mood", "/insights"] },
  { label: "You", href: "/you", icon: stitchIcons.person, aliases: ["/profile", "/settings", "/auth", "/setup", "/privacy"] },
];

const protectedHeadings: Record<string, string> = {
  "/talk": "Log in to talk with MindHaven",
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
  return (
    <Link href="/" className="inline-flex min-h-11 min-w-0 items-center gap-2 text-on-surface">
      <svg aria-hidden="true" viewBox="0 0 40 40" className="size-9 shrink-0 fill-primary">
        <path d="M20 3Q6 16 20 29Q34 16 20 3Z" />
        <path opacity=".65" d="M3 11Q15 14 18 32Q2 28 3 11M37 11Q25 14 22 32Q38 28 37 11"/>
        <path opacity=".85" d="M0 25Q5 36 19 35Q12 29 0 25M40 25Q35 36 21 35Q28 29 40 25"/>
      </svg>
      <span className="display-face text-[1.38rem] font-semibold tracking-tight">MindHaven</span>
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
                mobile ? "flex-col gap-1 px-0.5 py-1.5 text-label-sm" : "min-h-12 justify-start gap-4 rounded-2xl px-4 py-3 font-medium",
                active
                  ? "bg-primary-container text-on-primary-container font-semibold"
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
  const { user, loading, demo, signOut } = useAuth();
  const signedOut = !loading && !user;
  const heading = protectedHeadings[pathname];
  const publicAuth = pathname.startsWith("/auth/") && !heading && pathname !== "/auth/login";
  const logIn = signedOut && pathname !== "/auth/login" && (
    <Button asChild variant="outline">
      <Link href={heading ? { pathname: "/auth/login", query: { returnTo: pathname } } : "/auth/login"}>Log in</Link>
    </Button>
  );

  return (
    <div className="app-shell min-h-dvh bg-surface text-on-surface">
      <a href="#main-content" className="sr-only z-[110] rounded-full bg-primary px-4 py-3 text-on-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <header className="app-mobile-header sticky top-0 z-30 flex min-w-0 items-center justify-between gap-1 border-b bg-surface-container-lowest px-gutter-md lg:hidden">
        <Brand />
        <div className="flex shrink-0 items-center gap-1">
          {logIn}
          <ThemeToggle />
        </div>
      </header>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--shell-rail)] flex-col gap-gutter-xl overflow-y-auto border-r bg-surface-container-lowest px-5 py-8 lg:flex">
        <div className="px-2"><Brand /></div>
        <nav aria-label="Primary">
          <DestinationLinks signedOut={signedOut} />
        </nav>
        <div className="mt-auto grid gap-2 border-t pt-5">
          <ThemeToggle showLabel />
          {logIn}
        </div>
      </aside>
      <main id="main-content" tabIndex={-1} className="app-main min-w-0 focus:outline-none">
        {demo && (
          <div className="mx-auto mb-5 flex max-w-content flex-wrap items-center justify-between gap-2 rounded-2xl bg-primary-container px-4 py-2 text-on-primary-container">
            <p className="flex-1 text-body-sm"><strong>Demo mode</strong> · Sample replies, transcripts and insights. No alerts are sent. Use test data only. Exit to erase it.</p>
            <Button type="button" variant="outline" onClick={() => void signOut()}>Exit demo</Button>
          </div>
        )}
        <div key={pathname} className="app-route mx-auto min-w-0 max-w-content">
          {demo && publicAuth ? <p>Exit the demo to use account registration or recovery.</p> : heading ? <AuthGuard heading={heading}>{children}</AuthGuard> : children}
        </div>
      </main>
      <nav aria-label="Primary tabs" className="app-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t bg-surface-container-lowest lg:hidden">
        <DestinationLinks mobile signedOut={signedOut} />
      </nav>
    </div>
  );
}
