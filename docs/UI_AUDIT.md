# Website UI audit

Branch `design/ui-audit` · source revision `d998257` · 3 December 2026

Scope is the Next.js website under `frontend/`. This is a redesign baseline for the current site. Recommendations below are proposed information architecture. Browser observations use a local production build against the guarded development backend and a fresh synthetic account. The route matrix describes entry states and the source review covers conditional content. The highest-impact findings are missing mobile navigation, a clipped tablet header, horizontal overflow and inaccessible consent/contact flows. The styling stack already supports theme tokens and accessible primitives, but its hardcoded gradients, blur and large shadows give legacy routes a noticeably different visual language from the wellbeing routes.

## 1. Pages and route decisions

| Route | Purpose, audience and current entry | Redesign decision |
| --- | --- | --- |
| `/` | Public marketing landing via the logo or direct URL. Signed-in dashboard replaces it with Right now, quick actions, activity and empty-state shortcuts. | **Keep.** Give the signed-in version a clear set of primary actions. |
| `/chat` | Signed-in conversation with text and voice modes. Header, sidebar or Home → Chat. History → resume carries `?sessionId=`. | **Keep.** Make it the canonical conversation and voice entry. |
| `/text` | Signed-in one-off text analysis, emotion/model cards and generated response. Signed-in Home's empty-state Analyze Text shortcut or deep link. | **Merge into Chat.** Preserve any deliberate standalone analysis affordance as an explicit mode. |
| `/voice` | Signed-in standalone recording and analysis, with recording, transcript, emotion results and response states. Home's empty-state Record Voice shortcut or deep link. | **Merge into Chat.** Preserve recording controls, transcript and consent. |
| `/multimodal` | Standalone text-plus-recording analysis. Signed-in Home → Voice & text analysis, or direct access. The view has no page auth gate and renders signed out. | **Merge into Chat.** Preserve combined input as an explicit capability and retire the duplicate surface. |
| `/history` | Signed-in searchable chat archive with transcript preview, delete and resume. Header, sidebar, Home card and recent-chat links; signed-out deep links show a sign-in message. | **Merge into Chat** as its archive, retaining search, preview, resume, deletion and old deep links. |
| `/insights` | Signed-in generated daily flow and weekly emotion summaries. Header/sidebar; signed-out direct access shows inline sign-in copy. | **Keep.** Use it for aggregate interpretation. Link to source entries when relevant. |
| `/journal` | Signed-in written entries and generated daily summaries. Header/sidebar. `?date=` opens date-specific generated content and Calendar links back here. Signed-out inline gate. | **Keep.** Distinguish written entries from generated summaries and embed the calendar. |
| `/journal/calendar` | Signed-in month/day browsing and entry markers. Desktop sidebar and deep links; dates link into Journal. Signed-out inline gate. | **Merge into Journal** as a calendar view with existing date links supported. |
| `/mood` | Signed-in manual mood, optional numerical mood/energy and note, plus check-in history. Header or sidebar. | **Keep.** The active check-in is distinct from generated Insights and written Journal. |
| `/library` | Signed-in self-guided catalog and shared activity player. Header, sidebar or suggestions fallback. | **Keep.** Preserve browsing independently of personalised suggestions. |
| `/suggestions` | Signed-in Right now results, previous suggestions or empty state. Home → Right now → submit, with tab-scoped result hand-off, or direct link. | **Keep.** Maintain a stable results destination and an obvious way back to the prompt. |
| `/settings` | Public-rendering shell with appearance, analysis and speech preferences, platform information and user-specific wellbeing/consent/export features. Signed-in header/sidebar, user menu, dashboard card or suggestions link. | **Keep.** Organise account, data, privacy and preferences together. |
| `/profile` | Signed-in identity, analytics, contact and account deletion/password tasks. User menu or desktop sidebar. | **Merge into Settings.** Move duplicated emotion analytics to Insights and preserve account actions. |
| `/setup/emergency-contact` | Standalone contact setup, defer and benefit copy. Direct/legacy onboarding URL. The active app instead uses a global nudge, Chat gate and Profile editing. Signed-out button points to undefined `/auth/signin`. | **Merge into account onboarding/contact setup.** Preserve context, return path and separate notification consent. |
| `/privacy` | Public, noindex policy draft. Direct URL; no reachable frontend link located. Copy includes pending operator/contact, retention and vendor confirmations. | **Keep.** Finish content review and surface it at the signup and consent decision points. |
| `/auth/login` | Public credential form from header/sidebar, landing, signup, verification/reset or guarded URLs. Signed-in visitors go to Home. | **Keep.** Preserve requested destination and query after login. |
| `/auth/signup` | Public registration from the header, landing and login. Email verification follows registration. Signed-in visitors go to Home. | **Keep.** Preserve the adult declaration and link to privacy at the decision point. |
| `/auth/verify-email` | Verification-code and resend flow after signup or an unverified login. Direct access also renders form. | **Keep.** Share the auth shell and clear status feedback. |
| `/auth/forgot-password` | Public reset-code request from Login → Forgot password. | **Keep.** Preserve non-enumerating messaging. |
| `/auth/reset-password` | Reset-code and new-password form after the request. The previous email is handed off in session storage. Direct access also renders the form. | **Keep.** Share the verification form patterns and preserve confirmation. |
| `/auth/change-password` | Profile → Change password. Current and new passwords, then signs out all sessions. Direct signed-out access presents a form whose action requires credentials. | **Keep** as a settings flow with a clear sign-in requirement. |
| Unmatched URL | Next.js system 404, captured using `/audit-404`. The build also produces a global error fallback. | **Keep.** Add an explicit route back to Home to the 404. |

System resources are `/favicon.ico`, `/api/access-token`, `/api/auth/[...nextauth]` and `/api/auth/register`. Keep their contracts and exclude them from page navigation and screenshots. The similarly named `chat/page-optimized.tsx`, `chat/enhanced-page.tsx` and `insights/minimalist-page.tsx` are alternate implementations with no public routes. Route evidence comes from the build manifest and the [App Router tree](../frontend/app).

The strongest overlap is conversation entry and retrieval across Chat, three standalone analyzers, History, the chat sidebar and Home recent chats. The standalone analysis history uses the Zustand store and the chat archive uses saved conversations. A merge needs a choice about both data models. Mood captures the user's own report, Journal preserves prose and daily summaries, and Insights interprets aggregate signals. Profile adds another interpretation layer.

## 2. Navigation and tap counts

The fixed 64 px header carries the MantrAI home link and theme control. Signed-out visitors get Sign In and Sign Up. Signed-in desktop/tablet users also get Dashboard, Chat, Mood, Library, Insights, Journal, History and Settings. The user dropdown provides Profile, Settings and Sign Out. The layout adds a fixed desktop sidebar from 1024 px with Home, Insights, Chat, Mood check-in, Library, Journal, Journal Calendar, History, Settings and Profile. It collapses from 256 px to 64 px. Signed out, the desktop sidebar contains another Sign In. The top header and sidebar have different labels and ordering for the same routes. The route shell has no shared bottom navigation, mobile drawer or pagination menu.

Counts start on Home after auth settles and count visible links or buttons, excluding data entry or scrolling. On an arbitrary page at 360 px, add one tap to return Home for Home-only shortcuts. “None” means the reviewed shell and Home provide no direct path for that destination. Menus count both opening and selecting.

| Destination | 360 px | 768 px | 1280 px |
| --- | --- | --- | --- |
| Chat, History | 1 via Home card | 1 via header or Home | 1 via header/sidebar/Home |
| Mood, Insights, Journal | None in shared shell/Home | 1 via header | 1 via header/sidebar |
| Library | 3 minimum via valid input → submit → Library, conditional on empty results | 1 via header | 1 via header/sidebar |
| Settings | 1 via Home card or 2 via user menu | 1 via Home card (trailing header link is clipped) | 1 via header/sidebar |
| Profile | 2 via user menu | 3 via Home → Chat → drawer → Profile | 1 via sidebar or 2 via user menu |
| Journal Calendar | None in shared shell/Home | No calendar entry in header | 1 via sidebar |
| Suggestions | Choose a valid Right now input then submit, 2 taps minimum | Same | Same |
| Standalone analyzers | 1 via matching Home shortcut when shown | Same | Same |
| Sign In or Sign Up when signed out | 1 via header | 1 via header | 1 via header |

Chat adds a drawer below 1024 px, with a session list and links to History, Profile and Settings. From mobile Home those destinations can also be reached in three taps via Chat → open drawer → destination. Chat includes a text/voice switch. History has another session list. These are different interaction models for retrieving the same conversation. Protected-route redirects store `auth_redirect` but Login pushes Home. Signed-out History, Insights and Journal instead retain the current URL and show different inline gates. The setup page sends the user to a missing route. Sources include [navbar](../frontend/components/navbar.tsx), [sidebar](../frontend/components/sidebar.tsx), [ChatLayout](../frontend/components/chat/ChatLayout.tsx) and [AuthGuard](../frontend/components/auth/AuthGuard.tsx).

## 3. Styling stack

- Tailwind CSS **3.4.19**, declared `^3.4.1`, with class-based dark variants. Content globs include app, components and pages. The theme extends semantic HSL colours, chart colours, radius aliases, custom keyframes and animations. Plugins are Tailwind Typography and `tailwindcss-animate`. PostCSS runs nesting, Tailwind and Autoprefixer. [Tailwind configuration](../frontend/tailwind.config.ts) · [PostCSS](../frontend/postcss.config.mjs)
- shadcn/ui is the copied-source component approach (`components.json`, default style, gray base, RSC, CSS variables, Lucide). Local primitives wrap Radix alert dialog, dropdown, select, switches, tabs, sliders, toasts and more. CVA supplies variants. `clsx` and `tailwind-merge` compose classes. Bespoke components sit alongside shadcn primitives, including `GradientHeader`, `GlassPanel`, emotion components and the newer wellbeing UI. [Component configuration](../frontend/components.json) · [Primitives](../frontend/components/ui)
- `globals.css` imports `styles/chat-optimized.css` then Tailwind layers. It defines light and dark `--background`, `--foreground`, card/popover, primary, secondary, muted, accent, destructive, border/input/ring, five chart tokens and `--radius: 0.5rem`, plus global focus rings, scroll behaviour, transitions and custom effects. The bundle also uses direct Tailwind palette utilities, gradients and inline colours. The unimported `chat-enhancements.css` has a reduced-motion rule. [Global CSS](../frontend/app/globals.css) · [Chat styles](../frontend/styles)
- **Inter** is applied via `next/font/google` to the root body with swap. The checked-in Geist and Geist Mono WOFF files are unused by the root layout. Lucide **0.546.0** provides most icons, with emoji used in mood, emotion and onboarding surfaces. Framer Motion **12.23.24**, Tailwind animations and custom CSS keyframes supply animation. [Root layout](../frontend/app/layout.tsx) · [Dependencies](../frontend/package.json)
- **next-themes 0.4.6** applies the HTML class, starts at system, persists the choice, and disables transitions during a theme switch. Header and Settings expose theme controls. The theme attribute/classes and CSS custom properties are global. Local utility choices introduce uncontrolled page-specific contrast differences. [Theme provider](../frontend/components/theme-provider.tsx) · [Theme test](../frontend/tests/themeProvider.test.mjs)

## 4. Design inconsistencies

The primary token is violet, while navigation uses a blue-to-purple gradient, text analysis uses emerald/teal, auth uses blue, support uses amber and the newer wellbeing pages mostly use semantic tokens. The site mixes flat utility panels, large gradient headings, blurred cards, icon tiles, chromatic shadows and raw form controls. The largest tone shift is from marketing/Home and legacy analysis to Mood, Suggestions and Library.

| Duplication | Consolidation target |
| --- | --- |
| Header and sidebar route maps, dashboard shortcuts, chat-local navigation | One primary route map with desktop, mobile and context-specific presentations. |
| Chat inputs `ChatInput`, `UnifiedChatInput`, `NewUnifiedChatInput`, `EnhancedChatInput`, plus multiple old chat page implementations | One composer and a small set of text/voice states, after checking current callers. |
| `VoiceChatComponent`, `VoiceRecorder`, legacy enhanced/simple/working recorder components and bespoke standalone Voice controls | Shared recording states with one consent hand-off and consistent errors. |
| Chat sidebar, History, Home recent chats | One session model and reusable list/preview interactions. |
| `GradientHeader`, raw page headings, bespoke auth and recovery wrappers | Consistent page-header and auth-shell primitives with route-specific copy. |
| Daily/weekly chart variants, Profile emotion charts, Insights and overview tiles | Shared chart primitives and one Insights information model. |
| AuthGuard, inline gates, standalone setup, contact modal, Profile contact form | Consistent sign-in and contact state surfaces with flow-specific rules. |

### Brand locations

| Name | Locations in website source |
| --- | --- |
| MantrAI | Root metadata and navbar; Login and Signup identity; Home landing heading, chat feature, connection step, signed-in greeting, chat CTA and empty-state copy; History subtitle; Settings subtitle, voice playback label, About heading and platform paragraph; chat welcome string appears twice in `ChatContext` (two fields), plus its comment; `ChatBubble` typing indicator; legacy `chat/page-optimized.tsx` heading and empty state. |
| MindHaven | Privacy title, opening, medical-use statement, age requirement and contact-sharing paragraph (two occurrences); Profile emergency-notification explanation; Clear suggestion history confirmation. Lowercase `mindhaven` is also used in private implementation keys such as email hand-off and session-lock names. Those keys are compatibility contracts. |
| EmotionSense | Active Chat title “EmotionSense Companion”; frontend README title and Insights README introduction/maintainer refer to “EmotionSense AI”. |

### Brand source index

Case-sensitive occurrence locations by file and line. Documentation and alternate implementations remain visible here for cleanup planning.

| Source | MantrAI | MindHaven | EmotionSense |
| --- | --- | --- | --- |
| [README.md](../frontend/README.md) | — | — | 3 |
| [app/auth/login/page.tsx](../frontend/app/auth/login/page.tsx) | 53 | — | — |
| [app/auth/signup/page.tsx](../frontend/app/auth/signup/page.tsx) | 96 | — | — |
| [app/chat/page-optimized.tsx](../frontend/app/chat/page-optimized.tsx) | 348, 426 | — | — |
| [app/chat/page.tsx](../frontend/app/chat/page.tsx) | — | — | 269 |
| [app/history/page.tsx](../frontend/app/history/page.tsx) | 158 | — | — |
| [app/layout.tsx](../frontend/app/layout.tsx) | 39 | — | — |
| [app/page.tsx](../frontend/app/page.tsx) | 66, 120, 188, 267, 288, 430 | — | — |
| [app/privacy/page.tsx](../frontend/app/privacy/page.tsx) | — | 3, 10, 12, 13, 17 × 2 | — |
| [app/profile/page.tsx](../frontend/app/profile/page.tsx) | — | 320 | — |
| [app/settings/page.tsx](../frontend/app/settings/page.tsx) | 27, 120, 137, 147 | — | — |
| [components/chat/ChatBubble.tsx](../frontend/components/chat/ChatBubble.tsx) | 104 | — | — |
| [components/insights/README.md](../frontend/components/insights/README.md) | — | — | 5, 385 |
| [components/navbar.tsx](../frontend/components/navbar.tsx) | 77 | — | — |
| [components/recommendations/ClearSuggestionHistory.tsx](../frontend/components/recommendations/ClearSuggestionHistory.tsx) | — | 8 | — |
| [contexts/ChatContext.tsx](../frontend/contexts/ChatContext.tsx) | 433, 439, 440 | — | — |

### Value inventory and counting method

The tables enumerate distinct serialized CSS values in the visible DOM across all 360 and 1280 px entry snapshots, including the shell, redirects and empty states. Counts are occurrences per observed property, so the same shared element contributes on each page and theme. Font size, weight and text colour are counted on elements with direct text or form input. Colours also count visible fills, backgrounds, gradient stops and each painted border side. Radii count individual nonzero corners. Spacing counts individual nonzero margins, padding, gaps and scroll spacing. Resolved auto margins can appear as browser-computed pixel values. Shadows are computed box-shadow strings. Browser-invisible defaults, pseudoelements, vendor artwork pixels and states outside the run are outside these totals.

The adjacent production CSS inventory lists declaration values for emitted classes and styles across conditional states and includes counts in [build-css-inventory.json](<C:/Users/abhin/Desktop/ProjectAudit/ui-audit/build-css-inventory.json>). It includes preflight, variables, and utilities emitted for alternate source components. Treat those counts as stylesheet declarations. The browser tables count rendered occurrences. [Computed inventory JSON](<C:/Users/abhin/Desktop/ProjectAudit/ui-audit/computed-style-inventory.json>)

| Property | Rendered distinct | Rendered occurrences | Emitted distinct | Emitted declarations or colour mentions |
| --- | ---: | ---: | ---: | ---: |
| Colours | 144 | 18797 | 562 | 1053 |
| Font sizes | 11 | 4397 | 28 | 46 |
| Font weights | 4 | 4397 | 9 | 34 |
| Border radii | 7 | 13136 | 14 | 28 |
| Box shadows | 108 | 905 | 22 | 83 |
| Spacing | 39 | 21292 | 82 | 349 |

<details>
<summary>Colours and rendered counts</summary>

| Computed value | Count |
| --- | ---: |
| `rgb(255, 255, 255)` | 1902 |
| `rgb(34, 47, 68)` | 1802 |
| `rgb(249, 250, 251)` | 1315 |
| `rgb(29, 40, 58)` | 1295 |
| `rgb(226, 228, 233)` | 1202 |
| `rgb(108, 117, 132)` | 1196 |
| `rgb(158, 164, 174)` | 1195 |
| `rgb(147, 51, 234)` | 1036 |
| `rgba(0, 0, 0, 0)` | 942 |
| `rgb(59, 130, 246)` | 908 |
| `rgb(3, 7, 17)` | 762 |
| `rgb(229, 231, 235)` | 601 |
| `rgb(234, 179, 8)` | 558 |
| `rgb(37, 99, 235)` | 383 |
| `rgba(34, 47, 68, 0.5)` | 240 |
| `rgba(226, 228, 233, 0.5)` | 240 |
| `rgb(131, 71, 235)` | 178 |
| `rgb(100, 26, 230)` | 176 |
| `rgba(255, 255, 255, 0.6)` | 144 |
| `rgba(3, 7, 18, 0.6)` | 138 |
| `rgb(17, 24, 39)` | 122 |
| `rgba(34, 47, 68, 0.4)` | 120 |
| `rgba(226, 228, 233, 0.4)` | 120 |
| `rgb(3, 7, 18)` | 113 |
| `rgba(249, 250, 251, 0.5)` | 111 |
| `rgb(243, 244, 246)` | 110 |
| `rgba(29, 40, 58, 0.5)` | 99 |
| `rgba(108, 117, 132, 0.5)` | 70 |
| `rgba(158, 164, 174, 0.5)` | 70 |
| `rgba(255, 255, 255, 0.2)` | 64 |
| `rgba(100, 26, 230, 0.6)` | 62 |
| `rgba(131, 71, 235, 0.6)` | 62 |
| `rgb(30, 64, 175)` | 56 |
| `rgb(191, 219, 254)` | 56 |
| `rgba(59, 130, 246, 0.1)` | 52 |
| `rgba(255, 255, 255, 0.8)` | 50 |
| `rgb(168, 85, 247)` | 48 |
| `rgb(22, 163, 74)` | 46 |
| `rgba(55, 65, 81, 0.5)` | 46 |
| `rgba(229, 231, 235, 0.5)` | 46 |
| `rgb(219, 39, 119)` | 44 |
| `rgb(234, 88, 12)` | 42 |
| `rgb(96, 165, 250)` | 38 |
| `rgb(29, 78, 216)` | 36 |
| `rgb(0, 0, 0)` | 30 |
| `rgb(74, 222, 128)` | 30 |
| `rgb(192, 132, 252)` | 30 |
| `rgb(251, 146, 60)` | 30 |
| `rgb(31, 41, 55)` | 29 |
| `rgb(239, 246, 255)` | 28 |
| `rgb(250, 245, 255)` | 28 |
| `rgb(253, 242, 248)` | 28 |
| `rgba(168, 85, 247, 0.1)` | 28 |
| `rgb(5, 150, 105)` | 24 |
| `rgb(75, 85, 99)` | 23 |
| `rgb(55, 65, 81)` | 22 |
| `rgb(209, 213, 219)` | 22 |
| `rgb(23, 37, 84)` | 20 |
| `rgb(34, 197, 94)` | 20 |
| `rgb(59, 7, 100)` | 20 |
| `rgba(17, 24, 39, 0.8)` | 20 |
| `rgba(34, 197, 94, 0.1)` | 20 |
| `rgb(8, 145, 178)` | 18 |
| `rgba(3, 7, 17, 0.8)` | 18 |
| `rgb(107, 114, 128)` | 17 |
| `rgb(156, 163, 175)` | 17 |
| `rgb(13, 148, 136)` | 16 |
| `rgb(167, 243, 208)` | 16 |
| `rgb(249, 115, 22)` | 16 |
| `rgb(252, 165, 165)` | 14 |
| `rgba(100, 26, 230, 0.8)` | 14 |
| `rgba(131, 71, 235, 0.8)` | 14 |
| `rgb(220, 38, 38)` | 12 |
| `rgba(249, 115, 22, 0.1)` | 12 |
| `rgb(129, 29, 29)` | 10 |
| `rgb(153, 27, 27)` | 10 |
| `rgb(239, 67, 67)` | 10 |
| `rgb(254, 202, 202)` | 10 |
| `rgba(43, 59, 85, 0.4)` | 9 |
| `rgba(241, 242, 244, 0.4)` | 9 |
| `rgb(236, 72, 153)` | 8 |
| `rgba(108, 117, 132, 0.7)` | 8 |
| `rgba(147, 51, 234, 0.2)` | 8 |
| `rgba(158, 164, 174, 0.7)` | 8 |
| `rgba(168, 85, 247, 0.05)` | 8 |
| `rgba(236, 72, 153, 0.1)` | 8 |
| `rgb(43, 59, 85)` | 6 |
| `rgb(241, 242, 244)` | 6 |
| `rgba(3, 7, 17, 0.6)` | 6 |
| `rgb(133, 77, 14)` | 5 |
| `rgb(52, 211, 153)` | 4 |
| `rgb(126, 34, 206)` | 4 |
| `rgb(131, 77, 239)` | 4 |
| `rgb(216, 180, 254)` | 4 |
| `rgb(236, 253, 245)` | 4 |
| `rgb(244, 114, 182)` | 4 |
| `rgb(253, 224, 71)` | 4 |
| `rgba(0, 0, 0, 0.3)` | 4 |
| `rgba(43, 59, 85, 0.2)` | 4 |
| `rgba(80, 7, 36, 0.2)` | 4 |
| `rgba(96, 165, 250, 0.2)` | 4 |
| `rgba(100, 26, 230, 0.1)` | 4 |
| `rgba(100, 26, 230, 0.05)` | 4 |
| `rgba(131, 71, 235, 0.1)` | 4 |
| `rgba(131, 71, 235, 0.05)` | 4 |
| `rgba(147, 51, 234, 0.1)` | 4 |
| `rgba(239, 68, 68, 0.1)` | 4 |
| `rgba(241, 242, 244, 0.2)` | 4 |
| `rgba(244, 114, 182, 0.2)` | 4 |
| `rgba(255, 255, 255, 0.3)` | 4 |
| `rgb(51, 65, 85)` | 2 |
| `rgb(224, 231, 255)` | 2 |
| `rgb(236, 254, 255)` | 2 |
| `rgb(248, 113, 113)` | 2 |
| `rgb(248, 250, 252)` | 2 |
| `rgb(254, 242, 242)` | 2 |
| `rgb(254, 249, 195)` | 2 |
| `rgba(3, 7, 17, 0.95)` | 2 |
| `rgba(17, 24, 39, 0.5)` | 2 |
| `rgba(22, 78, 99, 0.2)` | 2 |
| `rgba(23, 37, 84, 0.2)` | 2 |
| `rgba(23, 37, 84, 0.3)` | 2 |
| `rgba(30, 41, 59, 0.5)` | 2 |
| `rgba(30, 58, 138, 0.2)` | 2 |
| `rgba(31, 41, 55, 0.5)` | 2 |
| `rgba(34, 47, 68, 0.6)` | 2 |
| `rgba(59, 7, 100, 0.2)` | 2 |
| `rgba(59, 7, 100, 0.3)` | 2 |
| `rgba(69, 10, 10, 0.2)` | 2 |
| `rgba(226, 228, 233, 0.6)` | 2 |
| `rgba(255, 255, 255, 0.5)` | 2 |
| `rgba(255, 255, 255, 0.95)` | 2 |
| `rgb(113, 63, 18)` | 1 |
| `rgb(219, 234, 254)` | 1 |
| `rgb(254, 240, 138)` | 1 |
| `rgb(254, 252, 232)` | 1 |
| `rgb(255, 247, 237)` | 1 |
| `rgba(0, 0, 0, 0.5)` | 1 |
| `rgba(30, 58, 138, 0.3)` | 1 |
| `rgba(31, 41, 55, 0.6)` | 1 |
| `rgba(66, 32, 6, 0.2)` | 1 |
| `rgba(67, 20, 7, 0.2)` | 1 |
| `rgba(113, 63, 18, 0.3)` | 1 |
| `rgba(229, 231, 235, 0.6)` | 1 |

</details>

<details>
<summary>Font sizes and rendered counts</summary>

| Computed value | Count |
| --- | ---: |
| `14px` | 2509 |
| `16px` | 798 |
| `24px` | 287 |
| `20px` | 250 |
| `12px` | 176 |
| `18px` | 158 |
| `30px` | 144 |
| `36px` | 59 |
| `48px` | 8 |
| `15px` | 4 |
| `72px` | 4 |

</details>

<details>
<summary>Font weights and rendered counts</summary>

| Computed value | Count |
| --- | ---: |
| `400` | 1784 |
| `500` | 1516 |
| `600` | 716 |
| `700` | 381 |

</details>

<details>
<summary>Border radii and rendered counts</summary>

| Computed value | Count |
| --- | ---: |
| `6px` | 5116 |
| `12px` | 3584 |
| `8px` | 1704 |
| `9999px` | 1704 |
| `16px` | 788 |
| `4px` | 128 |
| `24px` | 112 |

</details>

<details>
<summary>Box shadows and rendered counts</summary>

| Computed value | Count |
| --- | ---: |
| `rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.1) 0px 10px 15px -3px, rgba(0, 0, 0, 0.1) 0px 4px 6px -4px` | 386 |
| `rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.05) 0px 1px 2px 0px` | 250 |
| `rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.25) 0px 25px 50px -12px` | 60 |
| `rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.1) 0px 2px 4px -2px` | 20 |
| `rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.1) 0px 20px 25px -5px, rgba(0, 0, 0, 0.1) 0px 8px 10px -6px` | 19 |
| `rgb(255, 255, 255) 0px 0px 0px 0px, rgba(59, 130, 246, 0.5) 0px 0px 0px 0px, rgba(0, 0, 0, 0.1) 0px 10px 15px -3px, rgba(0, 0, 0, 0.1) 0px 4px 6px -4px` | 16 |
| `rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgb(233, 213, 255) 0px 10px 15px -3px, rgb(233, 213, 255) 0px 4px 6px -4px` | 4 |
| `rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px` | 4 |
| `rgba(168, 85, 247, 0.34) 0px 0px 24.1987px 0px` | 4 |
| `rgba(168, 85, 247, 0.41) 0px 0px 31.3222px 0px` | 4 |
| `rgba(168, 85, 247, 0.42) 0px 0px 31.8003px 0px` | 4 |
| `rgba(168, 85, 247, 0.333) 0px 0px 23.5009px 0px` | 4 |
| `rgba(34, 197, 94, 0.5) 0px 0px 40px 0px` | 3 |
| `rgba(59, 130, 246, 0.5) 0px 0px 40px 0px` | 3 |
| `rgba(168, 85, 247, 0.5) 0px 0px 40px 0px` | 3 |
| `rgba(168, 85, 247, 0.33) 0px 0px 23.1305px 0px` | 3 |
| `rgba(168, 85, 247, 0.38) 0px 0px 28.142px 0px` | 3 |
| `rgba(168, 85, 247, 0.39) 0px 0px 28.8669px 0px` | 3 |
| `rgba(168, 85, 247, 0.39) 0px 0px 28.9398px 0px` | 3 |
| `rgba(168, 85, 247, 0.39) 0px 0px 28.9689px 0px` | 3 |
| `rgba(168, 85, 247, 0.306) 0px 0px 20.7505px 0px` | 3 |
| `rgba(168, 85, 247, 0.365) 0px 0px 26.6389px 0px` | 3 |
| `rgba(168, 85, 247, 0.384) 0px 0px 28.243px 0px` | 3 |
| `rgba(249, 115, 22, 0.5) 0px 0px 40px 0px` | 3 |
| `rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.1) 0px 1px 3px 0px, rgba(0, 0, 0, 0.1) 0px 1px 2px -1px` | 2 |
| `rgba(34, 197, 94, 0.4) 0px 0px 33.1521px 0px` | 2 |
| `rgba(34, 197, 94, 0.353) 0px 0px 25.3925px 0px` | 2 |
| `rgba(59, 130, 246, 0.4) 0px 0px 37.2767px 0px` | 2 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.2067px 0px` | 2 |
| `rgba(59, 130, 246, 0.49) 0px 0px 39.2067px 0px` | 2 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.9613px 0px` | 2 |
| `rgba(168, 85, 247, 0.4) 0px 0px 28.0699px 0px` | 2 |
| `rgba(168, 85, 247, 0.435) 0px 0px 33.665px 0px` | 2 |
| `rgba(249, 115, 22, 0.306) 0px 0px 20.4771px 0px` | 2 |
| `rgba(34, 197, 94, 0.4) 0px 0px 25.144px 0px` | 1 |
| `rgba(34, 197, 94, 0.4) 0px 0px 33.1801px 0px` | 1 |
| `rgba(34, 197, 94, 0.33) 0px 0px 22.8815px 0px` | 1 |
| `rgba(34, 197, 94, 0.39) 0px 0px 28.896px 0px` | 1 |
| `rgba(34, 197, 94, 0.365) 0px 0px 26.5142px 0px` | 1 |
| `rgba(34, 197, 94, 0.365) 0px 0px 26.6389px 0px` | 1 |
| `rgba(34, 197, 94, 0.373) 0px 0px 27.3975px 0px` | 1 |
| `rgba(34, 197, 94, 0.373) 0px 0px 27.4401px 0px` | 1 |
| `rgba(34, 197, 94, 0.384) 0px 0px 28.243px 0px` | 1 |
| `rgba(34, 197, 94, 0.384) 0px 0px 28.3008px 0px` | 1 |
| `rgba(34, 197, 94, 0.392) 0px 0px 29.3047px 0px` | 1 |
| `rgba(34, 197, 94, 0.408) 0px 0px 30.8706px 0px` | 1 |
| `rgba(34, 197, 94, 0.498) 0px 0px 39.8649px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 30.0366px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 37.2975px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 37.6911px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.5707px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.6072px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.7702px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.7771px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.8983px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.9053px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.9613px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.9757px 0px` | 1 |
| `rgba(59, 130, 246, 0.4) 0px 0px 39.9851px 0px` | 1 |
| `rgba(59, 130, 246, 0.46) 0px 0px 36.0307px 0px` | 1 |
| `rgba(59, 130, 246, 0.47) 0px 0px 37.0543px 0px` | 1 |
| `rgba(59, 130, 246, 0.48) 0px 0px 37.6911px 0px` | 1 |
| `rgba(59, 130, 246, 0.467) 0px 0px 36.703px 0px` | 1 |
| `rgba(59, 130, 246, 0.467) 0px 0px 36.6581px 0px` | 1 |
| `rgba(59, 130, 246, 0.494) 0px 0px 39.5707px 0px` | 1 |
| `rgba(59, 130, 246, 0.494) 0px 0px 39.6072px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.7702px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.7771px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.8649px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.8683px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.8983px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.9053px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.9567px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.9757px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.9851px 0px` | 1 |
| `rgba(59, 130, 246, 0.498) 0px 0px 39.9893px 0px` | 1 |
| `rgba(168, 85, 247, 0.4) 0px 0px 21.6494px 0px` | 1 |
| `rgba(168, 85, 247, 0.4) 0px 0px 23.5009px 0px` | 1 |
| `rgba(168, 85, 247, 0.4) 0px 0px 24.1987px 0px` | 1 |
| `rgba(168, 85, 247, 0.4) 0px 0px 28.0987px 0px` | 1 |
| `rgba(168, 85, 247, 0.4) 0px 0px 31.3222px 0px` | 1 |
| `rgba(168, 85, 247, 0.4) 0px 0px 31.8003px 0px` | 1 |
| `rgba(168, 85, 247, 0.47) 0px 0px 36.9787px 0px` | 1 |
| `rgba(168, 85, 247, 0.48) 0px 0px 37.9303px 0px` | 1 |
| `rgba(168, 85, 247, 0.404) 0px 0px 30.4613px 0px` | 1 |
| `rgba(168, 85, 247, 0.447) 0px 0px 34.7779px 0px` | 1 |
| `rgba(168, 85, 247, 0.447) 0px 0px 34.8949px 0px` | 1 |
| `rgba(168, 85, 247, 0.455) 0px 0px 35.58px 0px` | 1 |
| `rgba(168, 85, 247, 0.455) 0px 0px 35.5551px 0px` | 1 |
| `rgba(168, 85, 247, 0.463) 0px 0px 36.2088px 0px` | 1 |
| `rgba(168, 85, 247, 0.463) 0px 0px 36.2675px 0px` | 1 |
| `rgba(168, 85, 247, 0.467) 0px 0px 36.6918px 0px` | 1 |
| `rgba(168, 85, 247, 0.498) 0px 0px 39.8649px 0px` | 1 |
| `rgba(168, 85, 247, 0.498) 0px 0px 39.8683px 0px` | 1 |
| `rgba(168, 85, 247, 0.498) 0px 0px 39.9567px 0px` | 1 |
| `rgba(168, 85, 247, 0.498) 0px 0px 39.9613px 0px` | 1 |
| `rgba(168, 85, 247, 0.498) 0px 0px 39.9893px 0px` | 1 |
| `rgba(249, 115, 22, 0.3) 0px 0px 20.0072px 0px` | 1 |
| `rgba(249, 115, 22, 0.31) 0px 0px 20.8562px 0px` | 1 |
| `rgba(249, 115, 22, 0.31) 0px 0px 20.9015px 0px` | 1 |
| `rgba(249, 115, 22, 0.32) 0px 0px 22.1737px 0px` | 1 |
| `rgba(249, 115, 22, 0.314) 0px 0px 21.2172px 0px` | 1 |
| `rgba(249, 115, 22, 0.314) 0px 0px 21.2322px 0px` | 1 |
| `rgba(249, 115, 22, 0.318) 0px 0px 21.6071px 0px` | 1 |
| `rgba(249, 115, 22, 0.318) 0px 0px 21.6409px 0px` | 1 |
| `rgba(249, 115, 22, 0.318) 0px 0px 21.9495px 0px` | 1 |
| `rgba(249, 115, 22, 0.333) 0px 0px 23.1525px 0px` | 1 |
| `rgba(249, 115, 22, 0.498) 0px 0px 39.8649px 0px` | 1 |

</details>

<details>
<summary>Spacing and rendered counts</summary>

| Computed value | Count |
| --- | ---: |
| `8px` | 6379 |
| `16px` | 4739 |
| `12px` | 3971 |
| `24px` | 2315 |
| `-1px` | 984 |
| `32px` | 846 |
| `4px` | 672 |
| `64px` | 312 |
| `20px` | 264 |
| `48px` | 176 |
| `80px` | 116 |
| `6px` | 108 |
| `288px` | 92 |
| `36px` | 74 |
| `10px` | 32 |
| `256px` | 32 |
| `2px` | 28 |
| `40px` | 16 |
| `160.922px` | 16 |
| `96px` | 12 |
| `100px` | 12 |
| `128px` | 12 |
| `156.922px` | 12 |
| `174px` | 12 |
| `23px` | 8 |
| `44.1562px` | 4 |
| `59.3281px` | 4 |
| `69.8281px` | 4 |
| `78px` | 4 |
| `91px` | 4 |
| `95px` | 4 |
| `116px` | 4 |
| `183px` | 4 |
| `240px` | 4 |
| `371px` | 4 |
| `391px` | 4 |
| `399px` | 4 |
| `135.969px` | 2 |
| `135.984px` | 2 |

</details>

## 5. Accessibility review against WCAG 2.2 AA

This combines axe results with source inspection and calibrated colour samples. Automated checks cover rule violations that axe can determine in the tested snapshots. Conditional focus, state changes and content need manual verification. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)

- **1.4.3 contrast.** The gradient CTA/active-navigation classes use white over Tailwind blue-500 (about **3.68:1** at the blue stop). Regular 14 px text needs 4.5:1. White on the light secondary/accent token is about **4:1**. The dark Profile change-password link uses fixed `text-blue-700` on dark surfaces without a dark override. Axe evidence and concrete selectors are listed in the browser findings below.
- **4.1.2 names and states, 3.3.2 instructions.** Login and Signup password visibility controls contain only an icon. In Chat, Text/Voice labels disappear below 640 px and icon-only new-message/session controls need accessible names. Use an explicit `aria-pressed` or tab selection state. Chat input depends on placeholder/title; a permanent visible label or named group is clearer. Several raw selects, recorder inputs or status patterns need state-specific review. Auth recovery has wrapping labels and native fields.
- **1.3.1 hierarchy and 2.4.1 bypass.** The root renders `main`; Mood, Library, Suggestions, Privacy and recovery routes implement their own `main` inside it. Two desktop navigation landmarks have no distinct names. No shared skip link was found. Chat's empty-state heading jumps from h1 to h3. Settings/History and Insights use h3/h4 patterns that warrant hierarchy review. The root document declares `lang="en"` and permits zoom up to 5×. Most pages inherit the same MantrAI browser title, weakening route orientation (2.4.2).
- **2.1.1, 2.1.2, 2.4.3, 2.4.7 and 2.4.11 keyboard/focus.** The global focus-visible ring and Radix focus semantics are foundations to preserve. Navbar wraps real buttons in links, introducing nested interactive semantics and potential duplicate stops. EmergencyContactModal is a fixed pair of divs with no dialog semantics, initial focus, focus containment, Escape handler for the dismissible state or focus restoration. VoiceConsentPrompt declares `role="dialog"` and `aria-modal` but has similar focus-management gaps. Background focus can remain available during these overlays. A keyboard trap was not established from the page-entry sweep. Check focus visibility beneath the fixed navbar, across drawers and on completion of both consent flows.
- **1.1.1 text alternatives, 1.4.1 use of colour.** The two literal image elements are Library detail and SuggestionCard artwork, both `alt=""`. The adjacent title can carry the name for decorative artwork. Preserve text or a textual equivalent for meaningful chart data, recorder states, emotion indicators and calendar markers. Verify emoji announcements and Recharts tooltips with keyboard and speech output.
- **1.4.10 reflow and 2.5.8 target size.** Browser-measured horizontal overflow is listed below. Inline links can qualify for exceptions. Small calendar, dense chart or icon controls need the 24 px spacing/exception check before calling them failures. A 360 px screenshot is one observation, while the additional 320 CSS px spot check covers selected signed-out pages. Formal Reflow coverage still requires zoom and signed-in tasks.
- **Reduced motion and sizing.** Settings saves Reduce motion and Larger text as preferences, but the frontend audit located no application of either to root rendering. The reduced-motion query is in an unimported stylesheet. Active CSS adds smooth scrolling, hover scale, pulses and transitions, while Framer Motion components lack a shared reduced-motion setting. Treat global motion opt-out as an accessibility requirement beyond the limited baseline AA motion checks, and review persistent animations under 2.2.2.

### Browser diagnostics

Axe-core was run on 184 captured entries. Repeated rules on a shared shell and redirects appear once per observation, so totals measure exposure across states.

| Rule | Observations affected | Flagged occurrences |
| --- | ---: | ---: |
| `aria-required-children` | 4 | 4 |
| `button-name` | 114 | 150 |
| `color-contrast` | 27 | 31 |

Journal Calendar supplies `role="grid"` without required row or rowgroup children. Settings Select triggers and Profile edit/select controls lack computed names. A toast close control also generated flags when the reminder was visible. The latter is a shared component issue, so repeated hits represent the same control. The emergency-contact nudge was inspected separately. When the nudge was visible in the 360 px light Chat state, focus was on `BODY` and the next Tab reached `BUTTON`, consistent with the underlying shell remaining navigable.

| Page | Theme | Computed colours | Ratio | Axe selector example |
| --- | --- | --- | ---: | --- |
| `/` | light | `#1d283a` on `#834def` | 3.01:1 | `.rounded-full.focus-visible\:outline[data-chip="feeling"]:nth-child(1)` |
| `/auth/login` | light | `#f8e8e9` on `#ef4343` | 3.18:1 | `.opacity-90` |
| `/auth/login` | light | `#f9fafb` on `#ef4343` | 3.61:1 | `.font-semibold` |
| `/chat` | dark | `#030711` on `#8347eb` | 3.9:1 | `.shadow` |
| `/chat` | light | `#6c7584` on `#f9fafb` | 4.45:1 | `.opacity-100` |
| `/journal/calendar` | dark | `#5c6573` on `#212d42` | 2.34:1 | `.border-dashed.border-border\/40.bg-muted\/40:nth-child(1) > .font-semibold.text-sm` |
| `/journal/calendar` | light | `#b7bbc3` on `#fbfbfc` | 1.86:1 | `.border-dashed.border-border\/40.bg-muted\/40:nth-child(1) > .font-semibold.text-sm` |
| `/multimodal` | dark | `#030711` on `#8347eb` | 3.9:1 | `.px-8` |
| `/profile` | dark | `#1d4ed8` on `#030711` | 3:1 | `.inline-block` |
| `/settings` | dark | `#030711` on `#8347eb` | 3.9:1 | `.bg-primary` |
| `/setup/emergency-contact` | dark | `#030711` on `#8347eb` | 3.9:1 | `.bg-primary` |
| `/suggestions` | dark | `#030711` on `#8347eb` | 3.9:1 | `.min-h-11` |
| `/text` | dark | `#9ea4ae` on `#cdcdcf` | 1.57:1 | `.max-w-md > div:nth-child(2) > p` |
| `/voice` | dark | `#9ea4ae` on `#cdcdcf` | 1.57:1 | `.space-y-3 > p:nth-child(2)` |

The axe checks were taken after entry or redirect. Contrast over gradients and disabled controls can require manual checking. A scan finding under a redirected URL is attributed to the final rendered route. At 320 px, the Login Tab sequence hit an anchor and then a button for each header auth action, confirming duplicate keyboard stops. A computed focus shadow was present on the sampled stops.

## 6. Responsive behavior

At 360 px there is no shared signed-in feature menu. Home, shortcuts and the user dropdown provide the limited navigation above. The signed-out header extends slightly beyond the viewport. At 768 px the horizontal header menu appears and the sidebar stays hidden. Chromium found the trailing header link and the theme and user controls beyond the right edge of the fixed header, even when the document reports no horizontal overflow. Profile is available from the Chat drawer at that width. At 1280 px both navigations occupy space, with the main canvas padded to clear the sidebar and its own second top spacing. History changes from one column to three at the desktop breakpoint. Forms such as Mood and Preferences use responsive one/two-column grids. The Journal calendar retains seven columns and its compact “day” controls should be checked with populated data. Long transcripts, chart labels, focus under fixed headers, real mobile keyboard height and 200% text scale remain important follow-up states.

### Measured document overflow

Width is document scroll width minus viewport width in Chromium. The rows below list all nonzero cases in the entry-state run.

| Session | Route | Viewport | Light | Dark |
| --- | --- | ---: | ---: | ---: |
| signed-in | `/chat` | 360 | +137 px | +137 px |
| signed-in | `/history` | 360 | +8 px | +8 px |
| signed-in | `/journal` | 360 | +73 px | +73 px |
| signed-in | `/settings` | 360 | +61 px | +61 px |
| signed-in | `/text` | 360 | +73 px | +73 px |
| signed-out | `/settings` | 360 | +61 px | +61 px |
| signed-out | `/` | 360 | +90 px | +90 px |

The 360 px landing view is visibly wider than its viewport. Profile also overflowed by 57 px in the earlier signed-in pass. The serial capture did not reproduce it, so treat that case as state-dependent. The Settings rows pair wide fixed-width selects with copy. Also inspect the signed-in Chat container, Journal header/date controls, History header and Profile analytics with larger populated content. Full-page PNGs can exceed the viewport width where the page itself overflows.

A separate 320 px signed-out spot check recorded `/` +130 px, `/settings` +101 px, `/auth/login` 0 px overflow, `/multimodal` 0 px overflow, `/privacy` 0 px overflow. The browser log also records a representative Login Tab sequence and computed focus shadow. [320 px spot checks](<C:/Users/abhin/Desktop/ProjectAudit/ui-audit/dark-and-small-viewport-checks.json>)

## 7. Performance

Next.js **16.4.6** (Turbopack) production build passed including TypeScript. React **18.3.1** triggered Next's React 18 deprecation notice. The build table below uses emitted, deduplicated local JavaScript and CSS referenced in each prerendered HTML response. Gzip is a local approximation. It excludes conditional chunks fetched after route hydration, prefetch fetches, API payloads, fonts and media. Shared files recur in each row and should not be summed across routes.

The six starter WebP covers are **4.35–4.95 KiB** each. Three additional tracked draft WebPs are roughly **19.5–58.6 KiB** each. Route entry did not request those images. Three public audio files are **6.87 MiB** each, two are **3.48 MiB** each and the chime is **235 KiB**. Audio is the largest asset exposure. The shared activity player resolves media before starting a session and playback begins with explicit action. Next Image is unused. Inter is the active font and local Geist files add no route font requests.

The initial `/insights`, `/profile` and `/text` payloads merit scrutiny. Recharts appears in chart implementations including Profile analytics and EmotionBarChart. Framer Motion supplies simple hover/entry effects as well as richer interactive views. React Markdown plus GFM and remark-breaks is used in Chat, generated journals, analysis and Insights, including short text surfaces. Route-level initial imports should be checked before moving these into shared layout. WaveSurfer is imported by the standalone waveform component with no route import located, and React Virtuoso has no app/component import located. Dependency installation by itself does not establish browser transfer. The global shell also manually prefetches Chat/Profile and numerous links set `prefetch={true}`.

### Initial production assets by route

| Route | JS KiB | JS gzip KiB | CSS KiB | CSS gzip KiB |
| --- | ---: | ---: | ---: | ---: |
| `/` | 912.6 | 286.8 | 141.2 | 20.4 |
| `/_global-error` | 556.4 | 170.9 | 0.0 | 0.0 |
| `/_not-found` | 750.0 | 235.7 | 141.2 | 20.4 |
| `/auth/change-password` | 754.8 | 237.8 | 141.2 | 20.4 |
| `/auth/forgot-password` | 751.8 | 236.7 | 141.2 | 20.4 |
| `/auth/login` | 755.6 | 237.7 | 141.2 | 20.4 |
| `/auth/reset-password` | 754.7 | 237.7 | 141.2 | 20.4 |
| `/auth/signup` | 759.8 | 239.3 | 141.2 | 20.4 |
| `/auth/verify-email` | 752.7 | 237.0 | 141.2 | 20.4 |
| `/chat` | 1022.0 | 322.1 | 141.2 | 20.4 |
| `/history` | 1043.0 | 326.3 | 141.2 | 20.4 |
| `/insights` | 1354.8 | 418.9 | 141.2 | 20.4 |
| `/journal` | 910.8 | 283.3 | 141.2 | 20.4 |
| `/journal/calendar` | 757.8 | 238.5 | 141.2 | 20.4 |
| `/library` | 763.1 | 240.2 | 141.2 | 20.4 |
| `/mood` | 757.2 | 238.3 | 141.2 | 20.4 |
| `/multimodal` | 1022.2 | 321.7 | 141.2 | 20.4 |
| `/privacy` | 750.0 | 235.7 | 141.2 | 20.4 |
| `/profile` | 1298.0 | 402.4 | 141.2 | 20.4 |
| `/settings` | 967.1 | 308.4 | 141.2 | 20.4 |
| `/setup/emergency-contact` | 753.6 | 237.0 | 141.2 | 20.4 |
| `/suggestions` | 767.3 | 241.6 | 141.2 | 20.4 |
| `/text` | 1188.9 | 369.2 | 141.2 | 20.4 |
| `/voice` | 781.1 | 245.8 | 141.2 | 20.4 |

The largest emitted JS chunk is 303.5 KiB. Full file names and byte counts are recorded in [build-bundles.json](<C:/Users/abhin/Desktop/ProjectAudit/ui-audit/build-bundles.json>).

## 8. Screenshots and browser evidence

Screenshots are outside the repository in `C:\Users\abhin\Desktop\ProjectAudit\ui-audit\`. See the verified matrix and file index below.

### Capture matrix and index

188 PNGs across 8 session/theme/width groups, 230 route observations including the 768 px light layout checks, and 0 capture failures. Chromium runs at DPR 1 and a 900 px viewport height. The filename records the requested route. The browser audit records the rendered route after redirects and the actual theme. Email fields and any rendered email strings detected by the capture were masked in PNGs. External provider requests were blocked. Signed-in views used the real local API and a synthetic, verified development account. The fake email adapter handled verification in memory. The account was deleted and absence was verified. The repeat run used a higher supported global request ceiling in the local audit process to accommodate browser concurrency.

Baseline states include empty/history-free screens and the development catalog as available. The run did not send chat, trigger an alert, record voice, submit a distress flow, start playback or create journaling data. Signed-out protected pages and signed-in Login/Signup are represented by their actual redirect destinations.

Directory shape is `<signed-out|signed-in>/<light|dark>/<360|1280>/`. Each directory contains these files:

- `audit-404.png`
- `auth--change-password.png`
- `auth--forgot-password.png`
- `auth--login.png`
- `auth--reset-password.png`
- `auth--signup.png`
- `auth--verify-email.png`
- `chat.png`
- `history.png`
- `home.png`
- `insights.png`
- `journal--calendar.png`
- `journal.png`
- `library.png`
- `mood.png`
- `multimodal.png`
- `privacy.png`
- `profile.png`
- `settings.png`
- `setup--emergency-contact.png`
- `suggestions.png`
- `text.png`
- `voice.png`

Four signed-in directories also contain `chat-contact-nudge.png`. [Exact PNG path list](<C:/Users/abhin/Desktop/ProjectAudit/ui-audit/screenshots.txt>) · [Full browser observations](<C:/Users/abhin/Desktop/ProjectAudit/ui-audit/browser-audit.json>)

| Session | Observed redirect |
| --- | --- |
| signed-in | `/auth/login → /` |
| signed-in | `/auth/signup → /` |
| signed-out | `/chat → /auth/login` |
| signed-out | `/library → /auth/login` |
| signed-out | `/mood → /auth/login` |
| signed-out | `/profile → /auth/login` |
| signed-out | `/suggestions → /auth/login` |
| signed-out | `/text → /auth/login` |
| signed-out | `/voice → /auth/login` |


The parallel signed-in pass hit the local API rate limit, and the local backend logged Prisma P2028 transaction errors during the capture runs. Across entries retained from that pass, 309 observed requests returned HTTP 429. Those captures verify the shell and route entry. Screens that depend on API data may show empty, loading or error content. A serial recheck replaced 28 entries for Library, Settings, Suggestions, Insights, Profile, Journal and Mood, with 9 HTTP 200 responses in the capture window and HTTP 429 × 74. Their HTTP evidence is in the browser JSON. Provider-backed and populated user-content states were inspected in source.

## 9. Ranked redesign priorities

| Rank | Impact | Problem and redesign requirement |
| --- | --- | --- |
| 1 | P1 | **Main destinations disappear on phones.** Add persistent access to Chat, Mood, Library, Journal and Insights with an account path. |
| 2 | P1 | **Consent/contact overlays exclude keyboard users.** Use real dialog and focus behavior, distinctly worded choices and a clear route back. Keep the contact requirement and alert consent separate. The nudge says the contact will be notified, while Profile and Privacy describe a conditional, consented notification. |
| 3 | P1 | **Mobile overflow on entry and settings.** Let headings, cards, charts and metadata shrink or wrap so primary actions stay visible at 360 px and 320 CSS px. |
| 4 | P1 | **Icon-only controls lose their names.** Name password visibility and chat controls, expose selected states and validate using keyboard and speech output. |
| 5 | P1 | **Low-contrast CTA, text and dark-state styles.** Introduce tested foreground/surface pairs and verify the full gradient or remove it from text-bearing controls. |
| 6 | P2 | **Sign-in and onboarding interrupt journeys.** Preserve the post-login destination, align inline/access gates, repair the setup link and provide intentional auth return paths. |
| 7 | P2 | **Four entry surfaces fragment chat and analysis.** Align text and voice workflows while retaining supported inputs, consent and saved history. |
| 8 | P2 | **Users must choose among overlapping records.** Give manual check-ins, personal journal, generated summaries, aggregate Insights and conversation history distinct entry points and cross-links. |
| 9 | P2 | **Public, auth and help surfaces identify different products.** Adopt one product/assistant naming model and carry it through policy, emergency, navigation and metadata. |
| 10 | P2 | **Heavy routes and inconsistent motion widen the gap between quick tasks and UI cost.** Limit initial chart/Markdown/motion loading and implement the existing accessibility preferences at render time. |

### Preserve through redesign

- **Support block.** Its API-controlled display appears first when returned, including distress without a chosen feeling. Keep the prominent non-collapsible block, named heading, one-time programmatic focus, assertive announcement, descriptive telephone links, and absence of a Chat link inside it. Preserve the handling for empty, unauthenticated, expired and retryable suggestion states. The source marks wording as pending safety review. [Support component](../frontend/components/recommendations/SupportBlock.tsx) · [Suggestions view](../frontend/components/recommendations/SuggestionsView.tsx)
- **Consent and account boundaries.** Keep optional history-based personalisation distinct from current-input suggestions, voice processing opt-in with a decline path and later revocation, adult confirmation at signup, the proactive dismissible contact nudge and chat-specific contact gate, and explicit control over contact notifications. Keep export, account deletion confirmation, and clear-suggestion-history scope distinct. Preserve previous choice and meaningful error/retry feedback when saving fails.
- **Existing accessibility and recoverability.** Keep visible focus, native labels and fieldsets, the Mood/Right now selected-state semantics, status/alert messages, keyboard parity where implemented, accessible support phone links, and light/dark/system initialization. Preserve transcript access, pause/stop/loop controls, the feedback step and explicit states when audio is unavailable. Fix the presentation gaps without losing these affordances.
- **Regression tests.** All **63 frontend unit tests passed**. Keep the recommendations tests (support ordering, focus/announce/contact links, empty state, history hand-off and player failures), wellbeing components/API/retry, voice consent and diagnostics, consent sync, chat streaming, journal key handling, auth contracts and signup checklist, theme initialization, data export and loop playback. The separately named cookie persistence and auth-abuse browser/integration files are outside this npm unit run. [Frontend tests](../frontend/tests)


