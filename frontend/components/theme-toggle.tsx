"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { IconButton } from "@/components/ui/button";
import { stitchIcons } from "@/components/shell/icons";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const dark = mounted && resolvedTheme === "dark";
  const Icon = dark ? stitchIcons.wb_sunny : stitchIcons.dark_mode;

  return (
    <IconButton
      label={dark ? "Switch to light theme" : "Switch to dark theme"}
      variant="text"
      disabled={!mounted}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      <Icon className="size-5" aria-hidden="true" />
    </IconButton>
  );
}
