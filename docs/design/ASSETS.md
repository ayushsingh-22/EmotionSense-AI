# Design assets

The [lavender design system](README.md) is current. The peach Stitch system is superseded. [Colour values and aliases](TOKENS.md) follow the shipped CSS.

## Brand and typography

The lotus is an inline SVG in the Brand home link in [AppShell.tsx](../../frontend/components/shell/AppShell.tsx). Its 40 × 40 viewBox contains a central petal and two pairs of side petals. The primary fill uses opacity 1, 0.65 and 0.85. The adjacent MindHaven wordmark uses Lora. No separate logo licence is recorded.

The locally hosted fonts carry the SIL Open Font License 1.1.

| Font file | Use | Licence |
| --- | --- | --- |
| lora.woff2 | Serif display and wordmark | [Lora OFL](../../frontend/app/fonts/lora-OFL.txt) |
| nunito-latin.woff2 | Headings | [Nunito OFL](../../frontend/app/fonts/nunito-OFL.txt) |
| commissioner-latin.woff2 | Body and controls | [Commissioner OFL](../../frontend/app/fonts/commissioner-OFL.txt) |

## Home illustration

| Asset | Source | Licence |
| --- | --- | --- |
| `frontend/components/home/QuietMomentIllustration.tsx` | Original inline SVG illustration for the MindHaven Home hub, with dedicated light and dark palettes. The potted plant and warm palette take direction from the supplied Stitch screen. The vector contains no copied image pixels or external assets. | Original project artwork, available for use by MindHaven under the repository’s terms. |

The Stitch HTML contains embedded artwork without a separate licence notice. Its artwork remains in the local design reference only.

## Redesign images

The project owner confirmed that all eight WebP images below are AI-generated. The generation service, model, account terms and licence at creation were not supplied. The repository records no generator attribution in the image metadata. Use and redistribution rights remain unverified pending the original generation records. The catalogue licence for the audio and its original artwork does not establish rights to these replacement covers.

| File in frontend/public/media/images | Source and first commit | Licence |
| --- | --- | --- |
| box-breathing-cover.webp | AI-generated project artwork, 1f2d537 | Generator terms unknown |
| breathing-4-7-8-cover.webp | AI-generated project artwork, 1f2d537 | Generator terms unknown |
| brown-noise-cover.webp | AI-generated project artwork, 1f2d537 | Generator terms unknown |
| gentle-chime-cover.webp | AI-generated project artwork, 1f2d537 | Generator terms unknown |
| haven.webp | AI-generated project artwork, c5b023a | Generator terms unknown |
| moments.webp | AI-generated project artwork, c5b023a | Generator terms unknown |
| pink-noise-cover.webp | AI-generated project artwork, 1f2d537 | Generator terms unknown |
| soft-rain-cover.webp | AI-generated project artwork, 1f2d537 | Generator terms unknown |

The two wide illustrations were recompressed without resizing. haven.webp is 2,172 × 724 pixels and moments.webp is 1,200 × 400 pixels.

## Documentation screenshots

The following files were introduced in 878ceb0 as captures of the MindHaven interface. No separate screenshot licence was recorded. Rights to underlying fonts and artwork still apply, including the unverified AI artwork terms above.

- screenshot/home-check-in.png
- screenshot/reflect-calendar.png
- screenshot/reflect-insights.png
- screenshot/reflect-journal.png
- screenshot/suggestions.png
- screenshot/support.png
- screenshot/talk-voice.png
- screenshot/talk.png
- screenshot/welcome-dark.png
