# Current lavender tokens

[styles/tokens.css](../../frontend/styles/tokens.css) defines RGB channels in :root and overrides them in .dark. Tailwind can apply opacity to these channels. The table gives the opaque equivalents, including inherited values. The peach Stitch palette is superseded.

| CSS property | Light | Dark |
| --- | --- | --- |
| --accent | #F4C95D | #F4C95D |
| --sunshine-container | #FFF3D1 | #5C441D |
| --on-sunshine-container | #3D2B00 | #FFEDB9 |
| --peach-glow | #FF8A70 | #FF8A70 |
| --primary | #6445A0 | #CDB6FF |
| --on-primary | #FFFFFF | #30204F |
| --primary-container | #EAE1FC | #48356A |
| --on-primary-container | #493177 | #F2EBFF |
| --secondary | #316950 | #9EDAC1 |
| --on-secondary | #FFFFFF | #133B30 |
| --secondary-container | #E1F3EA | #224739 |
| --on-secondary-container | #204F40 | #D3F8E7 |
| --tertiary | #994927 | #FFB896 |
| --on-tertiary | #FFFFFF | #542813 |
| --tertiary-container | #FFEBDF | #583629 |
| --on-tertiary-container | #743C24 | #FFE3D3 |
| --error | #AD202C | #FFB4AB |
| --on-error | #FFFFFF | #690005 |
| --error-container | #FFDAD6 | #93000A |
| --on-error-container | #93000A | #FFDAD6 |
| --background | #FBFAFD | #191622 |
| --on-background | #30283F | #F4EFFA |
| --surface | #FBFAFD | #191622 |
| --surface-dim | #E5DFED | #171420 |
| --surface-bright | #FFFFFF | #393448 |
| --surface-container-lowest | #FFFFFF | #242031 |
| --surface-container-low | #F4F1FA | #2A2538 |
| --surface-container | #EFEBF6 | #302B40 |
| --surface-container-high | #EAE5F3 | #353046 |
| --surface-container-highest | #E5DFEE | #3E3750 |
| --on-surface | #30283F | #F4EFFA |
| --surface-variant | #EBE3FA | #3E3355 |
| --on-surface-variant | #595269 | #C9C1D9 |
| --outline | #80778F | #ACA1BB |
| --outline-variant | #E1DBEA | #494159 |
| --inverse-surface | #30283F | #F4EFFA |
| --inverse-on-surface | #FAF5FF | #272134 |
| --inverse-primary | #D6BCFF | #58438C |
| --shadow | #453262 | #000000 |
| --scrim | #251E36 | #09070E |

## Semantic aliases

- Foreground follows on-background. Card and popover use surface-container-lowest with on-surface text. Muted uses surface-container with on-surface-variant.
- Primary, secondary and destructive foregrounds use on-primary, on-secondary and on-error. Destructive uses error.
- Border uses outline-variant for subtle separation. Input uses outline. Ring uses primary. Keep outline colours on borders. Use accent and peach-glow only for decoration.
- Chart colours 1 through 5 map to primary, secondary, tertiary, error and on-surface-variant in order.

## Type and layout

The type scale uses rem units. The display-lg size and line height are 2.5 and 3 on desktop, 1.875 and 2.375 on mobile. Headline-lg uses 2 and 2.5 on desktop, 1.625 and 2.125 on mobile. The display family is applied separately from the size scale. Body-md uses 1 and 1.55 at weight 400. Label-md uses 0.8125 and 1.125 at weight 600.

Gutters from xs to xl are 0.25, 0.5, 1, 1.5 and 2rem. Section spacing is 2.5rem, page margin 1.25rem and content width 70rem. Radius values are 0.5rem for sm, 1rem by default, 1.25rem for md, 1.5rem for lg and xl, and 9999px for full rounding.

The soft shadow has a 6px vertical offset, 24px blur and default opacity of 8%. State changes use 180ms, entrances 320ms and exits 200ms with their corresponding easing tokens. Reduced-motion styles take precedence.
