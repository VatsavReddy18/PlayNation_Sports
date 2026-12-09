---
name: "PLAYNATION Athletic"
description: "High-clarity multi-sport tournament and live-scoring design system balancing outdoor court energy with crisp editorial legibility."
---

## Overview

PLAYNATION Athletic is built for competitive players, tournament directors, and spectators tracking multi-sport events across pickleball, tennis, padel, badminton, and table tennis. The system pairs an energetic lime-and-forest athletic identity with disciplined, high-contrast light surfaces so brackets, schedules, and live scores scan effortlessly outdoors or under arena lighting. Dark athletic contrast bands anchor hero moments and live match scoreboards without sacrificing data clarity.

## Colors

The palette derives from deep court forest green (`#3B6E1C`) paired with electric court-lime (`#C8F169`) for high-priority calls to action and live match accents. Light surfaces use warm botanical off-white (`#F8FBEF`) to eliminate glare while maintaining crisp hierarchy across tonal container tiers.

- **Primary:** Deep forest green (`#235502`) anchors primary actions, active navigation states, and brand authority.
- **Court Lime Accent:** Electric lime (`#C8F169`) highlights live indicators, primary hero CTAs, and active tournament badges on dark or deep-forest surfaces.
- **Surface Hierarchy:** Warm botanical neutrals step outward from `#FFFFFF` (cards) to `#F8FBEF` (page ground) and `#EDEFE4` (secondary panels), avoiding heavy drop shadows.

```yaml
colors:
  lime-accent: "#C8F169"
  on-lime-accent: "#143800"
  primary-90: "#B7F391"
  success: "#1B6E2D"
  on-success: "#FFFFFF"
  warning: "#8C5000"
  on-warning: "#FFFFFF"
  light:
    primary: "#235502"
    on-primary: "#FFFFFF"
    primary-container: "#3B6E1C"
    on-primary-container: "#B3EF8D"
    secondary: "#4F6540"
    on-secondary: "#FFFFFF"
    secondary-container: "#D1EBBB"
    on-secondary-container: "#546B45"
    tertiary: "#7D2B5D"
    on-tertiary: "#FFFFFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    background: "#F8FBEF"
    on-background: "#191D16"
    surface: "#F8FBEF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F5EA"
    surface-container: "#EDEFE4"
    surface-container-high: "#E7E9DE"
    surface-container-highest: "#E1E4D9"
    on-surface: "#191D16"
    on-surface-variant: "#42493C"
    outline: "#6F7567"
    outline-variant: "#C2C9B8"
  dark:
    primary: "#9CD677"
    on-primary: "#143800"
    primary-container: "#3B6E1C"
    on-primary-container: "#B3EF8D"
    surface: "#11140E"
    surface-container-low: "#191D16"
    surface-container: "#1D211A"
    surface-container-high: "#282B24"
    on-surface: "#E1E4D9"
    on-surface-variant: "#C2C9B8"
    outline: "#8C9383"
    outline-variant: "#42493C"
```

## Typography

**Lexend** drives display headlines and tournament titles with wide, athletic proportions and effortless scanability. **Instrument Sans** handles all body copy, filters, and form labels with clean geometric clarity. **Red Hat Mono** is reserved for live match scores, DUPR/ELO ratings, seed numbers, and court timestamps using tabular numerals.

```yaml
typography:
  display-lg:
    fontFamily: "Lexend"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 54px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Lexend"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Lexend"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Lexend"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Lexend"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-sm:
    fontFamily: "Lexend"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Lexend"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-lg:
    fontFamily: "Red Hat Mono"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.25px
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop screens use a **Fixed-Max-Width 12-Column Grid** (`max-w-7xl`, 1280px target) with `24px` page margins and `24px` grid gutters. Mobile and tablet viewports collapse multi-column tournament and scoreboard grids into single-column stacks on a strict `4px` / `8px` spacing scale.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface layering** paired with **crisp 1px low-contrast outlines** (`outline-variant` `#C2C9B8`). Cards sit on `surface-container-lowest` (`#FFFFFF`) over the `surface` (`#F8FBEF`) ground, using subtle hover elevation rather than heavy drop shadows. Modals and dropdowns use a clean `1px` border and restrained ambient shadow so tables and bracket lines remain sharp.

## Shapes

Corners are crisp and athletic: `12px` (`md`) for tournament cards and panels, `8px` (`DEFAULT`) for buttons, inputs, and table rows, and `full` (`9999px`) for sport filter pills and status badges.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp and immediate, reflecting live court tempo. Hover states and filter transitions land in `120ms`, while modal sheets and bracket drawers enter smoothly in `220ms` with deceleration easing. Only `transform`, `opacity`, and color properties animate; no decorative looping animations are used except on active live-match indicators.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, credible, and athletic. Copy speaks like a seasoned tournament director: clear rules, exact entry fees, real dates, and zero marketing fluff.
- **Capitalisation:** Sentence case for headings, form labels, and buttons (`Register for Division`, `Host a Tournament`); uppercase with tracking only for compact status tags (`LIVE`, `OPEN`).
- **Terminology:** Use `Tournament` (not "Meetup"), `Division` (not "Category"), `Bracket` (not "Tree"), and `Match` (not "Game" at the fixture level).
- **Button labels:** Always name the outcome with a verb (`Register Team`, `Update Score`, `Publish Bracket`, `Filter Events`).
- **Numbers & dates:** All scores, entry fees (`$65`), ratings (`4.50`), and dates (`Sat, Apr 18 · 08:30 AM`) use tabular numerals (`tabular-nums`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
