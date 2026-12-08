---
name: ui-taste
description: Motion, interaction and typography rules for the web app and packages/ui. Load before changing any animation, transition, hover/press state, popover/dialog/menu/tooltip, drag interaction or type styling, and whenever asked to make the UI feel less janky, smoother or more polished, or to review an interaction.
---

# UI taste

Adapted from Emil Kowalski, "Agents with taste" (https://emilkowal.ski/ui/agents-with-taste).
Taste can be written down: every rule below says what to do and why, so it can be followed
literally. The bar is a calm, fast, precise product (Linear, Vercel). When in doubt, animate less.

## Motion

**Easing — pick by what the element does:**

1. Enters or leaves the screen (dialog, menu, popover, toast, drawer) → `ease-out`, e.g. `cubic-bezier(0.23, 1, 0.32, 1)`.
2. Moves or morphs while on screen (reorder, resize, layout change) → `ease-in-out`, e.g. `cubic-bezier(0.77, 0, 0.175, 1)`.
3. Hover colour or background change → `ease`.
4. Constant motion (spinner, shimmer, marquee) → `linear`.
5. Anything else → `ease-out`.

Never use `ease-in` for UI: it is slowest at the start, right when the user is watching for a response.

Define these once as CSS custom properties (`--ease-out`, `--ease-in-out`, `--dur-micro`,
`--dur-ui`, `--dur-modal`) in `packages/ui` and use them everywhere, so the whole app shares one feel.

**Duration:**

| Element | Duration |
|---|---|
| Micro-interaction (press, hover, toggle, checkbox) | 100–150ms |
| Tooltip, dropdown, popover, menu | 150–250ms |
| Modal, drawer, command palette | 200–300ms |

- App UI never exceeds 300ms. Marketing-page flourishes are the only exception.
- Exits are about 20% faster than entrances. The user already decided; don't make them wait.
- Bigger things move slower than small things, and longer travel takes longer.
- Frequent actions get little or no animation. Keyboard-driven actions (j/k selection, ⌘K open, list navigation) feel instant: never animate a keyboard selection highlight.

**Enter and exit:**

- Never animate from `scale(0)`: it makes things appear from nowhere. Enter from `scale(0.95)` (popover or menu: `0.96–0.98`) together with `opacity: 0`.
- Every overlay that animates in also animates out, and stays mounted until the exit finishes.
  - Base UI: style `[data-starting-style]` and `[data-ending-style]`.
  - Radix: style `data-[state=open]` and `data-[state=closed]`.
  - Never `{open && <Popup/>}` without an exit.
- Popovers, menus and tooltips scale from their trigger: `transform-origin: var(--transform-origin)` (Base UI) or `var(--radix-*-content-transform-origin)` (Radix), never a fixed `top` or `center`.
- Dialogs stay centred and scale from the centre. Centre them with `inset-x-0 mx-auto` rather than a translate that the keyframes also animate.
- Tooltips: delay the first one (~400ms). Once one is open, neighbouring tooltips open instantly with no animation.

**Press and hover:**

- Buttons and pressable cards: `active:scale-[0.97]` with `transition-transform` at ~100ms `ease-out`. Ship it as one utility (`.pressable`) instead of re-typing it.
- Hover flicker means you are animating the element whose bounds change. Animate a child instead, or animate only `background-color`, `color` or `opacity`.
- Never `transition-all`. List the properties you mean (`transition-colors`, `transition-[transform,opacity]`).
- Movement animates only `transform` and `opacity`. Never animate `width`, `height`, `top`, `left` or `margin`: they force layout and stutter. Progress bars use `scaleX`, and rings use `stroke-dashoffset`.
- `will-change: transform` only on elements that are moving right now (a dragged card, an open drawer). Never set it globally.
- Hit areas: at least 32px on dense desktop UI and 44px on touch. Grow the hit area with a pseudo-element, not the visual.

**Theme switching:** toggling dark/light must not tween every colour on the page.
Suppress transitions for one frame while the theme class or attribute flips, e.g.
`[data-theme-switching] * { transition: none !important }`.

**Reduced motion:** honour `prefers-reduced-motion: reduce`. Keep opacity fades, and drop transforms and long or looping animations.

**Drag and drop:**

- The lifted item scales up slightly (≈1.02) with a deeper shadow and `cursor: grabbing`.
- Siblings make room with a ~200ms `ease-in-out` transform.
- The drop settles into its slot in ~150ms `ease-out`, with no teleport and no snap-back.
- Only the dragged item re-renders on pointer move; memoise the rest.

**Loading → content:**

- Skeletons are the same size as the real content, so nothing jumps when data arrives.
- Value-dependent labels sit after static ones, or get reserved width.
- A right-aligned element that changes width moves its left edge, which counts as layout shift.
- Don't fade whole pages in on every navigation. Cached data renders immediately.
- Show a pending state only if navigation takes longer than ~150ms.

## Typography

- Long-form text (descriptions, comments, docs, changelogs) is capped at about 65ch.
- Numbers that update or sit in columns (counts, estimates, prices, percentages, timestamps in lists) use `tabular-nums`.
- Truncate with `text-overflow: ellipsis` (or the single `…` character), never three periods. Every truncated value gets a `title`.
- Uppercase micro-labels get positive tracking (`tracking-[0.08em]` or more). Tight uppercase looks cramped.
- Only links are underlined. Emphasis uses weight or colour; italics are for quotes and citations only.
- Font fallbacks use similar metrics (size-adjusted `system-ui`) so loading the web font causes no layout shift.

## Quick fixes

| Symptom | Fix |
|---|---|
| Buttons feel unresponsive | `scale(0.97)` on `:active` |
| Element appears from nowhere | start from `scale(0.95)` + `opacity: 0`, not `scale(0)` |
| Shaky or jittery animation | `will-change: transform` while it moves, and animate only transform/opacity |
| Hover flickers | animate the child, not the element whose bounds change |
| Popover grows from the wrong place | `transform-origin` from the trigger (`--transform-origin`) |
| Tooltips feel slow in sequence | skip the delay and animation after the first one |
| Small targets are hard to hit | pseudo-element hit area: 32px desktop, 44px touch |
| Something still feels off | a subtle blur (< 20px) during the transition can hide it |

## Process

1. **Critique first.** Before changing anything, list each violation in the existing interaction and name the rule it breaks.
2. **Fix, and record it.** Keep a before → after table (property, old value, new value).
3. **Verify in a real browser**, in light and dark, at desktop and phone widths. Measure layout shift with a `PerformanceObserver({ type: "layout-shift", buffered: true })`, and keep it at 0 for the interactions you touched.
