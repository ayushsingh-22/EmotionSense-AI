import { ChevronDown, Headphones } from "lucide-react";

const covers = ["soft-rain", "breathing-4-7-8", "box-breathing", "gentle-chime", "pink-noise", "brown-noise"];

export function ActivityArt({ src, className }: { src?: string | null; className: string }) {
  const name = covers.find(key => src?.includes("/" + key + "-v1.webp"));
  const url = name ? "/media/images/" + name + "-cover.webp" : src;
  return url ? (
    // Media URLs may be signed by the catalogue service.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={"object-cover " + className} />
  ) : (
    <span className={"grid place-items-center bg-primary-container text-primary " + className}>
      <Headphones aria-hidden="true" />
    </span>
  );
}

const tips: Record<string, string> = {
  "soft-rain": "Steady rainfall without spoken guidance. Loop it for a longer rest.",
  "box-breathing": "Four equal beats for each phase. Follow the changes in tone at a comfortable pace.",
  "breathing-4-7-8": "A tone marks each change in the 4–7–8 pattern. Pause whenever you want.",
  "gentle-chime": "Listen for the end of each ringing note and the quiet between chimes.",
  "pink-noise": "A steady wash of sound with a soft, even texture.",
  "brown-noise": "A low, rumbling sound that stays consistent while you listen.",
};

export function ActivityGuide({ src, type }: { src?: string | null; type: string }) {
  const name = covers.find(key => src?.includes("/" + key + "-v1.webp"));
  return (
    <details className="group text-body-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
        <Headphones size={16} aria-hidden="true" /> What to expect
        <ChevronDown aria-hidden="true" size={16} className="ml-auto transition-transform group-open:rotate-180" />
      </summary>
      <p className="pb-3">{name ? tips[name] : type === "breathing" ? "Follow the cues at your own pace. Pause whenever you want." : "Start at a comfortable volume. You can pause, skip or repeat the recording."}</p>
    </details>
  );
}
