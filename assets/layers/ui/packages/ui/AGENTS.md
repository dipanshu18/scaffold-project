# @__SCOPE__/ui

The web component library shared by every app in this repo. It ships raw `.tsx` (no
build step) and is styled with Tailwind v4 tokens defined in `src/styles`.

- **Primitives**: Base UI (`@base-ui/react`) — dialog, button, input. Do not add a
  second headless library.
- **Variants**: `class-variance-authority` (`cva`), never hand-written conditional class
  strings.
- **Icons**: `@phosphor-icons/react`, imported by the suffixed names (`PlusIcon`,
  `XIcon`). One icon set.
- **Tables**: `@tanstack/react-table` (v9) in `data-table`.
- **Toasts**: `sonner` in `sonner`.

## Commands

```bash
bun run --filter @__SCOPE__/ui gen-exports   # rewrite the exports map from the folder
bun run --filter @__SCOPE__/ui fmt
bun run --filter @__SCOPE__/ui lint
bun run --filter @__SCOPE__/ui check         # fails on warnings
bun run --filter @__SCOPE__/ui typecheck
bun run --filter @__SCOPE__/ui test
```

`gen-exports` must be run from the repo root after adding or removing a component. The
`scripts/exports.contract.test.ts` test fails the build when the committed map and the
folder disagree, so forgetting is loud.

## Layout

```
src/
  components/ui/{name}.tsx      # one component per file; the public subpaths
  components/ui/{name}.test.tsx # colocated where the component has real behaviour
  lib/utils.ts                  # cn()
  lib/field-context.ts          # the wiring Field hands to Input/Textarea
  lib/data-table.pure.ts        # pagination arithmetic, testable without React
  lib/*.test.ts                 # colocated pure tests
  styles/{index,base,tokens,theme}.css
  conventions.contract.test.ts  # the folder rules the type system cannot see
scripts/
  gen-exports.ts                # the exports generator (pure buildExports + CLI)
  exports.contract.test.ts      # the map IS the folder
```

The package has **no barrel**. Each component is its own subpath:

```tsx
import { Button } from "@__SCOPE__/ui/button";
import { Field, FieldError, FieldLabel } from "@__SCOPE__/ui/field";
import { DataTable } from "@__SCOPE__/ui/data-table";
import { Toaster, toast } from "@__SCOPE__/ui/sonner";
```

## Usage

### Buttons and links

`Button` wraps Base UI's button, so `render` is how a router link becomes a button
without this package importing a router:

```tsx
<Button render={<Link to="/projects" />}>Projects</Button>
<Button variant="outline" size="sm" onClick={save}>Save</Button>
<Button loading={mutation.isPending} type="submit">Create</Button>
```

`render` replaces `children`, so put the label in the rendered element. `nativeButton`
defaults to `false` when `render` is supplied (the common Link case); a custom component
that renders a real `<button>` must pass `nativeButton`.

When the element cannot take the button's behaviour, borrow the classes:

```tsx
<Link className={buttonVariants({ variant: "outline" })} to="/new">New</Link>
```

### Forms

`Field` generates the control id and wires the label, description and error:

```tsx
<Field label="Email" description="We never share it." errors={[form.formState.errors.email]}>
	<Input type="email" {...form.register("email")} />
</Field>
```

`Input` and `Textarea` call `useFieldControlProps`, so they receive the id,
`aria-describedby`, `aria-invalid`, `required` and `disabled` automatically. Any other
control can do the same. `errors` accepts strings or `{ message }` objects
(`react-hook-form`'s shape); blank entries are ignored.

For a layout a single control cannot express, compose `FieldLabel`, `FieldDescription`
and `FieldError` yourself — in that mode the caller owns the ids.

### Tables

```tsx
<DataTable
  columns={[
    { accessorKey: "name", header: "Name" },
    { accessorKey: "createdAt", header: "Created", cell: ({ getValue }) => formatDate(getValue()) },
  ]}
  data={projects}
  empty={<p>No projects match that filter.</p>}
  getRowId={(row) => row.id}
/>
```

`columns` is a typed `DataTableColumn<T>` (`ColumnDef` for the registered sorting and
pagination features). Sorting is per column and pagination is client-side; for server
pagination pass one page of `data` and set `pageSize` to its length. Empty rows render
the `Empty` state (or the `empty` prop). A cell that needs a link renders the app's own
link — the table never imports one.

### Dialogs

```tsx
<Dialog>
  <DialogTrigger render={<Button>Rename</Button>} />
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Rename project</DialogTitle>
      <DialogDescription>This changes the name everywhere.</DialogDescription>
    </DialogHeader>
    …
    <DialogFooter>
      <DialogClose render={<Button variant="outline">Cancel</Button>} />
      <Button type="submit">Save</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

Base UI keeps focus inside the dialog, closes on Escape/outside press and restores focus
to the trigger. `DialogContent` renders the close button unless `showCloseButton={false}`.

### Toasts

Render exactly one `<Toaster />` near the app root and call `toast`:

```tsx
<Toaster theme={theme} position="bottom-right" />
toast.success("Invite sent");
```

`theme` is the app's to call: this package cannot read the theme cookie, so it does not
guess. `toastOptions.classNames` are merged over the token-based defaults.

## Rules and why

- **No routing or data.** A component that imports a router, query client or the API SDK
  cannot be reused by the next app and couples the design system to one product. Links
  arrive through `render`, children, or `buttonVariants`. `conventions.contract.test.ts`
  fails the build on a forbidden import.
- **One subpath per component, generated.** `package.json` `exports` is written from the
  folder by `gen-exports.ts`; both that map and the folder are guarded by contract tests.
  Adding a component without regenerating makes it importable here but not from any app.
- **No barrel.** Import the file you mean (`@__SCOPE__/ui/button`, not
  `@__SCOPE__/ui`). A barrel hides which module owns a name and defeats tree-shaking.
- **Every root carries `data-slot`.** It is the stable hook for app-level styles and
  tests; a class name is an implementation detail that changes.
- **Every class merge goes through `cn()`.** `tailwind-merge` makes a caller's
  `className="px-2"` reliably beat a component's `px-3`; importing `clsx` or
  `tailwind-merge` directly in a component skips that.
- **Semantic tokens only.** Components use `bg-background`, `text-muted-foreground`,
  `border-success/30`, never `bg-zinc-100` or `text-green-600`: a raw palette colour is
  correct in one theme and wrong in the other, and it hides what the colour means.
- **Base UI is the primitive layer.** Focus traps, escape handling, aria relationships
  and `render` composition come from it; re-implementing them per component is how they
  drift. One headless library, one icon library.
- **The field wiring is one context.** `Field` owns ids and copy, controls opt in through
  `useFieldControlProps`; a control used bare is unchanged. This keeps `Input` simple and
  lets any future control join without new aria code.
- **Table logic is typed and generic.** `DataTableColumn<T>` and `DataTable<T>` carry the
  row type through accessors, cells and `getRowId`; no `any`, and the empty state is
  part of the component rather than copied into every page.
- **Tests need no DOM.** `packages/ui` runs under plain `bun test`; component tests use
  `renderToStaticMarkup`, and real logic (pagination arithmetic, field wiring) is
  extracted so it can be tested directly. Do not add jsdom or a second runner.

## Deliberately not wired

- **Theme selection.** The app reads a cookie in `beforeLoad` and puts `.dark` on
  `<html>`; the UI package only defines the tokens. `Toaster` takes `theme` as a prop.
- **Routing, query clients, auth, API clients.** Not imported, by rule.
- **An app shell, layout or page padding.** The app owns the chrome; routes render bare
  content.
- **A forms library.** `Field` accepts whatever `id`/`error` state the form library
  produces; it does not bundle `react-hook-form`.
- **Storybook, a build step, or a second test runner.** Raw source is the distribution.
- **A generated `index.ts`.** The exports map is the barrel replacement.

## Testing the exports contract

`scripts/exports.contract.test.ts` asserts three things: the committed map equals
`buildExports(componentFiles())`, every subpath points at a file that exists, and no test
or barrel is ever published. `src/conventions.contract.test.ts` asserts the folder rules
above. Both run in `bun run test` and therefore in CI.
