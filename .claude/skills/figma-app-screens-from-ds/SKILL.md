---
name: figma-app-screens-from-ds
description: Rebuild a web app's screens in Figma using only a design system's tokens, styles and components, with full auto-layout, matching the live app.
---

# Rebuild app screens in Figma from a design system

Use this skill when the user wants Figma screens that match a running app (for example Next.js) and are built only from a given DS library.

## Inputs to confirm
- The target Figma file and page or section (fileKey and node-id from the URL).
- The DS library file. Variables, styles and components are imported by key.
- Which tab or flow of the app to cover. Capture every state of it: empty, with data, dialogs, menus, popovers, and warnings.
- Never modify the app's code or config without asking.

## Steps
1. **Session.** Call `create_session` on the target file. Load the figma-use skill before the first `use_figma` call. Reuse the sessionId on every call.
2. **Capture the app.** Run the app locally. Use Playwright to screenshot each state and to extract the DOM: box, layout direction, gap, padding, colours, font and text. Read the source for layout limits such as `max-w-*`, table min widths and grid columns.
3. **Map to DS.**
   - Use `search_design_system` and import by key: colour variables (colorPrimary, colorText*, colorBg*, colorBorder*), spacing variables (padding*, margin*), radius variables and text styles.
   - Every fill, stroke, padding, gap and radius must be bound to a variable. Every text must use a text style. No raw hex values.
   - Icons: use the DS `Icon` component set, which has a Size variant and an `Icon#` INSTANCE_SWAP property. Map each app icon to an `Outlined/*` icon, for example lucide clock to clock-circle and lucide workflow to apartment. Use size 16 in navigation and 14 inline, keeping the old colour variable.
4. **Build with auto-layout everywhere.**
   - No frame may have `layoutMode NONE`. Overlays such as masks, dialogs, menus and toasts are the only children with ABSOLUTE positioning.
   - Frame: 1920 wide, height at least 1080 (minHeight on the app row). Taller content grows the frame; never crop it.
   - Apply the app's max content width, for example `maxWidth 1440` on the Content frame, with the parent's counter axis centred.
   - Use HUG for content and FILL for stretch. Avoid FIXED heights except for fixed elements such as hour rows and DS buttons.
   - Turn clip on only for frames that have a corner radius.
   - Use one shared Sidebar and one shared Header component across all screens.
5. **Use DS components, not hand-built ones.**
   - Buttons: primary filled uses `Button` with Variant=solid. Default buttons use `Default Button` with outlined or text. Danger buttons use `Danger Button`. Size is middle (32px) or small (24px). Use Icon Only=True for icon buttons.
   - Keep instance sizing FIXED at the main component height, or padding collapses.
   - Swap the nested Icon through its `Icon#` property.
   - Use `Segmented` for view toggles, and Input, Select, Checkbox, DatePicker and Modal where they exist.
6. **Overlays.** Size the mask to the screen. Centre dialogs on both axes, at least 32px from the top. Anchor menus and popovers to their trigger.
7. **Calendar or absolutely positioned items.** Whenever column width changes, recompute lanes: `w = (colW - 6 - (n-1)*4) / n` and `x = 3 + i*(w+4)`.
8. **Layout on the canvas.** Put screens in a section, in rows with a 200px gap, and name them `Feature / View / State`.

## Verification, before reporting
- Crop audit: no child extends outside a clipping parent.
- No frames without auto-layout.
- Every paint is bound to a variable and every text uses a style.
- Screenshot several screens with `get_screenshot` and compare them with the app.

## Gotchas
- When a variable is bound, the paint's `opacity` already carries the variable's alpha. Do not multiply it again.
- Instance sublayers cannot be renamed. Rename the main component instead.
- Text in a single-line event needs `textTruncation ENDING` and `maxLines 1`.
- A fill rule for wide rows must not touch centred navigation.
