import { useId } from "react";
import styles from "./QuietMomentIllustration.module.css";

export function QuietMomentIllustration() {
  const id = useId();
  const paper = id + "-paper";
  const arch = id + "-arch";

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-home-illustration
      width={560}
      height={300}
      viewBox="0 0 560 300"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      className={styles.illustration + " aspect-[2/1] h-auto w-full rounded-xl"}
    >
      <defs>
        <linearGradient id={paper} x1="70" y1="0" x2="506" y2="300" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--paper-start)"/><stop offset="1" stopColor="var(--paper-end)"/>
        </linearGradient>
        <linearGradient id={arch} x1="170" y1="20" x2="382" y2="296" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--arch-start)"/><stop offset="1" stopColor="var(--arch-end)"/>
        </linearGradient>
      </defs>
      <path fill={`url(#${paper})`} d="M0 0h560v300H0z"/>
      <path fill={`url(#${arch})`} d="M118 300V157a162 162 0 1 1 324 0v143H118Z"/>
      <circle cx="388" cy="69" r="28" fill="var(--moon)" opacity=".8"/>
      <path d="M0 269c120-13 239-8 332-2 73 4 148 4 228-3v36H0v-31Z" fill="var(--floor)" opacity=".57"/>
      <path d="M126 299c7-39 14-73 31-107 16-32 41-43 71-46 32 5 54 24 65 54l18 73-32 26H126Z" fill="var(--shirt)"/>
      <path d="M182 154c4-19 4-33-1-52-7-28 1-52 22-61 10-5 22-5 34-2 21 6 36 29 34 53-1 20-9 30-7 49 1 10 9 15 17 19-9 7-30 8-42-1l-48-5c-9 5-17 7-27 5 10-3 16-10 18-5Z" fill="var(--hair)"/>
      <path d="M207 128h36l-2 32c-1 13-22 16-34 1v-33Z" fill="var(--skin-shadow)"/>
      <path d="M196 100c0-22 11-40 33-39 16 1 28 15 28 35l3 17c1 4-2 6-7 7-3 18-14 30-30 29-19-2-30-18-29-36l2-13Z" fill="var(--skin)"/>
      <path d="M191 94c0-22 14-41 36-41 18 0 33 15 35 34-13-3-23-10-30-22-10 14-27 20-41 21v8Z" fill="var(--hair)"/>
      <path d="M238 111c3 3 7 4 11 3m-12 17c3 2 6 2 9 0" stroke="var(--face)" strokeWidth="2" strokeLinecap="round"/>
      <path d="M191 166c11 9 29 20 52 9m-82 52c12 4 26 7 40 8" stroke="var(--seam)" strokeWidth="3" strokeLinecap="round"/>
      <path d="M211 236c15 3 31 6 42 0l51-22 11 13-48 35c-14 10-43 7-63 3l7-29Z" fill="var(--skin)"/>
      <path d="M170 219c12-10 34-3 58 12l-10 35c-19 0-46-9-60-20-9-7 4-20 12-27Z" fill="var(--shirt)"/>
      <path d="M353 245c-2-63 10-107 35-145m-33 135c-5-42-18-68-43-94m45 98c12-45 33-68 63-89m-69 83c-4-47 1-78 12-113" stroke="var(--stem)" strokeWidth="5" strokeLinecap="round"/>
      <path d="M385 106c-6-26 4-46 34-54 4 29-8 49-34 54Zm-16 27c-23-16-28-38-7-65 16 17 19 40 7 65Zm-45 22c-28 3-46-9-54-39 29-4 51 10 54 39Zm95-7c13-21 35-29 63-19-12 22-34 32-63 19Zm-33 38c-1-23 10-40 34-48 4 24-9 43-34 48Zm-41 12c-25 1-40-12-46-36 26 0 41 12 46 36Z" fill="var(--leaves)"/>
      <path d="M385 107c5-17 14-30 26-43m-44 60-5-37m-43 62-31-22m137 20 40-11m-74 44 23-31" stroke="var(--veins)" strokeWidth="2" strokeLinecap="round"/>
      <path d="m312 234 11 54c2 8 9 12 17 12h39c8 0 15-4 17-12l11-54h-95Z" fill="var(--pot)"/>
      <path d="M313 230h94c5 0 9 4 9 9s-4 9-9 9h-94c-5 0-9-4-9-9s4-9 9-9Z" fill="var(--pot-trim)"/>
      <path d="m335 260 5 27m14-27 2 27m17-27-1 27m17-27-5 27" stroke="var(--pot-trim)" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  );
}
