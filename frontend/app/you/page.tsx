import type { Metadata } from "next";
import { YouLinks } from "@/components/shell/YouLinks";

export const metadata: Metadata = { title: "You" };

export default function YouPage() {
  return <YouLinks />;
}
