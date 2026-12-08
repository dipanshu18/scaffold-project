# Mobile UI (@__SCOPE__/ui-mobile)

The React Native component kit: a page frame, type, buttons, cards and a spinner, all
styled through uniwind Tailwind utilities and semantic tokens. One subpath export per
component, no barrel — the same shape as the web `ui` package.

## Commands

```bash
bun run --filter @__SCOPE__/ui-mobile test
bun run --filter @__SCOPE__/ui-mobile typecheck
bun run --filter @__SCOPE__/ui-mobile gen-exports   # after adding/removing a component
```

## Layout

```
src/
  components/ui/{name}.tsx   # one component module per file
  lib/utils.ts               # cn(): clsx + tailwind-merge
  styles/global.css          # tailwind + uniwind + @source
  styles/theme.css           # semantic tokens (@theme)
scripts/gen-exports.ts       # rewrites the exports map from the folder
scripts/exports.contract.test.ts
src/conventions.contract.test.ts
```

## Usage

```tsx
import { Screen, ScreenContent, ScreenHeader } from "@scope/ui-mobile/screen";
import { Text } from "@scope/ui-mobile/text";
import { Button } from "@scope/ui-mobile/button";
import "@scope/ui-mobile/styles.css"; // ONCE, in the root layout

<Screen>
  <ScreenHeader><Text size="lg" weight="semibold">Customers</Text></ScreenHeader>
  <ScreenContent>
    <Button label="Add customer" onPress={add} />
  </ScreenContent>
</Screen>;
```

The app must wire **uniwind** (Metro + Babel + the `uniwind-types.d.ts` reference) and
import the stylesheet once. Without that, `className` is an unknown prop and nothing is
styled — this package's tests cannot catch that, because the transform belongs to the
app.

## Rules

- **Semantic tokens, never raw colours.** Components use `bg-background`,
  `text-muted-foreground`, `bg-primary`; the tokens live in `styles/theme.css`, so a
  rebrand is one file. A `#f29627` in a component is a bug.
- **Every component accepts `className` and merges it last through `cn()`**, so a
  screen can adjust spacing without forking the component. Never import `clsx` or
  `tailwind-merge` directly.
- **Screens are the `Screen` parts.** Padding, background and scroll behaviour belong
  to the frame, not to each route. A route that needs a new frame shape adds a part
  here.
- **This package knows nothing about routing, data, or the web.** No router, no query
  client, no `react-dom`. Navigation arrives as an `onPress` callback.
- **One component per file; one subpath export each** (`@scope/ui-mobile/button`).
  The exports map is generated; the contract test fails when it drifts.
- **A button that is loading is also disabled.** Duplicate submissions are a data bug,
  not a UX preference.
- **Accessibility is the primitive's job, surfaced here**: `accessibilityRole`,
  `accessibilityState`, and a label on every indicator.
- **No environment reads and no side effects at import time.** This is a component
  package, not a composition root.

## Not wired

- **HeroUI Native and the pro component set** — add `heroui-native` when a screen needs
  its richer primitives; the subpath-export shape stays the same. Patterns:
  `references/mobile.md` §7.
- **Fonts** — the app registers its families and maps them in `@theme` (`--font-sans`).
- **Reanimated, gesture handler, bottom sheets** — app dependencies, not kit
  dependencies. Bottom sheets must stay MOUNTED while closed (see the mobile skill);
  a `{isOpen ? … : null}` render gate unmounts body state and hooks.
- **Snapshot/render tests** — the contract tests guard the package's shape. A screen
  is tested in the app, where the renderer and the native mocks exist.
