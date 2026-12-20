"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ToggleChip } from "@/components/ui/toggle-chip";
import { cn } from "@/lib/utils";
import { recommendations, storeSuggestions, suggestionErrorMessage } from "@/lib/recommendations";
import { userMessage, wellbeing } from "@/lib/wellbeing";
import {
  FEELINGS, ENERGY_OPTIONS, TIME_OPTIONS, HARD_TO_COPE_LABEL, initialRightNow,
  toggle, canSubmit, buildRequest, browserTimezone, type RightNowState,
} from "@/lib/rightNow";

const moodEnergyScores = { low: 3, medium: 6, high: 9 };

function CheckInChip({ children, pressed, className, ...props }: React.ComponentProps<typeof ToggleChip>) {
  return (
    <ToggleChip
      {...props}
      pressed={pressed}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 border-transparent text-label-md",
        pressed ? "bg-surface-variant text-on-surface-variant" : "bg-surface-container text-on-surface",
        className,
      )}
    >
      {pressed && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
      {children}
    </ToggleChip>
  );
}

export function RightNowCard() {
  const [state, setState] = useState<RightNowState>(initialRightNow);
  const [pending, setPending] = useState<"suggestions" | "save" | null>(null);
  const [savedCheckIn, setSavedCheckIn] = useState<RightNowState | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();
  const saved = savedCheckIn === state;

  async function showSuggestions() {
    if (!canSubmit(state) || pending) return;
    setPending("suggestions");
    setError("");
    try {
      const { data } = await recommendations.create(buildRequest(state, browserTimezone()));
      storeSuggestions(data);
      router.push("/suggestions");
    } catch (error) {
      setError(suggestionErrorMessage(error, "create"));
      setPending(null);
    }
  }

  async function saveCheckIn() {
    const { feeling, energy } = state;
    if (!feeling || pending || saved) return;
    setPending("save");
    setError("");
    try {
      await wellbeing.addMood({ moodLabel: feeling, ...(energy ? { energyScore: moodEnergyScores[energy] } : {}) });
      setSavedCheckIn(state);
    } catch (error) {
      setError(userMessage(error));
    } finally {
      setPending(null);
    }
  }

  return (
    <section
      id="right-now"
      aria-labelledby="feeling-legend"
      className="tonal-card scroll-mt-[calc(var(--shell-top)+var(--gutter-md))] rounded-xl bg-surface-container-lowest p-gutter-lg sm:p-gutter-xl"
    >
      <fieldset>
        <legend id="feeling-legend" className="display-face text-2xl font-semibold">How are you feeling right now?</legend>
        <div role="group" aria-labelledby="feeling-legend" className="mt-gutter-lg flex flex-wrap gap-2">
          {FEELINGS.map(feeling => (
            <CheckInChip
              key={feeling.value}
              data-chip="feeling"
              pressed={state.feeling === feeling.value}
              onClick={() => setState(s => ({ ...s, feeling: toggle(s.feeling, feeling.value) }))}
            >
              {feeling.label}
            </CheckInChip>
          ))}
        </div>
        <div className="mt-gutter-lg border-t pt-gutter-sm">
          <CheckInChip
            data-chip="distress"
            pressed={state.distress}
            className="max-w-full whitespace-normal bg-tertiary-container text-on-tertiary-container hover:bg-tertiary-container"
            onClick={() => setState(s => ({ ...s, distress: !s.distress }))}
          >
            {!state.distress && <Heart className="size-4 shrink-0" aria-hidden="true" />}
            {HARD_TO_COPE_LABEL}
          </CheckInChip>
        </div>
      </fieldset>
      <div className="mt-gutter-lg grid gap-gutter-md">
        <fieldset>
          <legend id="energy-legend" className="mb-2 text-label-md sm:float-left sm:mb-0 sm:min-w-20 sm:py-3">Energy</legend>
          <div role="group" aria-labelledby="energy-legend" className="flex flex-wrap gap-2">
            {ENERGY_OPTIONS.map(option => (
              <CheckInChip
                key={option.value}
                data-chip="energy"
                pressed={state.energy === option.value}
                onClick={() => setState(s => ({ ...s, energy: toggle(s.energy, option.value) }))}
              >
                {option.label}
              </CheckInChip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend id="time-legend" className="mb-2 text-label-md sm:float-left sm:mb-0 sm:min-w-20 sm:py-3">Time</legend>
          <div role="group" aria-labelledby="time-legend" className="flex flex-wrap gap-2">
            {TIME_OPTIONS.map(option => (
              <CheckInChip
                key={option.value}
                data-chip="time"
                pressed={state.minutes === option.value}
                onClick={() => setState(s => ({ ...s, minutes: toggle(s.minutes, option.value) }))}
              >
                {option.label}
              </CheckInChip>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="mt-gutter-lg flex flex-col gap-gutter-md lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <p className="text-body-sm text-on-surface-variant">Only you can see your check-ins.</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Button
            type="button"
            disabled={!canSubmit(state) || pending !== null}
            aria-busy={pending === "suggestions"}
            onClick={showSuggestions}
          >
            {pending === "suggestions" ? "Finding suggestions…" : "Show suggestions"}
          </Button>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              type="button"
              variant={saved ? "secondary" : "outline"}
              disabled={!saved && (!state.feeling || pending !== null)}
              aria-disabled={saved || undefined}
              onClick={saveCheckIn}
            >
              {saved ? "Saved ✓" : pending === "save" ? "Saving…" : "Just save my check-in"}
            </Button>
            <p role="status" aria-live="polite" aria-atomic="true" className={saved ? "text-body-sm text-secondary" : "sr-only"}>
              {saved && (
                <>
                  <span aria-hidden="true">✓ </span>Saved.{" "}
                  <Link href="/mood" className="inline-flex min-h-11 items-center underline underline-offset-4">
                    See it in Reflect → Mood
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 rounded bg-error-container p-3 text-body-sm text-on-error-container">{error}</p>}
    </section>
  );
}
