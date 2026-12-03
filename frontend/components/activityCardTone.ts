export function activityCardTone(type: string): string {
  switch (type) {
    case "sleep":
      return "bg-tertiary-container text-on-tertiary-container";
    case "breathing":
      return "bg-secondary-container text-on-secondary-container";
    case "meditation":
      return "bg-sunshine-container text-on-sunshine-container";
    default:
      return "bg-surface-container-high text-on-surface";
  }
}
