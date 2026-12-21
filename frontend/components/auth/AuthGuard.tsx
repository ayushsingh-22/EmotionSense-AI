"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function ReturnLink({ pathname }: { pathname: string }) {
  const query = useSearchParams().toString();
  const returnTo = pathname + (query ? "?" + query : "");
  return <Button asChild><Link href={{ pathname: "/auth/login", query: { returnTo } }}>Log in</Link></Button>;
}

export function AuthGuard({
  children, heading = "Log in to continue", requireAuth = true,
}: { children: ReactNode; heading?: string; requireAuth?: boolean }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();

  if (!requireAuth) return children;
  if (loading) return <p role="status" className="text-body-md text-on-surface-variant">Loading…</p>;
  if (user) return children;

  return (
    <Card className="mx-auto mt-gutter-xl max-w-md overflow-hidden border pb-8 text-center">
      <div className="auth-landscape" aria-hidden="true" />
      <span className="relative mx-auto -mt-6 mb-4 grid size-12 place-items-center rounded-full bg-secondary-container text-on-secondary-container">
        <Lock className="size-5" aria-hidden="true" />
      </span>
      <h1 className="px-6 text-2xl font-semibold">{heading}</h1>
      <p className="mt-2 px-5 text-body-md text-on-surface-variant">Continue with your MindHaven account.</p>
      <div className="mt-gutter-lg">
        <Suspense fallback={<Button asChild><Link href="/auth/login">Log in</Link></Button>}>
          <ReturnLink pathname={pathname} />
        </Suspense>
      </div>
    </Card>
  );
}
