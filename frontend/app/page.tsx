"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { HomeActivities } from "@/components/home/HomeActivities";
import { RightNowCard } from "@/components/recommendations/RightNowCard";
import { Button } from "@/components/ui/button";

function HomeHero({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="grid items-center gap-gutter-lg md:grid-cols-[minmax(0,1fr)_40%]">
      <div className="min-w-0">
        <h1 className="break-words font-heading text-display-lg-mobile sm:text-display-lg">{title}</h1>
        {children}
      </div>
      <img
        src="/media/images/home-quiet-moment.svg"
        alt=""
        width={560}
        height={300}
        className="aspect-[2/1] w-full rounded-xl bg-surface-container-low object-cover"
      />
    </header>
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
      {user ? <SignedInHome key={user.id} name={firstName.includes("@") ? "" : firstName} /> : (
        <HomeHero title="Welcome to MindHaven">
          <p className="mt-3 max-w-[44ch] text-body-lg text-on-surface-variant">
            A space to check in with yourself, talk about what’s on your mind, or try a short guided activity.
          </p>
          <p className="mt-3 text-body-md text-on-surface-variant">MindHaven is an AI companion, not a therapist.</p>
          <div className="mt-gutter-lg flex flex-wrap gap-gutter-sm">
            <Button asChild size="lg"><Link href="/auth/signup">Sign up</Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/auth/login">Log in</Link></Button>
          </div>
        </HomeHero>
      )}
    </div>
  );
}
