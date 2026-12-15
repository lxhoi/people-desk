---
name: figma-design-checklist-review
description: Review and fix Figma screens against a design-system and feature checklist: DS components, tokens, naming, 1920x1080 frames, date format, states.
---

# Design checklist review for Figma screens

Use this skill when the user shares a DS or feature checklist, or asks whether screens follow DS, accessibility and hygiene rules.

## 1. Read-only audit
Run one script that returns:
- Screen sizes. Target: 1920 wide, at least 1080 tall.
- Instance counts by main component, local versus library. This shows how much is hand-built.
- Spacing and radius values not bound to a variable.
- Generic or HTML-like layer names: Frame N, div, td, th, main, header, label.
- Dates not in dd/mm/yyyy, including mm/dd placeholders. Readable dates such as `Tue, 15 Dec 2026` may stay.
- Buttons under 24px.
- Frames without auto-layout, and children cropped by a clipping parent.

## 2. Fixes you can do directly (reversible)
- **Frames.** Resize to width 1920. Set the app row `minHeight` to max(1080, current). Resize masks to the screen, recentre dialogs, and shift anchored menus by the width delta. Keep the app's max content width, for example `maxWidth 1440` on the content frame, centred, so tables and calendar columns are not stretched.
- **Dates.** Swap numeric mm/dd/yyyy to dd/mm/yyyy, including placeholders. Load the font before setting characters.
- **Names.**
  - `div` becomes `App shell`, `Main column`, `Overlay / Mask`, `Row / <first text>`, `Stack / <first text>` or `Divider`.
  - `td` becomes `Cell / <text>`, `th` becomes `Header cell / <text>`, `main` becomes `Content`, `header` becomes `Page header`, `label` becomes `Field label / <text>`.
  - Guard against empty names.
- **Spacing.** Bind leftover raw values to the nearest spacing token, for example marginXXS.
- **Components.** Replace hand-built buttons and toggles with DS instances:
  - Classify by fill variable: colorPrimary uses Button solid; colorBgContainer with a stroke uses Default Button outlined; no fill uses Default Button text; colorError uses Danger Button.
  - Copy the text into the `Text#` property, turn on `Icon Placement Start`, and copy the icon's `Icon#` value.
  - Insert at the same index and keep FILL width.
  - Set height FIXED at the main component's height, so every button gets the DS padding (middle 32px tall with 15px side padding, small 24px).
- **Tables.** Make all day columns FILL so they are equal width.
- **Calendar.** Re-lay absolutely positioned events into lanes after any column width change.

## 3. Ask before
- Adding new states, such as loading, error or permission variants, that the app does not have.
- Editing the shared DS library, for example adding a new component such as a day cell.
- Moving rejected designs to an Archive page, or writing a version or change log.

## 4. Verify and report
- Re-run the audit: 0 crops, 0 frames without auto-layout, 0 unbound spacing, contrast AA.
- Take screenshots of a list screen, a dialog and a calendar screen.
- Reply with what was fixed, with counts, then the open items as a short numbered list for the user to choose from.
- If the request covers areas owned by other threads, such as other flows, send them there.
