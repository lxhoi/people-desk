---
name: figma-design-checklist-review
description: Review and fix Figma screens against DS rules and the good-UI and good-flow checklists: DS components, tokens, states, hierarchy, AA, naming, 1920x1080 frames.
---

# Design checklist review for Figma screens

Use this skill when the user shares a DS or feature checklist, or asks whether screens follow DS, accessibility and hygiene rules.

For the peopleDesk project, read `WORKFLOW.md` at the repo root first and follow it after every change: keep Figma and the Next.js app in sync, commit and push to `main`, report in Vietnamese, and update these skills.

## Standing requirements (Hoi)

- Overview shows the current week across all projects accessible to the role. Omit period and project controls. Task and approval headers show the open count only. Keep overdue dates on individual rows.

- Use the peopleDesk icon alone at the top of navigation alongside search, notifications, settings and collapse. Keep the user account at the bottom without a workspace block.

- App headings use the shared H1–H5 scale of 20, 16, 14, 12 and 10 px. Keep metric values independent.

- Use white content surfaces, a subtly tinted sidebar and neutral selected navigation. Separate sections and rows with fine rules. Outline fields and secondary controls. Reserve accent fills for actions, status and data.
- Every colour, spacing, radius, size, shadow and layout width uses an existing DS token or variable. Replace hardcoded values with the nearest existing token. Never create a new colour.
- Use DS components (Modal, Form Item, Button, Tag, Alert, Checkbox...), never hand-built frames.
- Icons use icon colour tokens (`colorIcon`, `colorIconHover`, status colours), not text tokens.
- Each screen has one primary action and a clear information anchor.
- Spacing rhythm on the 4/8 scale, smaller within groups than between them.
- Every state has a screen: empty with CTA, loading skeleton matching the layout, error, long data, hover/focus/disabled, field error, undo after delete.
- WCAG AA contrast and targets of 24px or more.
- Save a Figma version (`save_file_version`) before editing a file.
- After any change, commit and push everything to `main` without asking again.

## Good UI screen criteria (score every screen)
1. **One main goal.** The user sees at once what the screen is for, and only one primary button stands out.
2. **Clear hierarchy.** The eye has a start point, usually the title or a key number, then follows an intended order. The most valuable information is the largest and boldest.
3. **Consistency.** The same role uses the same component, variant and DS token.
4. **Spacing rhythm.** Gaps inside a group are smaller than gaps between groups (4/8 scale), sections align to the grid, no meaningless empty space.
5. **All states.** Empty (guidance + CTA), loading (skeleton matching the real layout), error, with data, long or overflowing data, and hover/focus/disabled.
6. **Readable and accessible.** AA contrast, large enough text, big enough targets (24×24 or more), never colour alone to carry meaning.
7. **Low noise.** Fewer borders, no card inside card, emphasis only on what really needs attention.

## Good user flow criteria (score the whole flow)
1. **Starts from the user's goal**, not the data structure, and reaches it in the fewest steps.
2. **Always know where you are:** title, breadcrumb or stepper, and a visible next step.
3. **Feedback after every action:** saved, error or in progress is always shown.
4. **Prevent and recover from errors:** inline field validation, confirm before delete, undo, and leaving midway loses no data.
5. **An exit on every branch:** side paths, empty, error and no-permission states all tell the user what to do next.
6. **Consistent across screens:** the same action has the same position, label and button type.
7. **Less to remember:** sensible defaults, suggestions, and data carried from one step to the next.

## 1. Read-only audit
First save a Figma version. Then run one script that returns:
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
- Hardcoded colour, spacing, radius, size, shadow or width values; icons coloured with text tokens instead of `colorIcon`.
- More than one primary (solid) button on a screen, and screens with no clear title or key number as anchor.
- Missing state screens: empty with CTA, loading skeleton, error, long data, hover/focus/disabled, field error, undo.
- Card inside card and decorative borders that add noise.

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
- Score each screen against the 7 UI criteria and the flow against the 7 flow criteria: pass, fail and the fix for each fail.
- Reply with what was fixed, with counts, then the open items as a short numbered list for the user to choose from.
- When the work came from review comments, report per comment (what changed, or why not), and list every component swapped.
- If the request covers areas owned by other threads, such as other flows, send them there.
