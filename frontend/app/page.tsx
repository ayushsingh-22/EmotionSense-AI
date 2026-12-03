"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { BookOpen, Heart, MessageCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { HomeActivities } from "@/components/home/HomeActivities";
import { QuietMomentIllustration } from "@/components/home/QuietMomentIllustration";
import { RightNowCard } from "@/components/recommendations/RightNowCard";
import { Button } from "@/components/ui/button";

function HomeHero({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="grid items-center gap-gutter-lg md:grid-cols-[minmax(0,1fr)_40%]">
      <div className="min-w-0">
        <h1 className="break-words font-heading text-display-lg-mobile sm:text-display-lg">{title}</h1>
        {children}
      </div>
      <QuietMomentIllustration />
    </header>
  );
}

const features = [
  { href: "/mood", icon: Heart, title: "Check in with yourself", description: "Name what you’re feeling and keep a private check-in.", tone: "bg-primary-container text-on-primary-container" },
  { href: "/talk", icon: MessageCircle, title: "Talk things through", description: "Write or speak about what’s on your mind.", tone: "bg-tertiary-container text-on-tertiary-container" },
  { href: "/library", icon: BookOpen, title: "Calming library", description: "Browse breathing guides, meditations and quiet sounds.", tone: "bg-secondary-container text-on-secondary-container" },
];

function SignedOutHome() {
  return (
    <>
      <HomeHero title="Welcome to MindHaven">
        <p className="mt-3 max-w-[44ch] text-body-lg text-on-surface-variant">
          A space to pause and look after your wellbeing.
        </p>
        <p className="mt-3 text-body-md text-on-surface-variant">MindHaven is an AI companion, not a therapist.</p>
        <div className="mt-gutter-lg flex flex-wrap gap-gutter-sm">
          <Button asChild size="lg"><Link href="/auth/signup">Sign up</Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/auth/login">Log in</Link></Button>
        </div>
      </HomeHero>
      <ul aria-label="Explore MindHaven" className="grid gap-gutter-md md:grid-cols-3">
        {features.map(({ href, icon: Icon, title, description, tone }) => (
          <li key={href}>
            <Link href={href} className="tonal-card block h-full rounded-xl bg-surface-container-lowest p-gutter-lg">
              <span className={`mb-gutter-sm grid size-11 place-items-center rounded-full ${tone}`}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <h2 className="text-title-lg">{title}</h2>
              <p className="mt-1 text-body-sm text-on-surface-variant">{description}</p>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-3 rounded-xl bg-surface-container-low px-gutter-lg py-2 text-body-md">
        <p className="font-semibold">Need support now?</p>
        <span className="inline-flex flex-wrap items-center gap-x-2">
          <a className="inline-flex min-h-11 items-center underline underline-offset-4" href="tel:14416">Tele-MANAS 14416</a>
          <span aria-hidden="true">·</span>
          <a className="inline-flex min-h-11 items-center underline underline-offset-4" href="tel:112">Emergency 112</a>
        </span>
      </div>
      <footer className="flex items-center justify-between border-t text-body-sm text-on-surface-variant">
        <span>MindHaven</span>
        <Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4">Privacy</Link>
      </footer>
    </>
  );
}

function SignedInHome({ name }: { name: string }) {
  const [greeting, setGreeting] = useState("Welcome");

  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening");
  }, []);

  return (
    <>
      <HomeHero title={name ? greeting + ", " + name : greeting}>
        <p className="mt-2 text-body-md text-on-surface-variant">Take a slow breath. However today feels, you’re welcome here.</p>
      </HomeHero>
      <RightNowCard />
      <HomeActivities />
    </>
  );
}

export default function Home() {
  const { user, loading, profile } = useAuth();

  if (loading) {
    return <p role="status" className="mx-auto max-w-[52rem] text-body-md text-on-surface-variant">Loading Home…</p>;
  }

  const firstName = (profile?.full_name || user?.name || "").trim().split(/\s+/)[0];

  return (
    <div className="mx-auto grid max-w-[52rem] gap-gutter-xl pb-gutter-md">
      {user ? <SignedInHome key={user.id} name={firstName.includes("@") ? "" : firstName} /> : <SignedOutHome />}
    </div>
  );
}
