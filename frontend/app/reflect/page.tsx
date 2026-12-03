import type { Metadata } from "next";
import { HubLinks } from "@/components/shell/HubLinks";

export const metadata: Metadata = { title: "Reflect" };

export default function ReflectPage() {
  return (
    <HubLinks
      title="Reflect"
      description="Notice how you feel, keep a thought, or look back."
      links={[
        { href: "/mood", label: "Mood check-in", description: "Take a moment to name how you feel." },
        { href: "/journal", label: "Journal", description: "Write something for yourself or read a daily summary." },
        { href: "/journal/calendar", label: "Journal calendar", description: "Find a reflection by date." },
        { href: "/insights", label: "Insights", description: "See patterns in your emotional journey." },
      ]}
    />
  );
}
