---
name: figma-app-screens-from-ds
description: Rebuild a web app's screens in Figma using only a design system's tokens, styles and components, with full auto-layout, matching the live app.
---

# Rebuild app screens in Figma from a design system

Use this skill when the user wants Figma screens that match a running app (for example Next.js) and are built only from a given DS library.

For the peopleDesk project, read `WORKFLOW.md` at the repo root first and follow it after every change: keep Figma and the Next.js app in sync, commit and push to `main`, report in Vietnamese, and update these skills.

## Standing requirements (Hoi)
- Every colour, spacing, radius, size, shadow and layout width uses an existing DS token or variable. Replace hardcoded values with the nearest existing token. Never create a new colour.
- Use DS components (Modal, Form Item, Button, Tag, Alert, Checkbox...), never hand-built frames.
- Icons use icon colour tokens (`colorIcon`, `colorIconHover`, status colours), not text tokens.
- Each screen has one primary action and a clear information anchor.
- Spacing rhythm on the 4/8 scale, smaller within groups than between them.
- Every state has a screen: empty with CTA, loading skeleton matching the layout, error, long data, hover/focus/disabled, field error, undo after delete.
- WCAG AA contrast and targets of 24px or more.
- Save a Figma version (`save_file_version`) before editing a file.
- After any change, commit and push everything to `main` without asking again.

Build every screen so it meets the 7 good-UI and 7 good-flow criteria in `WORKFLOW.md` (also listed in the figma-design-checklist-review skill).

## Inputs to confirm
- The target Figma file and page or section (fileKey and node-id from the URL).
- The DS library file. Variables, styles and components are imported by key.
- Which tab or flow of the app to cover. Capture every state of it: empty, with data, dialogs, menus, popovers, and warnings.
- Never modify the app's code or config without asking.

## Steps
1. **Session.** Call `create_session` on the target file, then `save_file_version` before any edit. Load the figma-use skill before the first `use_figma` call. Reuse the sessionId on every call.
2. **Capture the app.** Run the app locally. Use Playwright to screenshot each state and to extract the DOM: box, layout direction, gap, padding, colours, font and text. Read the source for layout limits such as `max-w-*`, table min widths and grid columns.
3. **Map to DS.**
   - Use `search_design_system` and import by key: colour variables (colorPrimary, colorText*, colorBg*, colorBorder*), spacing variables (padding*, margin*), radius variables and text styles.
   - Every fill, stroke, padding, gap and radius must be bound to a variable. Every text must use a text style. No raw hex values.
   - Icons: use the DS `Icon` component set, which has a Size variant and an `Icon#` INSTANCE_SWAP property. Map each app icon to an `Outlined/*` icon, for example lucide clock to clock-circle and lucide workflow to apartment. Use size 16 in navigation and 14 inline, keeping the old colour variable.
4. **Build with auto-layout everywhere.**
   - No frame may have `layoutMode NONE`. Overlays such as masks, dialogs, menus and toasts are the only children with ABSOLUTE positioning.
   - Frame: 1920 wide, height at least 1080 (minHeight on the app row). Taller content grows the frame; never crop it.
   - Content fills the main column (no centred max width); see step 11.
   - Use HUG for content and FILL for stretch. Avoid FIXED heights except for fixed elements such as hour rows and DS buttons.
   - Turn clip on only for frames that have a corner radius.
   - Use one shared Sidebar and one shared Header component across all screens.
5. **Use DS components, not hand-built ones.**
   - Never detach a DS component (Card, Card Content, anything). For custom content, set the slot variant (e.g. Card `.Card Content` Content Type=Slot, Size small for compact bars) and `swapComponent` the `.Slot [Swap Me]` instance to a local component on ❖ Local Components (content without outer padding, states combined as `State=Default/Empty/Loading/Error` variants). Set the swapped instance FILL/HUG. Verify that no frame has `detachedInfo`.
   - Page-header CTAs (the main action and any button beside it) are all Size=middle (32px, Base/Regular 14px) with a 16px icon at the start (`Outlined/plus` for create actions); never size large or a "+" typed in the label. The app uses `<Button>` at default size with a `size-ds-base` lucide icon.
   - Buttons: primary filled uses `Button` with Variant=solid. Default buttons use `Default Button` with outlined or text. Danger buttons use `Danger Button`. Size is middle (32px) or small (24px). Use Icon Only=True for icon buttons.
   - Keep instance sizing FIXED at the main component height, or padding collapses.
   - Swap the nested Icon through its `Icon#` property.
   - Use `Segmented` for view toggles, and Input, Select, Checkbox, DatePicker and Modal where they exist.
   - Before building anything by hand, search the DS for it. Hand-built frames named `Button /`, `Menu`, `Field label /`, `status`, an `input` box with a check icon, or a coloured note box are always a miss. Map them like this:

     | Hand-built | DS component |
     |---|---|
     | Label text + control (`Field label / X`) | `Form Item` (Type=Select, Text, Textarea, Date Picker...). Set the label with `Text#` on `Form Item Label`, copy the control's props, set `Placeholder=False` on filled values, hide `.Form Item Footer` |
     | A label on a group (weekdays, "Every") | `Form Item Label` (vertical or horizontal) |
     | Checkbox + text | `Checkbox` with `Show Label=True` and `Label#` |
     | Coloured info or warning box | `Alert` (Type=Info/Warning). Its Description text uses an unlicensed font, so use `Description=False` and put the whole message in `Message#` |
     | Row actions menu | `Dropdown Raw Menu`. Hide extra `.Dropdown Item`s; set `Danger=True` on the item first, then set the option text |
     | Toast | `Message` (Type=success...) |
     | `+` / value buttons in a table cell | `Default Button` Variant=text; empty cells use Icon Only with `Outlined/plus` |
     | Workspace logo or user photo | `Avatar` with its `.Avatar Content` swapped to `Content=image, Presets=default` and an image fill (Square=True, large for the workspace; round, default for the user). Never a stretched frame or initials text |

   - Only when the DS has nothing (for example a calendar event block or a day cell), make a local component with text properties and a Hover state.
   - Header and Sidebar are shared by every screen, so they live in the DS file (section `peopleDesk App shell` on the Layout page), not as local components. There is no separate top bar (layout as in Remote's Projects page): each screen's `Page header` is one row with the page title (Heading/2) on the left and, on the right, the page CTAs followed by the local `App shell / Header utilities` (notifications + avatar). The search input sits in the sidebar under the workspace. The app does the same: every page header ends with `<HeaderUtilities />` from `app-shell.tsx`, and pages without a title row get a fallback row with the tab name. New DS components only reach other files after someone publishes the library. The library is published: import them with `importComponentByKeyAsync` (Header `d9a4e44a5f53ae5a597da5c892f71faafe0f3ca8`, Sidebar `c13892023c1736a56610ff266cf32291189e763c`, logo `061958412a0714873dc876c796b3ef3c0d129e74`) and mark the screen's page with `Current=False, Current Sub=True` on `Menu item / <page>` (that variant has the `Menu/itemSelectedBg` background and `Menu/itemSelectedColor` text; `Current=True` alone is the horizontal-menu style with no background). Every other item stays `Current=False, Current Sub=False`. The sidebar follows the IA (CS-05 in the Tuần 2 Define file): `Overview`, then modules `Projects & time` (Projects, Time tracking), `Reports & invoices` (Personal report, Team report, Invoices), `Calendar & leave` (Leave requests), `Hiring & candidates` (Job postings, Hiring workflows, Email templates, Assessments), all open, sub-items with icons and indented along a guide line; a module with one page (`Calendar & leave`) shows as that page's own tab. Only pages the app has are listed. Also set `Current=True` on the module header of the screen's page. While the DS library cannot be published (Starter plan), Working Ground uses a local `App shell / Sidebar` and a local `App shell / Header utilities` on `❖ Local Components` that mirror the DS ones; swap back once the DS is published. The app's `NAV_MODULES` in `web/src/components/app-shell.tsx` must list the same modules, names and order. Menu items have no outer padding; `submenu-title` and the group titles both use `paddingSM` so they line up, and item height is `Menu/itemHeight`. Header bottom and sidebar right dividers use `colorBorder`; the main column fill is `colorBgLayout`, so the white header, sidebar and cards stand apart. Never use a colour outside the DS tokens. Sidebar uses FILL height, Header FILL width. Do not keep local copies.
   - Demo identity is fictional and shared with the app: company **Parton** (`Parton JSC`, logo `web/public/brand/peopledesk-mark.svg`) and user **Thảo Vy** (avatar `web/public/demo/avatar-user.jpg`, a photo Hoi supplied), defined once in `web/src/lib/demo-identity.ts`. Never use a real company or person's name; the only real image is the user photo Hoi chose. In Figma, put the same images (the logo rendered to PNG, the avatar photo as is) on the Avatar image fills.
6. **Modals.**
   - A modal whose body is only text (confirm, delete, warning) uses DS `Modal` Type=dialog (416px, icon + title + text, Cancel + primary). Delete is the primary solid button, not a danger button.
   - With three actions, set the dialog `.Footer` Content Type=Slot and swap the slot to a local footer: secondary on the left, Cancel (text button) and primary on the right, all hugging and on one row. Stacked full-width buttons are for mobile only.
   - Forms use `Modal` Type=modal. Keep the subtitle tight under the title (header padding-bottom 0, subtitle padding-top 0) and leave a bigger gap (8px more) before the first field, so the hierarchy reads.
7. **Overlays.** Size the mask to the screen. Centre dialogs on both axes, at least 32px from the top. Anchor menus and popovers to their trigger.
8. **Calendar or absolutely positioned items.** Whenever column width changes, recompute lanes: `w = (colW - 6 - (n-1)*4) / n` and `x = 3 + i*(w+4)`.
9. **Text.** Task names in rows, tables and calendar events use the `*/Strong` style of the same size. When restyling by layer name, skip anything inside an instance (the sidebar has `Link /` layers too).
10. **Layout on the canvas.** Put screens in a section, with one nested section per view filter (for example `1 · Day`, `2 · Week`, `3 · Calendar`) and a last section `Edge cases` for loading, error, warnings and prompts. Inside, rows of up to 6 screens with a 200px gap. Name screens `Feature / View / State`.
11. **Web app layout.** Content uses the full width of the main column with 24–32px side padding. Wide side margins and 120px padding are for landing pages only.

## Verification, before reporting
- Crop audit: no child extends outside a clipping parent.
- No frames without auto-layout.
- Every paint is bound to a variable and every text uses a style.
- Screenshot several screens with `get_screenshot` and compare them with the app.
- Component sets: every variant has a fixed width (a FILL child in a set collapses to a few pixels) and interactive ones have a Hover variant.

## Gotchas
- `setProperties({Content:"image"})` on a nested `.Avatar Content` can fail with "Unable to find a variant"; use `swapComponent` to the `Content=image, Presets=default` variant, then set the image fill. `figma.createImage(figma.base64Decode(png))` works; `createImageAsync` does not, and SVG bytes are not accepted.
- When a variable is bound, the paint's `opacity` already carries the variable's alpha. Do not multiply it again.
- Instance sublayers cannot be renamed. Rename the main component instead.
- Text in a single-line event needs `textTruncation ENDING` and `maxLines 1`.
- A fill rule for wide rows must not touch centred navigation.
- Setting a variant on a nested instance replaces its children, so look nodes up again after each `setProperties` call.
- `figma.com` asset URLs are blocked from the sandbox; use `enableBase64Response` or `node.screenshot()` to see screens.
- Every app value comes from DS tokens, never a raw number: spacing and sizes `--spacing-ds-*` (`ds-xxs` 4 … `ds-xxl` 48, `ds-control*` 16/24/32/40, e.g. `p-ds-sm`, `gap-ds-xs`, `h-ds-control`), radius `--radius-ds-*` (`rounded-ds-lg`), type `--text-ds-*` (`text-ds-base` = fontSize/lineHeight, `ds-h1`…`ds-h3` headings), shadow `--shadow-ds-*` (boxShadowTertiary/Secondary/Card). Round values the DS lacks to the nearest token (ties go up). `cn()` uses `extendTailwindMerge` with these names; add any new token there too, or tailwind-merge drops a font-size class next to a colour class.
- Layout widths also come from DS tokens, never px: dialogs use the DS `Modal` sizes (dialog 416, default 520, medium 728, large 1024; app `w-[min(var(--spacing-ds-modal-md),calc(100vw-var(--spacing-ds-xl)))]`), list/detail side columns `layout/sidebarWidth*` (180/256/360), page containers `screen*` (576/768/992), popovers `Notification/width` 384, `Menu/dropdownWidth` 160, small inputs `InputNumber/controlWidth` 90. Each is mirrored in `globals.css` as `--spacing-ds-*` with the DS name in a comment; pick the nearest. In Figma bind width/maxWidth/minHeight to the same variable, or set the dialog frame to the DS Modal size. A half-width field alone in a column goes in a 2-column row with a spacer, not a fixed width.
- Department/group toggles: DS `Default Button` (outlined, middle, Icon Placement Start with `Outlined/down`) followed by a DS `Tag` (filled, default) with the count; the app mirrors it with `<Button variant="secondary">` plus a `bg-ds-tag-default-bg` tag.
- Font weight: DS text styles are Regular (400) or Strong (`fontWeightStrong` = 700). Use `font-ds-strong` or `font-normal`; never `font-medium`/`font-semibold`/`font-bold`, `tracking-*` or `leading-*` (line height comes from the `text-ds-*` token). DS buttons use Regular text; large buttons (`size="lg"`) are 40px with `text-ds-lg`.
- Border widths: 1px is `lineWidth` (Tailwind `border`); 2px is `lineWidthBold`, written `border-(length:--ds-line-width-bold)`. In Figma bind `strokeWeight` (or each side) to `lineWidth`/`lineWidthBold`.
- Sizes in Figma: a FIXED width/height equal to a token is bound (24 `controlHeightSM`, 32 `controlHeight`, 48 `sizeXXL`); a FIXED size that only wraps content becomes HUG (heights of rows, footers, stage cards; widths of buttons, pills, tabs); form columns and stat tiles in a row become FILL. When a child becomes FILL inside a HUG parent, make the parent FILL too, or the text collapses and wraps. Layout widths follow the rule below.
- App colours come only from DS tokens: `web/src/app/globals.css` defines `--color-ds-*` (one per DS token, e.g. `ds-text-secondary` = colorTextSecondary), used as Tailwind classes (`text-ds-text`, `bg-ds-primary-bg`, `border-ds-border`) or `var(--color-ds-*)`. Never write a hex value in a component; pick the closest DS token by role (text, border, bg, status). Legacy aliases (`text-muted`, `border-line`, `bg-surface`, `text-accent*`, `bg-white`, `text-white`) are replaced by the direct `ds-*` names (`text-ds-text-secondary`, `border-ds-border`, `bg-ds-bg-container`, `text-ds-primary-text-active`, `text-ds-text-light-solid`). Masks use `bg-ds-bg-mask` (colorBgMask), not an opacity modifier.
- When the code changes to match, keep it in step: a small `ConfirmDialogContent` for text-only dialogs, regular-weight form labels, native checkboxes with the primary accent, and the logo from `web/public/brand/peopledesk-logo.svg`.
- A tab's screen set follows the Time tracking layout: sections `1 · <tab>` (main states and open menus), `2 · Dialogs`, `3 · Filters & saved views`, `4 · Edge cases`, frames 2120 apart. Menus are a cloned DS `Dropdown Raw Menu` placed ABSOLUTE under their trigger; dialog frames are fixed 1920x1080 (clip) with a DS `Modal` instance whose body slot is swapped to a local `<Area> / Modal body / <name>` component.
- Form errors: set the input's `Status` to `error` and the `.Form Item Footer` to `Extra=required`, then write the app's message into its text. Forms built by cloning a `Form Item` can come out with vertical FILL (1px tall): set each one to HUG.
- An icon that is not yet in the file (e.g. `Outlined/delete`) is found among the `Icon#…` swap property's `preferredValues`: import them by key in small batches until the name matches, then set the swap property.

## App shell and Overview, from the 2026-12-18 Figma review (app side)

- **Sidebar is one list of tabs with dropdowns.** One white column (`layout/sidebarWidthMD` 256): the company workspace (logo, name, Settings) and collapse toggle on top where the peopleDesk logo used to be, the menu, then the signed-in person (avatar, name, role; opens the account menu) and notifications pinned to the bottom (Hoi, 19 Dec 2026). The peopleDesk logo is no longer in the app shell. Page headers show `HeaderUtilities` (the menu button) only on small screens. The page header also has the AI assistant button (Sparkles) at its right end for every role. It opens the **AI assistant panel** (`web/src/components/assistant-panel.tsx`, `screenXS` 320 wide, left divider, `colorPrimaryBg` fading to white): conversation switcher, new, more and close on top, messages (own in a grey bubble, "Analyzing…" with a spinner, answer with a list and a link), input with a round send/stop button. From 1360px it sits beside the page and tucks the sidebar away below 1600px; on smaller screens it opens over the page. Answers are simulated from the sample data in `web/src/lib/assistant.ts`, limited to what the role can see. While the sidebar is collapsed only the logo and the expand button stay; search, notifications and the avatar are not repeated in the page header. A module with one visible page is a plain tab named after that page (Leave requests); a module with several is a dropdown (icon, name, chevron) over its pages, each with its icon, indented along a `colorBorder` guide line. The rule applies after role filtering. Dropdowns start open; closed ones are kept in `localStorage` (`peopledesk-sidebar-closed-modules`), and a closed dropdown carries the highlight of the current page inside it. Collapsing the sidebar frees its column while the workspace stays in place (`peopledesk-sidebar-collapsed`). In the app this is `DesktopSidebar`, `SidebarDropdown` and `navEntries` in `web/src/components/app-shell.tsx`.
- **Overview header** has no page title and no white bar: the greeting is the `h1` on the left, the filters on the right, on the layout background.
- **Overview order follows the role** (agreed with Hoi, 19 Dec 2026), most important first. Employee: things to do, hours, leave balance, time off & holidays, company feed. Manager: approvals, team today, team time off for 2 weeks, team and project hours, interviews, own tasks/hours/leave, company feed. Admin / HR shows company work only, six cards (Hoi, 19 Dec 2026): needs action (overdue leave and timesheets, no approver), team members with who is off today, company hours with the billable share, hiring (open positions, candidates by stage), invoices to issue, Company feed opening on Announcement. No personal cards, and no timesheets on time, new people or company time off cards. App: the role branches in `web/src/app/page.tsx`, cards in `web/src/components/overview/team-cards.tsx`, demo data in `web/src/lib/team-overview.ts`.
- **Overview fits the window** (Hoi, 19 Dec 2026): no page scroll from 1200x720 up (`fit` and `roomy` variants in `web/src/app/globals.css`); smaller windows scroll. Layout is the sidebar plus one grid of four equal columns; every card is a peer in aligned rows and there is no right-hand panel (Hoi removed it). Wide cards span 2 columns, KPIs 1. Rows that hold figure cards (Hours logged, Leave balance, team figures) are only as tall as their content, with no gap in the middle; the other rows share the height left. Placement per role is the `LAYOUTS` map in `web/src/app/page.tsx`. **Time off & holidays** (Employee, Manager) is a calendar heat map, `web/src/components/overview/time-off-card.tsx`: one low row per week, all seven columns equally wide. Anyone else off is one grey whatever the number (`colorFillSecondary`); your own day off is the lightest purple (`colorPrimaryBg`); today is `colorPrimaryBgHover` with a `colorPrimary` outline and a bold date, no underline; holidays are light green (`colorSuccessBg`, `colorSuccessBorder` outline, green/8 text); days with nobody off are white with a `colorBorderSecondary` outline. A day shows only photos: up to 3, slightly overlapped with a white ring, then a "+N" circle; hover or focus lists every photo, name and leave type. No separate list or legend; Request time off is an icon button in the card header. Any change is applied to all three roles and checked in each. Quick search sits in the sidebar right under the workspace. Long lists scroll inside their card. A layout change never adds or drops cards.
- **Filters** are light purple pill buttons (`colorPrimaryBg`, hover `colorPrimaryBgHover`, text `colorPrimaryTextActive`, `borderRadiusFull`) reading `Label: value ▾`, opening a DS dropdown menu; a × appears when the value is not the default. No card behind the filter row.
- **KPI cards**: uppercase `fontSizeSM` strong label in `colorTextSecondary`, value in Heading/1 strong, trend as arrow + % in `green/8` or `red/7` (not a tag) followed by "vs last week", and a small gray sparkline (`colorTextTertiary`) at the bottom.
- **Hours per day** is a smooth area/line chart by weekday: this week in `colorPrimary` with `colorPrimaryBg` fill, the week before dashed in `colorTextTertiary`, gridlines `colorBorderSecondary`, tooltip on hover/focus. Curves are clamped so they never dip below 0.
- **Card header actions** ("Open timesheet", "View report"…) are small buttons with a light gray fill (`colorFillTertiary` / `bg-ds-fill-tertiary`, hover `colorFillSecondary` / `bg-ds-fill-secondary`, text `colorText` / `text-ds-text`, `size="sm"`) so they look clickable without adding borders.
