---
name: mobile-ui
description: Build or change React Native UI in the Expo app and its ui-mobile component package — screens, navigation frames, styling with uniwind tokens, buttons/forms, bottom sheets and accessibility. Use when adding a screen, restyling a native view, creating a component, or reviewing mobile UI consistency.
---

# Mobile UI

Read `references/mobile.md` first for the app architecture (routes, modules, offline
data). This skill is the UI layer: how a screen is shaped, styled and tested.

## The frame

Every route renders the kit's frame, never a raw `SafeAreaView`/`KeyboardAvoidingView`:

```tsx
<Screen>
  <ScreenHeader><Text size="lg" weight="semibold">Customers</Text></ScreenHeader>
  <ScreenContent>{/* ... */}</ScreenContent>
  <ScreenScroll>{/* long content */}</ScreenScroll>
</Screen>
```

If a screen needs a frame the kit does not have, add the part to
`packages/ui-mobile/src/components/ui/screen.tsx` rather than copying layout into the
screen. Padding and background drift per screen otherwise.

## Styling

- Utilities come from uniwind; the class names are the web package's Tailwind classes.
- Colours are **semantic tokens** (`bg-background`, `text-muted-foreground`,
  `bg-primary`, `border-border`) declared in `packages/ui-mobile/src/styles/theme.css`.
  A raw hex value in a component or screen is a bug.
- A component accepts `className` and merges it **last** with `cn()`; a screen can
  override spacing without forking.
- Dynamic styles that cannot be a class (an animated value, a measured height) use the
  `style` prop — and only those.
- Dark mode is a token remap. Do not branch on a colour scheme inside a component.

## Components

- One component per file, one subpath export (`@scope/ui-mobile/button`), no barrel.
  Add the file, run `bun run --filter @scope/ui-mobile gen-exports`, commit the map.
- The kit knows nothing about routing or data. A navigation action is an `onPress`
  callback (`<Button label="Edit" onPress={() => router.push(...)} />`), never an
  import of the router inside the kit.
- A loading button is also disabled; a destructive action asks first.
- If the app uses HeroUI Native, wrap its primitives in the package (the same way the
  web kit wraps Base UI) rather than importing the vendor component into screens.

## Bottom sheets

The house sheet is a plain gorhom sheet pinned at `index={-1}` — it stays MOUNTED
while closed, so its children mount once and keep state:

- split `{Name}BottomSheet` (scaffolding) from `{Name}BottomSheetBody` (hooks);
- every query in the body carries `enabled: isOpen && …`;
- reset body-local state explicitly on close — do not rely on unmount;
- never `{isOpen ? <Body/> : null}`; that unmounts hooks mid-session.

## Lists and images

- Use the platform list (`FlatList`/`FlashList`), not `ScrollView` + `map`, for
  anything unbounded. Give rows a stable `keyExtractor` id.
- Images get an explicit size and a placeholder; a remote image with no dimensions
  reflows the screen when it loads.
- Long text gets `numberOfLines` + an ellipsis, never a container that clips mid-glyph.

## Accessibility

- Every interactive element has `accessibilityRole`, a label (`accessibilityLabel` or
  visible text), and state (`accessibilityState={{ disabled, busy, selected }}`).
- Touch targets are at least 44×44; a small icon sits inside a larger `Pressable`.
- Do not rely on colour alone for an error: pair it with text and an icon.

## Testing

- Package shape is enforced by contract tests (`exports.contract.test.ts`,
  `conventions.contract.test.ts`) — they catch a missing export, a barrel, a raw
  style import.
- Render behaviour is tested in the app with the native testing setup; a component
  test that needs a native mock belongs there, not in the package.
- Add a test for extracted pure logic (`*.pure.ts`) — list slicing, label formatting,
  validation — with no renderer.

## Checklist

- [ ] screen uses `Screen.*`, not raw layout wrappers
- [ ] tokens only; no hex, no magic spacing
- [ ] `className` merged last; no direct clsx/tailwind-merge
- [ ] a new component: file, export, `gen-exports`, contract tests, AGENTS line
- [ ] loading implies disabled; errors say what to do
- [ ] labels and states on every control
- [ ] sheet stays mounted; queries gated on `isOpen`
- [ ] `bun run verify` green
