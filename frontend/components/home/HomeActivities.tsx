"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Droplet, Square, Wind } from "lucide-react";
import { ActivityPlayer } from "@/components/ActivityPlayer";
import { Card } from "@/components/ui/card";
import { durationLabel } from "@/lib/rightNow";
import { wellbeing, type Content } from "@/lib/wellbeing";

const picks = [
  {
    id: "db31005e-4e35-5f2d-a72d-bb2d4f9c8f4f",
    description: "A recording of steady, light rainfall on a window.",
    tone: "bg-tertiary-container text-on-tertiary-container",
    iconTone: "bg-surface text-tertiary",
    Icon: Droplet,
  },
  {
    id: "b353aa11-ee31-5ad8-8a4a-a8d65f0f7d76",
    description: "A tone guide with a four-count inhale, seven-count pause, and eight-count exhale.",
    tone: "bg-secondary-container text-on-secondary-container",
    iconTone: "bg-surface text-secondary",
    Icon: Wind,
  },
  {
    id: "c2337ac3-ebb8-51c8-91ad-2a5cbadb51d1",
    description: "Four equal counts for each phase, with a tone marking the changes.",
    tone: "bg-surface-container-low text-on-surface",
    iconTone: "bg-sunshine-container text-on-sunshine-container",
    Icon: Square,
  },
];

export function HomeActivities() {
  const [catalogue, setCatalogue] = useState<Map<string, Content> | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.allSettled(picks.map(pick => wellbeing.item(pick.id))).then(results => {
      if (!active) return;
      const items = results.flatMap(result => result.status === "fulfilled" ? [[result.value.data.id, result.value.data] as const] : []);
      setCatalogue(new Map(items));
    });
    return () => { active = false; };
  }, []);

  return (
    <section aria-labelledby="home-activities-heading" className="grid gap-gutter-md">
      <h2 id="home-activities-heading" className="text-headline-md">Small ways to care for yourself</h2>
      {catalogue === null && <p role="status" className="text-body-md text-on-surface-variant">Loading activities…</p>}
      {catalogue?.size === 0 && (
        <p role="status" className="text-body-md text-on-surface-variant">
          Activities are unavailable right now. <Link href="/library" className="underline underline-offset-4">Browse the library</Link>
        </p>
      )}
      {!!catalogue?.size && (
        <div className="grid gap-gutter-md md:grid-cols-3">
          {picks.map(({ id, description, tone, iconTone, Icon }) => {
            const item = catalogue.get(id);
            if (!item) return null;
            return (
              <Card key={item.id} variant="tonal" className={"flex min-w-0 flex-col gap-4 p-gutter-lg " + tone}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={"grid size-11 shrink-0 place-items-center rounded-full " + iconTone}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  {item.durationSeconds !== null && <span className="text-label-sm">{durationLabel(item.durationSeconds)}</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-title-lg">{item.title}</h3>
                  <p className="mt-1 text-body-sm">{description}</p>
                </div>
                <ActivityPlayer
                  content={item}
                  startSession={async () => (await wellbeing.start(item.id)).data.id}
                  startLabel="Start"
                  compact
                />
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
