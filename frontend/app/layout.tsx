import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Suspense } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import { SessionProviderWrapper } from "@/components/providers/SessionProviderWrapper";
import { AccessibilityProvider } from "@/components/providers/AccessibilityProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import { ChatProvider } from "@/contexts/ChatContext";
import { AppShell } from "@/components/shell/AppShell";
import { Toaster } from "@/components/ui/toaster";
import { EmergencyContactChecker } from "@/components/EmergencyContactChecker";
import { VoiceConsentPrompt } from "@/components/VoiceConsentPrompt";
import { ServiceRetryNotice } from "@/components/ServiceRetryNotice";

const lora = localFont({ src: "./fonts/lora.woff2", weight: "400 700", display: "swap", variable: "--font-lora" });
const nunito = localFont({ src: "./fonts/nunito-latin.woff2", weight: "200 1000", display: "swap", variable: "--font-nunito" });
const commissioner = localFont({ src: "./fonts/commissioner-latin.woff2", weight: "100 900", display: "swap", variable: "--font-commissioner" });

export const metadata: Metadata = {
  title: { default: "Home | MindHaven", template: "%s | MindHaven" },
  description: "A space to talk, reflect, and take a moment for yourself.",
};

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" } satisfies import("next").Viewport;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={lora.variable + " " + nunito.variable + " " + commissioner.variable} suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <SessionProviderWrapper>
            <AuthProvider>
              <AccessibilityProvider>
                <ChatProvider>
                  <AppShell>
                    <Suspense fallback={<p role="status" className="p-gutter-lg text-muted-foreground">Loading…</p>}>
                      {children}
                    </Suspense>
                  </AppShell>
                  <EmergencyContactChecker />
                  <Toaster />
                  <VoiceConsentPrompt />
                  <ServiceRetryNotice />
                </ChatProvider>
              </AccessibilityProvider>
            </AuthProvider>
          </SessionProviderWrapper>
        </ThemeProvider>
      </body>
    </html>
  );
}
