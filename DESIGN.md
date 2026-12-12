# Reload design system

## Direction

Monochrome-first Brand System 3.0: warm off-white/ink surfaces, one restrained selection accent, separate semantic status colours and readable evidence. Revised 2026-10-13 against the workspace and public-site code.

## Tokens

Brand System 3.0 is monochrome first. Light mode is ink `#0F0F12` on white `#FFFFFF` with `#F5F6F8` secondary surfaces (was `#F7F9FC` before the 2026-12-10 refresh) and white cards and stone `#E7E9EF` borders; dark mode inverts to off-white on ink. Primary actions are solid ink (white in dark mode). Blue-violet is a 10% signal for focus and selection only: deep accent `#4557C7` on light (text-safe at 5.70:1) and soft accent `#AEB8F5` on dark, exposed as `--brand-accent` and `--ring`. Eligibility/status colours stay separate from brand colour. Tokens are defined as CSS variables in `src/index.css` and consumed through Tailwind utilities.

## Typography

Brand refresh 2026-12-10 (Aziz's handoff): Inter is used for English and all numbers, IBM Plex Sans Arabic for Arabic, both at 400/500/600 with `display: swap`, loaded through `next/font/google` in `src/lib/fonts.ts` and exposed as `--font-inter` and `--font-plex-arabic`. `--font-sans` and `--font-display` both resolve to Inter; there is no separate display face.

- Arabic stacks (`--font-arabic`, `--font-arabic-display`, rules under `html[dir="rtl"]` in `src/index.css`) list Inter first. Inter has no Arabic glyphs, so digits, English words and brand names inside Arabic text render in Inter and Arabic letters fall through to Plex. Inter skips its automatic Arial metric fallback, because that local Arial carries Arabic glyphs on macOS and would catch Arabic before Plex.
- Large Arabic titles (H1, H2) use Regular (400); smaller headings use Medium (500). Plex has a true SemiBold, so `font-semibold` keeps 600 in Arabic (the old Thmanyah mapping to 500 is commented out).
- Headings use line-height 1.45 and balanced wrapping; body uses 1.75 and avoids single-word last lines. Letter-spacing and uppercase are always off in Arabic.
- The previous Manrope/Sora/Thmanyah setup is commented out in `src/lib/fonts.ts`. The self-hosted Thmanyah and Manrope files stay in `public/fonts` only for the standalone Zid checkout page.

## Layout

Public marketing content uses a maximum width near 1200px. Merchant content uses a maximum width near 1280px with a stable sidebar. Customer forms use a maximum width near 520px. Mobile flows stack content and keep primary actions full width.

## Motion and interaction

Buttons use short transitions. Cards use subtle border changes (no drop shadows in the merchant workspace since the 2026-12-10 brand refresh). Disclosures use Radix keyboard behavior. Reduced motion disables translated movement and prolonged animation. There are no decorative looping animations or forced scroll effects.

## Accessibility and RTL

Controls use visible focus styles, semantic labels, keyboard-friendly Radix primitives, and separate outcome/status labels. Arabic and English with RTL are implemented. Use logical spacing and direction-aware icons; verify both directions at desktop and 390px with no sideways scrolling.

## Shared implementation rules

Reuse `src/components/desk/primitives.tsx` (TWEEN, QUICK, EASE, Segmented, Metric, Panel, EmptyState), ProgressRing and integration steppers. PageHeader unifies merchant headings/help; SetupChecklist reflects real setup state. Use 22px cards (`brand-card`, see Palette) and rounded-xl controls, shaped skeletons and brief 200–350ms transitions; reduced-motion users must not get translated/looping effects. Use AlertDialog for destructive confirmations.

The current public footer is a normal footer with a faded wordmark, not the former curtain reveal. Workspace Inbox supports larger/full conversation views and collapsible context panels. Knowledge import explains how to find Zid/Salla public-page links and offers pasted text or guided setup. Native WhatsApp messages cannot run custom CSS animations.

## Palette (Aziz, 2026-11-08)

Applies to the marketing website and the merchant/admin platform.

- Light: page `#FFFFFF`, secondary sections and subtle surfaces `#F7F9FC`, cards `#FFFFFF`, text `#0F0F12`, brand accent `#5669E0`. The warm `#F8F7F4` off-white is retired everywhere, including QR tiles, posters and the Zid checkout page.
- Dark: page `#0F0F12`, cards and raised surfaces `#1B1C24`, text `#FFFFFF`, brand accent `#5669E0`.
- Website: primary buttons use the brand blue. Brand bands, footer, pixel edges and the dithered Riyadh prints stay blue (`--brand-band`). Platform: primary buttons stay ink (white in dark mode); blue stays the focus and selection signal.
- Functional colours stay separate: WhatsApp green, success, error and the Saudi-green footer heart.

### Brand refresh 2026-12-10

From Aziz's December handoff; applied to the merchant/admin workspace and shared UI primitives.

- Colours: Reload Blue `#5669E0`, Deep `#4557C7`, Soft `#AEB8F5`, Pale `#EEF1FE` (`--brand-tint`, `--brand-accent-soft`), Ink `#0F0F12`, light grey `#F5F6F8` (`--secondary`, `--muted`, `--sidebar`), white, body text `#3A3F4C` (`--text-body`), muted text `#5B6275` (`--muted-foreground`). Orange `#E8833A` (`--leak`) means leak/hot only and is never decorative.
- Cards: 22px radius for workspace cards (controls stay ~12px), a 1px hairline border (`--border`) and a white to `#F6F7FE` gradient (`--card-surface`); dark mode uses a navy to near-black gradient. No drop shadows under cards. The `brand-card` class is on the shadcn `Card`, `Panel` and `Metric`; inline `rounded-2xl border bg-card` cards inside `.merchant-workspace` and `.admin-desk` pick it up from `src/index.css`. The gradient only applies while the element keeps `bg-card`, so a caller's own background wins. Floating bars and dialogs keep their shadows.
- Logo SVGs are used as supplied.
