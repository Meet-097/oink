---
name: Mink
description: Calibrated multi-device input, topology, audio, and clipboard workbench (based on Oink).
colors:
  light-bg: "#EEF2F7"
  light-surface: "#F6F8FB"
  light-well: "#EAEEF5"
  light-well-2: "#DFE6F1"
  light-card: "#FFFFFF"
  light-line: "rgb(15 23 42 / .08)"
  light-line-2: "rgb(15 23 42 / .15)"
  light-hover: "rgb(15 23 42 / .045)"
  light-fill: "rgb(15 23 42 / .06)"
  light-fill-hover: "rgb(15 23 42 / .1)"
  light-text: "#0F172A"
  light-text-muted: "#475569"
  light-text-subtle: "#64748B"
  light-scrollbar: "rgb(15 23 42 / .2)"
  light-scrollbar-hover: "rgb(15 23 42 / .36)"
  light-shadow-stage: "rgb(15 23 42 / .04)"
  light-shadow-float: "rgb(15 23 42 / .14)"
  light-shadow-tile: "rgb(15 23 42 / .18)"
  light-shadow-card: "rgb(15 23 42 / .1)"
  light-shadow-soft: "rgb(15 23 42 / .06)"
  dark-bg: "#090C11"
  dark-surface: "#11151D"
  dark-well: "#0B0E14"
  dark-well-2: "#1A212E"
  dark-well-hi: "#19202B"
  dark-card: "#161B25"
  dark-raised: "#1B212D"
  dark-pop: "#1A202B"
  dark-line: "rgb(255 255 255 / .08)"
  dark-line-2: "rgb(255 255 255 / .15)"
  dark-hover: "rgb(255 255 255 / .06)"
  dark-fill: "rgb(255 255 255 / .08)"
  dark-fill-hover: "rgb(255 255 255 / .13)"
  dark-text: "#F1F5F9"
  dark-text-muted: "#94A3B8"
  dark-text-subtle: "#64748B"
  dark-scrollbar: "rgb(255 255 255 / .22)"
  dark-scrollbar-hover: "rgb(255 255 255 / .38)"
  dark-shadow-stage: "rgb(0 0 0 / .28)"
  dark-shadow-float: "rgb(0 0 0 / .45)"
  dark-shadow-tile: "rgb(0 0 0 / .5)"
  dark-shadow-soft: "rgb(0 0 0 / .35)"
typography:
  ui:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', 'PingFang SC', 'Microsoft YaHei UI', -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.3
  mono:
    fontFamily: "'Cascadia Mono', 'SFMono-Regular', ui-monospace, Consolas, monospace"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.2
    fontFeature: "'tnum' on"
rounded:
  sm: "6px"
  card: "12px"
  pill: "9999px"
components:
  device-card:
    backgroundColor: "{colors.light-card}"
    textColor: "{colors.light-text}"
    rounded: "{rounded.card}"
    padding: "10px 12px 10px 10px"
  latency-badge:
    backgroundColor: "{colors.light-well}"
    textColor: "{colors.light-text-muted}"
    rounded: "6px"
    padding: "3px 6px"
---

## Overview

Mink (based on Oink) uses a precision architectural studio aesthetic across both Light (cool-porcelain) and Dark (deep obsidian-slate) modes. Every visual surface prioritizes instantaneous state legibility—active pointer ownership, peer latency telemetry (`ms`), per-device capability badges, and spatial monitor alignment—without decorative chrome.

## Colors

- **Light palette**: Cool porcelain workbench chrome (`#F6F8FB`) over an architectural stage well (`#EAEEF5`) with pure white active cards (`#FFFFFF`), slate ink hierarchy (`#0F172A` / `#475569` / `#64748B`), and hairline `rgb(15 23 42 / 0.08)` borders.
- **Dark palette**: Deep obsidian-slate chrome (`#11151D`) over an `#0B0E14` dot-grid canvas with elevated `#161B25` cards, `#F1F5F9` primary ink, and `rgb(255 255 255 / 0.08)` hairlines.
- **Accents**: Preserves user-selectable accent tokens (`pink` default `#FF6B8E`, `orange`, `amber`, `blue`, `violet`) applied through `--ok-accent`, `.brand-bridge`, selection rings, and active capability icons.

## Typography

- Primary UI stack prioritizes Windows 11/10 native clarity (`Segoe UI Variable Text`, `Segoe UI`, `PingFang SC`, `Microsoft YaHei UI`) while telemetry readouts (`ms`, coordinates, build/version numbers, ports) enforce `--ok-font-mono` with `font-variant-numeric: tabular-nums`.

## Layout

- Collapsible sidebar (`272px` expanded / `60px` compact) pairs cleanly with a full-bleed arrangement canvas (`.disp__canvas`) textured with a subtle `20px` coordinate dot matrix and a top-right floating `.canvas-tools` toolbar capsule.

## Elevation & Depth

- Subtle hairline insets (`inset 0 0 0 1px var(--ok-line)`) and directional soft shadows (`0 8px 20px -6px rgb(...)`) separate active device cards, monitor label capsules, and canvas controls from the recessed dot-grid stage.

## Shapes

- Preserves `oink-ui`'s corner-shape contract (`corner-shape` paired immediately with `--ok-shape` across all stylesheets) and `full` pill radius on canvas tools, status badges, and version capsules.

## Components

- **Brand Mark**: Bespoke twin-wing `"M"` geometric emblem with central `--ok-accent` cursor bridge across app icons, titlebar lockup, onboarding welcome animation, installer dialogs, and About studio backdrop.
- **Device Cards**: Compact metadata line, tabular latency pill (`.dev-conn__ms`), and crisp accent-ring selection state without heavy side borders.

## Do's and Don'ts

- **Do** pair every `corner-shape` rule with `--ok-shape` in CSS files under `apps/oink/src`.
- **Do** preserve `OinkInput`, `Oink Microphone`, and `Based on Oink · © 2026 Hachiwii` compatibility/attribution anchors.
- **Don't** introduce colored left/right borders > 1px or decorative backdrop-blur panels on cards.
