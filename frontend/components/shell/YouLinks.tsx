"use client";

import { useAuth } from "@/contexts/AuthContext";
import { HubLinks } from "./HubLinks";
import { Button } from "@/components/ui/button";

export function YouLinks() {
  const { user, loading, signOut } = useAuth();
  return (
    <>
      <HubLinks title="You" description="Manage your account, preferences and privacy." links={[
        ...(user ? [{ href: "/profile", label: "Profile", description: "Manage your account and emergency contact." }] :
          [{ href: "/auth/login", label: "Sign in", description: "Return to your MindHaven account." },
           { href: "/auth/signup", label: "Create an account", description: "Set up your own space." }]),
        { href: "/settings", label: "Settings", description: "Find accessibility, privacy and consent settings." },
        { href: "/privacy", label: "Privacy policy", description: "Read how MindHaven handles your information." },
      ]} />
      {user && <Button type="button" variant="outline" className="mt-gutter-lg" disabled={loading} onClick={() => void signOut()}>Sign out</Button>}
    </>
  );
}
