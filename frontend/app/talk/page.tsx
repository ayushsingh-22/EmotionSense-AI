import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { TalkHub } from "@/components/chat/TalkHub";

export const metadata: Metadata = { title: "Talk" };

export default function TalkPage() {
  return (
    <AuthGuard requireAuth>
      <Suspense fallback={<p role="status">Opening Talk…</p>}>
        <TalkHub />
      </Suspense>
    </AuthGuard>
  );
}
