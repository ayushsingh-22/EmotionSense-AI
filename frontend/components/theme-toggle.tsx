"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Button, IconButton } from "@/components/ui/button";
import { stitchIcons } from "@/components/shell/icons";

export function ThemeToggle({ showLabel = false }: { showLabel?: boolean } = {}) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const dark = mounted && resolvedTheme === "dark";
  const Icon = dark ? stitchIcons.wb_sunny : stitchIcons.dark_mode;
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  const toggle = () => setTheme(dark ? "light" : "dark");

  if (showLabel) {
    return (
      <Button type="button" variant="ghost" disabled={!mounted} onClick={toggle} className="justify-start bg-surface-container px-4 text-label-md">
        <Icon aria-hidden="true" />
        {dark ? "Light mode" : "Warm dark mode"}
      </Button>
    );
  }

  return (
    <IconButton
      label={label}
      variant="ghost"
      className="bg-surface-container-low"
      disabled={!mounted}
      onClick={toggle}
    >
      <Icon className="size-5" aria-hidden="true" />
    </IconButton>
  );
}
