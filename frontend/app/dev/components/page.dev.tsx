import type { Metadata } from "next";
import { Showcase } from "./showcase";

export const metadata: Metadata = { title: "Component showcase", robots: { index: false, follow: false } };

export default function ComponentShowcase() {
  return <Showcase />;
}
