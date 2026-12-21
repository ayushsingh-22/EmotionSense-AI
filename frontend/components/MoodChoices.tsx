import { Check } from "lucide-react";

// Each expression has a distinct mouth and eyes, plus a visible text label.
const faces: Record<string, [string, string, string]> = {
  calm: ["#9adbc7", "M10 17q3 4 6 0m8 0q3 4 6 0", "M15 25q5 4 10 0"],
  happy: ["#ffda80", "M10 18q3-6 6 0m8 0q3-6 6 0", "M13 23q7 13 14 0Z"],
  sad: ["#accdf6", "M11 16l5-2m8 0 5 2M14 18v2m12-2v2", "M15 28q5-6 10 0"],
  anxious: ["#d7bbfa", "M10 14l5-2m10 0 5 2M13 17v3m14-3v3", "M14 27l3-2 3 2 3-2 3 2"],
  angry: ["#ff9f92", "M9 13l7 4m8 0 7-4M14 19v1m12-1v1", "M15 27q5-5 10 0"],
  tired: ["#bcbbea", "M9 17h7m8 0h7M11 20h3m12 0h3", "M17 26a3 3 0 1 0 6 0a3 3 0 1 0-6 0"],
  stressed: ["#ffb67e", "M11 14l5 4-5 2m18-6-5 4 5 2", "M15 26h10"],
  neutral: ["#c7d7dd", "M14 15v4m12-4v4", "M16 26h8"],
  hopeful: ["#c7e494", "M12 13v7m-3-4h6m12-3v7m-3-4h6", "M14 24q6 9 12 0"],
  overwhelmed: ["#f3b5d5", "M10 14l6 6m0-6-6 6m14-6 6 6m0-6-6 6", "M16 28q4-8 8 0Z"],
};

export function MoodFace({ value }: { value: string }) {
  const [fill, eyes, mouth] = faces[value] || faces.neutral;
  return (
    <svg viewBox="0 0 40 40" width="40" height="40" className="shrink-0" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill={fill} />
      <path d={eyes + " " + mouth} stroke="#392f43" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function MoodChoices({ options, selected, onChange, legend }: {
  options: readonly { value: string; label: string }[];
  selected?: string | null;
  onChange: (value: string) => void;
  legend: string;
}) {
  return (
    <div role="group" aria-labelledby={legend} className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
      {options.map(({ value, label }) => (
        <button key={value} type="button" data-chip="feeling" aria-pressed={selected === value}
          className="relative flex min-h-24 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border bg-surface p-2 text-sm font-medium capitalize transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary-container aria-pressed:text-on-primary-container"
          onClick={() => onChange(value)}>
          <MoodFace value={value} />
          <span className="max-w-full [overflow-wrap:anywhere]">{label}</span>
          {selected === value && <Check aria-hidden="true" size={16} className="absolute right-2 top-2 text-primary" />}
        </button>
      ))}
    </div>
  );
}
