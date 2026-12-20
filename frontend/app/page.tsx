"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, HeartHandshake, Phone } from "lucide-react";
import { DemoButton } from "@/components/auth/DemoButton";
import { useAuth } from "@/contexts/AuthContext";
import { HomeActivities } from "@/components/home/HomeActivities";
import styles from "./home.module.css";
import { RightNowCard } from "@/components/recommendations/RightNowCard";
import { Button } from "@/components/ui/button";

function HomeHero({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <header className={styles.hero} data-personal={!!title}>
      <div data-home-illustration aria-hidden="true" className={styles.scene} />
      <div className="relative">
        <h1 className="break-words">
          {title || <>Welcome to <span className="block text-primary">MindHaven</span></>}
        </h1>
        {children}
      </div>
    </header>
  );
}

const features = [
  { href: "/mood", title: "Check in with yourself", description: "Notice how you feel and save a private note.", tone: "bg-primary-container/60 text-primary" },
  { href: "/talk", title: "Talk things through", description: "Share what’s on your mind by text or voice.", tone: "bg-secondary-container/80 text-secondary" },
  { href: "/library", title: "Calming library", description: "Try a breathing exercise or listen to quiet sounds.", tone: "bg-tertiary-container/80 text-tertiary" },
];

function SignedOutHome() {
  return (
    <>
      <HomeHero>
        <p className="mt-4 max-w-[30ch] text-balance text-lg leading-relaxed">
          A space to talk, reflect, and take a moment for yourself.
        </p>
        <div className="mt-6 flex max-w-[28rem] flex-wrap gap-3">
          <Button asChild size="lg"><Link href="/auth/signup">Sign up <ArrowRight aria-hidden="true" /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/auth/login">Log in</Link></Button>
          <DemoButton />
        </div>
      </HomeHero>
      <section>
        <h2 className="display-face mb-4 text-2xl font-semibold sm:text-[1.75rem]">How can we help today?</h2>
        <ul aria-label="Explore MindHaven" className="grid gap-4 md:grid-cols-3">
          {features.map(({ href, title, description, tone }, index) => (
            <li key={href}>
              <Link href={href} className={`${styles.feature} ${tone}`}>
                <h3 className="text-xl font-bold text-on-surface">{title}</h3>
                <p className="mt-1.5 text-body-md text-on-surface-variant">{description}</p>
                <span aria-hidden="true" className={styles.art} style={{ backgroundPosition: index * 50 + "% center" }} />
                <span className="mt-auto grid size-10 place-items-center rounded-full bg-card/90">
                  <ArrowRight aria-hidden="true" className="size-5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <div className="flex flex-wrap items-center gap-x-5 rounded-2xl border bg-card px-5 py-3 text-body-md">
        <p className="mr-auto flex items-center gap-3 font-semibold"><HeartHandshake className="text-primary" aria-hidden="true" />Need support now?</p>
        <a className="inline-flex min-h-11 items-center gap-2 text-primary hover:underline" href="tel:14416"><Phone size={16} aria-hidden="true" />Tele-MANAS 14416</a>
        <a className="inline-flex min-h-11 items-center gap-2 text-primary hover:underline" href="tel:112"><Phone size={16} aria-hidden="true" />Emergency 112</a>
      </div>
      <footer className="flex items-center justify-between gap-4 text-body-sm text-on-surface-variant">
        <span>MindHaven is an AI companion, not a therapist.</span>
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
    <div className="grid gap-7 pb-gutter-md">
      {user ? <SignedInHome key={user.id} name={firstName.includes("@") ? "" : firstName} /> : <SignedOutHome />}
    </div>
  );
}
