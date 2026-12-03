import type { Metadata } from "next";
import { HubLinks } from "@/components/shell/HubLinks";

export const metadata: Metadata = { title: "Talk" };

export default function TalkPage() {
  return (
    <HubLinks
      title="Talk"
      description="Start a conversation or return to one when you’re ready."
      links={[
        { href: "/chat", label: "Talk with MindHaven", description: "Write a message or use your voice." },
        { href: "/history", label: "Past conversations", description: "Find and revisit a conversation." },
        { href: "/text", label: "Text analysis", description: "Explore the emotions in what you wrote." },
        { href: "/voice", label: "Voice analysis", description: "Reflect on a recording and its transcript." },
        { href: "/multimodal", label: "Text and voice analysis", description: "Explore text and a recording together." },
      ]}
    />
  );
}
