# Design

<!-- impeccable:design-schema 1 -->

## World

**Departure Board** — a live financial agent that shows its work rather than
hiding behind a spinner. The visual world pairs a mechanical split-flap status
board (airport/exchange departure boards — built for statuses changing live,
one row at a time) with a broadsheet market-page discipline for the report
itself (hairline rules, tabular figures, restrained). Not a terminal/hacker
cliché, not a purple-gradient SaaS dashboard, not stacked identical cards.

## Color

**Strategy:** Restrained (neutrals + one committed accent), the Operate-mode
default — this is a tool, not a marketing surface.

- **Accent (brass, `--primary`):** `hsl(38 85% 48%)` light / `hsl(40 90% 58%)`
  dark. Split-flap phosphor. Used deliberately: primary action, focus rings,
  the "live" status dot. Not scattered onto every hover state.
- **Paper (light mode):** cool-neutral `hsl(210 20% 97%)` background — a
  broadsheet page, not the cream/parchment default.
- **Board (dark mode & the status panel in both themes):** `hsl(222 18% 9%)`
  page / `hsl(222 20% 15%)` panel with a `border-white/10` edge — the panel
  must read as a distinct instrument, not blend into the page (this was a
  real defect caught in the dark-mode inspection pass and fixed by widening
  the panel/page lightness gap and adding the border).
- **Semantic:** `bullish` (`hsl(152 45% 42%)`) / `bearish` (`hsl(6 60% 52%)`)
  reserved for actual financial data semantics, never decorative.

## Type

- **Sans (`--font-sans`):** Instrument Sans — a workhorse face with enough
  character for Operate mode, not a generic system stack.
- **Mono (`--font-mono`):** IBM Plex Mono — used for measurement, not as a
  "technical" costume: the symbol input, status labels, dateline, and every
  tabular figure in the report (`.report-prose table`).
- Both self-hosted via `next/font/google` in `app/layout.tsx`.

## Components

- **Masthead:** wordmark + tagline + inline symbol input/Analyze form. No
  card wrapper, no kicker/eyebrow label.
- **Status board** (`AgentDashboard.tsx`): fixed dark panel, theme-invariant
  by design (a physical board doesn't repaint for ambient light). Two rows,
  one per tool, each a `FlapRow` that flips through standby → running → done.
  Real icons only (`lucide-react`: `Loader2`, `Check`, `TriangleAlert`) — no
  emoji or unicode glyphs standing in for icons.
- **Report panel:** hairline-bordered surface, small-caps mono section label
  + dateline as its masthead, broadsheet typography overrides
  (`.report-prose` in `globals.css`) laid over `@tailwindcss/typography`.
  Idle state is an authored empty state (mechanism explained), not a bare
  "no report yet" sentence; the pending state shows a compiling-ticker plus
  skeleton lines so the 30–90s local-inference wait reads as alive.

## Motion

One authored moment: `animate-flip-in` (`globals.css`) — a `rotateX`
split-flap transition on each status row's state change, exponential
ease-out. Everything else (spinner, pulse dot, skeleton pulse) is a plain
platform default kept deliberately quiet so the flip stays the signature.

## Theming

`darkMode: "media"` in `tailwind.config.ts` — there is no in-app theme
toggle, so dark mode follows `prefers-color-scheme` directly. (The prior
`class` strategy was dead code: nothing ever added a `.dark` class, so dark
mode never actually activated before this pass.)

## Provenance

Built and self-reviewed in-session (no image generation or the named
`impeccable-finish-reviewer`/`impeccable-documenter` subagents were available
in this environment) via `playwright-skill` screenshots at desktop/mobile ×
light/dark × idle/running, plus `detect.mjs` (clean, no findings). This file
substitutes for the shipped documenter pass.
