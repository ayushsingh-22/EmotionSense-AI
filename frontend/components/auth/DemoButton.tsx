"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { beginDemo, demoEnabled } from "@/lib/demoSession";
import { useAuth } from "@/contexts/AuthContext";

export function DemoButton() {
  const { loading, user } = useAuth();
  const [error, setError] = useState(false);
  if (!demoEnabled || loading || user) return null;
  return (
    <div>
      <Button type="button" variant="secondary" size="lg" className="w-full border border-secondary/40 px-5"
        onClick={() => { try { beginDemo(); } catch { setError(true); } }}>
        <Play aria-hidden="true" /> Try demo
      </Button>
      {error && <p role="alert">Allow session storage to try the demo.</p>}
    </div>
  );
}
