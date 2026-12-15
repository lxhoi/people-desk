---
name: figma-design-checklist-review
description: Review and fix Figma screens against a design-system and feature checklist: DS components, tokens, naming, 1920x1080 frames, date format, states.
---

# Design checklist review for Figma screens

Use this skill when the user shares a DS or feature checklist, or asks whether screens follow DS, accessibility and hygiene rules.

For the peopleDesk project, read `WORKFLOW.md` at the repo root first and follow it after every change: keep Figma and the Next.js app in sync, commit and push to `main`, report in Vietnamese, and update these skills.

## 1. Read-only audit
Run one script that returns:
- Screen sizes. Target: 1920 wide, at least 1080 tall.
- Instance counts by main component, local versus library. This shows how much is hand-built.
- Spacing and radius values not bound to a variable.
- Generic or HTML-like layer names: Frame N, div, td, th, main, header, label.
- Dates not in dd/mm/yyyy, including mm/dd placeholders. Readable dates such as `Tue, 15 Dec 2026` may stay.
- Buttons under 24px.
- Frames without auto-layout, and children cropped by a clipping parent.
- Hand-built look-alikes of DS components: frames named `Button /`, `Menu`, `Menu item /`, `Field label /`, `status`, `Event /`, small boxes with a check icon, coloured note boxes. Search the DS for each before calling it local.
- Modals with only text that are not DS `Modal` Type=dialog, and danger buttons used as the main action of a confirm.
- Local component sets whose variants have collapsed widths, or that lack a Hover state.
- Avatars or logo marks that are not square, and the product name typed as text where the brand logo belongs.
- Screens not grouped by view filter (one section per filter, plus an Edge cases section).

## 2. Fixes you can do directly (reversible)
- **Frames.** Resize to width 1920. Set the app row `minHeight` to max(1080, current). Resize masks to the screen, recentre dialogs, and shift anchored menus by the width delta. Content fills the main column with 24–32px side padding; wide centred margins are for landing pages only.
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
- **Forms.** Swap `Field label / X` frames for DS `Form Item` (see the figma-app-screens-from-ds skill for the mapping), checkboxes for DS `Checkbox`, note boxes for `Alert`.
- **Dialogs.** Swap text-only modals to `Modal` Type=dialog; use a footer slot component when there are three actions.
- **Component sets.** Give variants a fixed width, lay the set out with auto-layout and 24px padding, and add `State=Hover`.
- **Canvas order.** Regroup screens into nested sections per view filter and a separate Edge cases section.
- **Calendar.** Re-lay absolutely positioned events into lanes after any column width change.

## 3. Ask before
- Adding new states, such as loading, error or permission variants, that the app does not have.
- Editing the shared DS library, for example adding a new component such as a day cell. Exception: when a reviewer asks for shared pieces (header, sidebar, logo) to go into the DS, add them there and tell the user the library needs publishing before other files can use them.
- Moving rejected designs to an Archive page, or writing a version or change log.

## 4. Verify and report
- Re-run the audit: 0 crops, 0 frames without auto-layout, 0 unbound spacing, contrast AA.
- Take screenshots of a list screen, a dialog and a calendar screen.
- Reply with what was fixed, with counts, then the open items as a short numbered list for the user to choose from.
- When the work came from review comments, report per comment (what changed, or why not), and list every component swapped.
- If the request covers areas owned by other threads, such as other flows, send them there.
