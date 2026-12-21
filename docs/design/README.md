# MindHaven design system

The approved direction uses lavender surfaces, a purple lotus and a serif display face. The peach Stitch system is **superseded**. Its screens remain historical references. Existing peach and gold details are decorative accents.

The [token reference](TOKENS.md) describes the shipped light and dark themes. [Assets](ASSETS.md) records the logo, fonts and illustration sources.

## Identity and type

- The home link in the shared shell pairs a five-petal lotus with the MindHaven wordmark. The petals use the primary colour at three opacities. The text provides the link’s accessible name.
- Lora is the serif display face for the wordmark, h1 and elements with the display-face class. The fallback is Georgia, then serif. Display text uses balanced wrapping and −0.035em tracking.
- Nunito is the default heading family. Commissioner is the default body family for paragraphs, labels and controls. Both fall back to system sans-serif.
- Font loading lives in [layout.tsx](../../frontend/app/layout.tsx). [Tailwind](../../frontend/tailwind.config.ts) maps the families and [global CSS](../../frontend/app/globals.css) applies the display override.

## Colour and interaction

Use primary for prominent actions, selected states, the lotus and focus rings. Place cards and menus on the lowest container surface. Use on-surface for main text and on-surface-variant for secondary text. Dark mode lifts cards above a deep violet background.

[Activity cards](../../frontend/components/activityCardTone.ts) use green secondary containers for breathing, warm tertiary containers for sleep, sunshine containers for meditation and the high surface container for other activities. Pair each fill with its matching foreground. Keep activity labels visible so colour is never the only cue.

Preserve the mobile tab bar and desktop sidebar. Keep support first and focused when present. Larger text raises the root font size to 112.5%. Reduce motion respects both the saved preference and the operating system.

## Verification

Run `node --test tests/foundationTokens.test.mjs` from frontend. Both themes must meet 4.5 to 1 for tested text pairs and 3 to 1 for tested UI boundaries and focus rings. The test also checks the documented colour values and guards against decorative colours on text or icons. Browser coverage adds axe and horizontal overflow checks at 360 and 1280 pixels.
