---
name: figma-wcag-contrast-fix
description: Audit Figma screens for WCAG 2.2 AA (text and icon contrast, target size) and fix failures using only design-system tokens.
---

# WCAG AA audit and fix in Figma with DS tokens

For the peopleDesk project, read `WORKFLOW.md` at the repo root first and follow it after every change: keep Figma and the Next.js app in sync, commit and push to `main`, report in Vietnamese, and update these skills.

Standing rules: fix only with existing DS tokens and never create a new colour; icons use icon tokens (`colorIcon`, status colours), not text tokens; save a Figma version before editing; after any change, commit and push everything to `main`.

## Audit (read-only first)
Run one `use_figma` script over the section.

1. **Text.** For each visible TEXT node:
   - Take the colour of `fills[0]` and its alpha, which is `paint.opacity` and already includes the variable's alpha.
   - Find the background by walking up the ancestors and collecting solid fills until one has alpha above 0.99. Blend them bottom-up over white. Translucent toasts and masks count.
   - Compute the WCAG relative-luminance contrast.
   - Thresholds: 4.5:1 for normal text, 3:1 for large text (24px or more, or 18.66px or more and bold).
2. **Icons (non-text, 1.4.11).** For DS Icon instances, take the first vector fill. The threshold is 3:1.
3. **Target size (2.5.8).** Every button must be at least 24×24.
4. **Not colour alone (1.4.1).** Status, errors and selection also need an icon, text or shape, not only a colour change.
5. Group failures as `fgVariable on bgVariable ratio`, with sample texts, so fixes can be made per token pair.

## Fix using only DS tokens
- Import candidate variables by key with `search_design_system`. Resolve their values by following aliases, and compute each candidate's ratio on the real background before binding it.
- Map that worked on an Ant Design based DS:

| Failing token or element | Replacement | Ratio |
|---|---|---|
| colorPrimaryText on colorPrimaryBg | colorPrimaryTextActive | 5.3 |
| colorTextTertiary (placeholders, out-of-month dates) | colorTextSecondary | |
| colorWarningTextActive (warning text) | palette gold/9 | 6.8 |
| colorWarning (warning icon) | gold/8 | |
| colorInfoTextActive on colorInfoBg | blue/7 | |
| colorErrorText on white | colorErrorTextActive | 4.62 |
| colorErrorText on colorErrorBg | red/7 | |
| White text on colorError (e.g. a Stop button) | Change the background to colorErrorActive | |
| green/7 (success tag text) on green/1 | green/8 | 6.2 |

- In the Next.js app the same fixes use the mirrored tokens in `globals.css`: `text-ds-primary-text-active` (never `text-ds-primary`/`text-ds-primary-text` for text), `text-ds-red-7` for error text, `text-ds-green-8` for success text, `text-ds-gold-9` for warning text, `text-ds-text-secondary` for tertiary/placeholder text. Add a palette step to `globals.css` only when it already exists in the DS `colors` collection.
- Known DS-level failures to report, not patch locally: sidebar group titles (colorTextTertiary, 3.35), selected menu item (Menu/itemSelectedColor on itemSelectedBg, 4.29), header search placeholder.

- Rebind with `figma.variables.setBoundVariableForPaint`. Also rebind sibling icons in the same row that used the same token.
- DS component instances, such as a Danger Button using colorError, can be fixed with fill or stroke overrides on the instance. Tell the user the DS component itself fails, so it can be fixed at the source.
- Small buttons: set `minHeight` and `minWidth` to 24, or use the DS small size.

## Verify and report
- Re-run the same audit until 0 text and 0 icon failures remain.
- Report counts before and after, and the token mapping.
- State what was not checked in Figma: focus order, keyboard access and labels.
