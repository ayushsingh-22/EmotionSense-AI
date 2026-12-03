import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";
import { typeScale } from "./lib/typeScale";

const palette = [
  "accent", "sunshine-container", "on-sunshine-container", "peach-glow",
  "background", "on-background", "foreground", "surface", "surface-dim", "surface-bright",
  "surface-container-lowest", "surface-container-low", "surface-container",
  "surface-container-high", "surface-container-highest", "on-surface", "surface-variant", "on-surface-variant",
  "primary-container", "on-primary", "on-primary-container", "secondary-container",
  "on-secondary", "on-secondary-container", "tertiary", "on-tertiary", "tertiary-container",
  "on-tertiary-container", "error", "on-error", "error-container", "on-error-container",
  "outline", "outline-variant", "inverse-surface", "inverse-on-surface", "inverse-primary",
  "scrim", "border", "input", "ring",
];
const paired = ["primary", "secondary", "card", "popover", "muted", "destructive"];
const rgb = (name: string) => "rgb(var(--" + name + ") / <alpha-value>)";

const config: Config = {
  darkMode: ["class"],
  content: ["./pages/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}", "./app/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ...Object.fromEntries(palette.map(name => [name, rgb(name)])),
        ...Object.fromEntries(paired.map(name => [name, { DEFAULT: rgb(name), foreground: rgb(name + "-foreground") }])),
        chart: Object.fromEntries([1, 2, 3, 4, 5].map(index => [index, rgb("chart-" + index)])),
      },
      fontFamily: {
        sans: ["var(--font-commissioner)", "system-ui", "sans-serif"],
        heading: ["var(--font-nunito)", "system-ui", "sans-serif"],
      },
      fontSize: Object.fromEntries(typeScale.map(name => [name, [
        "var(--text-" + name + ")",
        { lineHeight: "var(--leading-" + name + ")", letterSpacing: "var(--tracking-" + name + ")", fontWeight: "var(--weight-" + name + ")" },
      ]])),
      spacing: {
        "gutter-xs": "var(--gutter-xs)", "gutter-sm": "var(--gutter-sm)", "gutter-md": "var(--gutter-md)",
        "gutter-lg": "var(--gutter-lg)", "gutter-xl": "var(--gutter-xl)",
        section: "var(--section-space)", "page-margin": "var(--page-margin)",
      },
      maxWidth: { content: "var(--content-width)" },
      borderRadius: {
        sm: "var(--radius-sm)", DEFAULT: "var(--radius)", md: "var(--radius-md)",
        lg: "var(--radius-lg)", xl: "var(--radius-xl)", full: "var(--radius-full)",
      },
      boxShadow: Object.fromEntries(["soft", "sm", "DEFAULT", "md", "lg", "xl", "2xl"].map(name => [name, "var(--shadow-soft)"])),
      transitionDuration: { state: "var(--duration-state)", enter: "var(--duration-enter)", exit: "var(--duration-exit)" },
      transitionTimingFunction: { state: "var(--ease-state)", enter: "var(--ease-enter)", exit: "var(--ease-exit)" },
      animation: { "fade-in": "fadeIn var(--duration-enter) var(--ease-enter)", "slide-up": "slideUp var(--duration-enter) var(--ease-enter)" },
      keyframes: {
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        slideUp: { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
      },
    },
  },
  plugins: [animate, require("@tailwindcss/typography")],
};
export default config;
