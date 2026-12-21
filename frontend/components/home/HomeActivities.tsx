"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ActivityArt, ActivityGuide } from "@/components/ActivityArt";
import { ActivityPlayer } from "@/components/ActivityPlayer";
import { activityCardTone } from "@/components/activityCardTone";
import { Card } from "@/components/ui/card";
import { durationLabel } from "@/lib/rightNow";
import { wellbeing, type Content } from "@/lib/wellbeing";

const picks = [
  {
    id: "db31005e-4e35-5f2d-a72d-bb2d4f9c8f4f",
    description: "A recording of steady, light rainfall on a window.",
  },
  {
    id: "b353aa11-ee31-5ad8-8a4a-a8d65f0f7d76",
    description: "A tone guide with a four-count inhale, seven-count pause, and eight-count exhale.",
  },
  {
    id: "c2337ac3-ebb8-51c8-91ad-2a5cbadb51d1",
    description: "Four equal counts for each phase, with a tone marking the changes.",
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="home-activities-heading" className="display-face text-2xl font-semibold">Small ways to care for yourself</h2>
        <Link href="/library" className="inline-flex min-h-11 items-center gap-2 text-primary hover:underline">All activities <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      {catalogue === null && <p role="status" className="text-body-md text-on-surface-variant">Loading activities…</p>}
      {catalogue?.size === 0 && (
        <p role="status" className="text-body-md text-on-surface-variant">
          Activities are unavailable right now. <Link href="/library" className="underline underline-offset-4">Browse the library</Link>
        </p>
      )}
      {!!catalogue?.size && (
        <div className="grid gap-gutter-md md:grid-cols-3">
          {picks.map(({ id, description }) => {
            const item = catalogue.get(id);
            if (!item) return null;
            return (
              <Card key={item.id} variant="tonal" data-activity-type={item.type} className={"flex min-w-0 flex-col " + activityCardTone(item.type)}>
                <ActivityArt src={item.imageUrl} className="aspect-[2.3] w-full rounded-t-xl" />
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-title-lg">{item.title}</h3>
                    <span className="text-label-md">{durationLabel(item.durationSeconds)}</span>
                  </div>
                  <p className="flex-1 text-body-sm">{description}</p>
                  <ActivityGuide src={item.imageUrl} type={item.type} />
                  <ActivityPlayer
                    content={item}
                    startSession={async () => (await wellbeing.start(item.id)).data.id}
                    startLabel="Start"
                    compact
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
