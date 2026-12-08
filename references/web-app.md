# Web app — TanStack Start + Vite + Nitro, React 19, Tailwind v4

Read this when the project needs a browser app. It covers `apps/web` and the
`packages/ui` component library it styles itself with — `--with ui` ships that package
already; build it by hand only when you are not using the layer. Generate the app with
the current TanStack Start generator (or by hand), then reshape it to this layout —
generators drift, the layout below is the part that matters.

## Contents

1. Folder layout
2. Routes: thin, guarded in `beforeLoad`
3. Data layer: one generated client, hooks per module
4. Where state lives (there is no store)
5. Runtime config vs build-time env
6. Forms and mutation errors
7. `packages/ui`
8. Styling
9. Testing
10. Guardrails to install on day one
11. Things generators leave behind

## 1. Folder layout

```
apps/web/
  AGENTS.md  CLAUDE.md        # app-level agent docs (CLAUDE.md is one line: "See @AGENTS.md")
  biome.jsonc  bunfig.toml  tsconfig.json  vite.config.ts  turbo.jsonc  Dockerfile
  e2e/                         # Playwright, one spec per page
  src/
    router.tsx                 # getRouter(): QueryClient + router + SSR-query integration
    server.ts                  # server entry (fetch handler, boot assertions)
    serve.ts                   # production boot: load secrets, THEN import the build output
    routeTree.gen.ts           # generated; excluded from biome, read-only in the editor
    _routes/                   # file routes — thin
    core/api/auth.api.ts       # the ONLY file in core/api: createServerFn auth helpers
    lib/                       # lazy singletons (api client, auth, runtime config, analytics)
    modules/{domain}/          # ALL domain code
    components/                # cross-module app primitives (error boundary, not-found, pager)
    styles/app.css             # Tailwind entry
    test/                      # jsdom preload, shared test helpers, repo-scanning guard tests
```

`vite.config.ts` sets `routesDirectory: "_routes"`, `routeToken: "_layout"` and
`routeFileIgnorePattern: "\\.test\\.(tsx?|jsx?)$"`. The underscore keeps `_routes`
sorted apart from code folders; the ignore pattern is what lets a route test sit
beside its route.

### A module

```
modules/{domain}/
  hooks.ts                 # ALL data hooks for the domain (queries + mutations)
  admin-hooks.ts           # only if an admin variant exists
  {domain}.schema.ts       # zod form schemas + z.infer types
  {domain}.search.ts       # URL-state parsers
  {domain}.pure.ts         # decision logic, no React, no I/O
  {domain}.copy.ts         # user-facing strings, when there are enough to matter
  components/              # {name}.card.tsx, {name}.dialog.tsx, {name}.form.tsx, {name}.columns.tsx …
  hooks/                   # UTILITY hooks only (use-active-x.ts) — never data hooks
  contexts/  utils/  sheets/
```

- One domain per module. Create a subfolder only when it has a file to hold.
- The component suffix names the role: `.card.tsx`, `.dialog.tsx`, `.form.tsx`,
  `.step.tsx`, `.columns.tsx`, `.badge.tsx`, `.field.tsx`, `.section.tsx`,
  `.context.tsx`. A reader can tell what a file is from the tree alone.
- No barrel `index.ts`. Import the file you mean.
- Tests sit beside their source.

## 2. Routes: thin, guarded in `beforeLoad`

A page route is `head` + `component: () => <XPage />` and nothing else; the page
component lives in the module. Guards and prefetching happen in `beforeLoad`, which
returns the data children read through route context. Do not use route `loader`s for
the same job — one mechanism, not two.

```tsx
// _routes/__root.tsx
export const Route = createRootRouteWithContext<RouterContext>()({
	beforeLoad: async () => {
		const [session, theme] = await Promise.all([getSession(), getTheme()]);
		return { session, theme };
	},
});

// _routes/_authed/_layout.tsx — the auth guard for everything beneath it
export const Route = createFileRoute("/_authed")({
	beforeLoad: async ({ context }) => {
		if (!context.session) throw redirect({ to: "/auth/login" });
		const workspaces = await context.queryClient.ensureQueryData(workspacesQueryOptions());
		return { user: context.session.user, workspaces };
	},
});
```

Rules that keep guards correct:

- A `beforeLoad` that performs a side effect (setting the active workspace) must
  skip it when `preload` is true — hover-preloading a link must not change state.
- When a guard wraps a fetch in `try/catch`, rethrow redirects:
  `if (isRedirect(error)) throw error;`. Decide deliberately whether the guard fails
  open or closed on a fetch error, and say which in a comment.
- Permission checks are pure predicates in `modules/*/utils/permissions.ts`, used by
  both the guard and the UI, so a button is never shown for a page that redirects.
- A scope switch remounts: `<Outlet key={workspace.id} />`. Stale component state
  from the previous scope is a class of bug this removes.
- Deep components read layout context with `getRouteApi("/_authed/$workspaceSlug")`
  wrapped in a module utility hook (`useActiveWorkspace()`), not by prop drilling.
- The login route is the reverse guard, and its `redirectTo` goes through a
  `safeRedirectTo` that only accepts same-origin paths.

Router defaults (`router.tsx`): `defaultPreload: "intent"`,
`defaultErrorComponent: DefaultCatchBoundary`, `defaultNotFoundComponent`, and the
`declare module "@tanstack/react-router" { interface Register { router: … } }`
registration that makes every `to`/`params` type-checked. Catch-all `$.tsx` routes
`throw notFound()`.

## 3. Data layer: one generated client, hooks per module

The backend publishes OpenAPI; the `api-client` layer generates types from it
(`openapi-typescript`) and exposes `createApiClient` from `@scope/api-client/client`
(`openapi-fetch`), `createApiQueryClient` from `@scope/api-client/query`
(`openapi-react-query`) and the `paths` type from `@scope/api-client/types`. Scaffold
that layer before the web app (`--add api-client`); its AGENTS.md has the regeneration
flow.

`src/lib/api/index.ts` holds the lazy singletons:

```ts
const ssrForwardingFetch = createIsomorphicFn()
	.client((input: Request) => fetch(input))
	.server(async (input: Request) => {
		const { getRequestHeader } = await import("@tanstack/react-start/server");
		const cookie = getRequestHeader("cookie");
		if (cookie) input.headers.set("cookie", cookie);
		return fetch(input);
	});

let _client: ApiClient | null = null;
export const getApiClient = () => {
	_client ??= createApiClient({ baseUrl: getRuntimeConfig().apiUrl, fetch: ssrForwardingFetch, credentials: "include" });
	return _client;
};

let _$api: ApiQueryClient | null = null;
export const get$Api = () => {
	_$api ??= createApiQueryClient(getApiClient());
	return _$api;
};
```

Singletons are lazy because module scope runs during prerender and in tests, where
the environment is not there yet.

`modules/{domain}/hooks.ts`:

```ts
const PROJECTS_PATH = "/api/v1/projects/" as const;
export type ProjectsPage = paths[typeof PROJECTS_PATH]["get"]["responses"]["200"]["content"]["application/json"];

export function projectsQueryOptions(params: ProjectListParams) {
	return get$Api().queryOptions("get", PROJECTS_PATH, { params: { query: params } });
}

export function useProjects(params: ProjectListParams) {
	return get$Api().useQuery("get", PROJECTS_PATH, { params: { query: params } }, { placeholderData: keepPreviousData });
}

export function useCreateProject() {
	const queryClient = useQueryClient();
	return get$Api().useMutation("post", PROJECTS_PATH, {
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["get", PROJECTS_PATH] }),
	});
}
```

- Query keys are the generated `[method, path, init]` tuples. Never hand-write a key:
  two modules hitting one endpoint then share one cache entry for free, and
  `["get", PATH]` is a prefix that invalidates every variant.
- Types come from `paths[...]`. Do not redeclare a response shape, and never cast a
  body `as never` — if the type is wrong, the backend's schema is wrong; fix it there
  and regenerate.
- Export a `…QueryOptions()` factory whenever a `beforeLoad` needs the same query.
- If a mutation changes data that route context also holds, follow the invalidation
  with `await router.invalidate()`.

## 4. Where state lives (there is no store)

No zustand, redux or jotai. Each kind of state has one home:

| State | Home |
|---|---|
| Server data | TanStack Query |
| Filters, page, sort, open drawer | URL search params (`nuqs` + `validateSearch`) |
| Session, active workspace, resolved layout data | Route context from `beforeLoad` |
| Per-browser preferences (theme, sidebar) | Cookies read in `beforeLoad`, so SSR paints correctly |
| State shared by one subtree | A React context inside the module |

URL parsers live in `{domain}.search.ts` and must fall back **inside `parse`**:
with `createStandardSchemaV1`, a parser that returns `null` becomes a validation
issue that throws the whole route, and `.withDefault` alone does not prevent it.

## 5. Runtime config vs build-time env

One image is promoted through every environment, and a build is not rebuilt per
environment. Anything `import.meta.env.VITE_*` is inlined at build time, so an
environment-specific value read that way ships the wrong environment's value —
this has pointed a staging browser at a production API. So:

- Environment-specific browser config is served at **runtime**: a server route
  (`_routes/runtime-config.ts`, `cache-control: no-store`) returns
  `window.__APP_RUNTIME_CONFIG__ = {…}` and `__root.tsx` loads it as a classic
  blocking `<script>` before any module runs.
- `lib/runtime-config.ts` owns a zod `RuntimeConfigSchema`, `getRuntimeConfig()`
  (reads the injected global; on the server, reads env), and escapes `<` when
  serialising. Required keys throw; optional integrations `safeParse` to `null`.
- Build-time inlining is allowed only for values identical in every environment
  (the app version).
- Server env is validated with zod at the lazy singleton's first use, not at import.
- `server.ts` asserts the critical config at boot, so a misconfigured deploy fails
  its health check instead of serving a broken page.

## 6. Forms and mutation errors

`react-hook-form` + `zodResolver`, schema in `{domain}.schema.ts`, fields from
`packages/ui`.

```tsx
const form = useForm<InviteValues>({ resolver: zodResolver(inviteSchema), defaultValues: { email: "" } });
const invite = useInviteMember();
const hydrated = useHydrated();

<form onSubmit={form.handleSubmit((values) => invite.mutate({ body: values }))}>
	<Field data-invalid={!!form.formState.errors.email}>
		<FieldLabel htmlFor="invite-email">Email</FieldLabel>
		<Input id="invite-email" type="email" aria-invalid={!!form.formState.errors.email} {...form.register("email")} />
		<FieldError errors={[form.formState.errors.email]} />
	</Field>
	<Button type="submit" disabled={!hydrated} loading={invite.isPending}>Send invite</Button>
	{invite.error ? <FieldError>{apiErrorMessage(invite.error, "Could not send the invite.")}</FieldError> : null}
</form>
```

- Disable submit until hydrated: an SSR'd form submitted before hydration does a
  native GET and loses the input.
- Two error surfaces, chosen by context: **inline** `FieldError` inside a form or
  dialog; a **toast** for fire-and-forget actions (row toggles, quick saves).
- Write `apiErrorMessage(error, fallback)` and `apiErrorCode(error)` **once**, in
  `lib/api/error-message.ts`, handling both the `{ error, message }` envelope and the
  validation `{ errors: [{ message }] }` shape. Left unowned, this helper gets
  re-implemented per module.
- A dialog resets on close: `form.reset()` and `mutation.reset()`.
- Server functions return `{ success: true } | { success: false; error }` rather
  than throwing.

## 7. `packages/ui`

The `ui` layer ships this package (components, tokens, the exports generator and its
contract tests). This is the shape to keep when you extend it, or to build by hand if
the layer is not installed.

```
packages/ui/
  src/components/ui/{name}.tsx    # one component per file
  src/hooks/  src/lib/utils.ts    # cn()
  src/styles/{index,base,tokens,theme}.css
  scripts/gen-exports.ts          # rewrites the exports map from the folder
```

- No build step: the package exports raw `.tsx` and the app's bundler compiles it.
- No barrel. The `exports` map has one subpath per component
  (`"./button": "./src/components/ui/button.tsx"`), **generated** by
  `scripts/gen-exports.ts` so it can never drift from the folder.
  `import { Button } from "@scope/ui/button"`.
- Every root element carries `data-slot="name"`; every class merge goes through
  `cn()`; variants use `cva`; primitives come from one headless library (Base UI).
- One icon library, imported by its suffixed names (`PlusIcon`).
- A component belongs here only if it knows nothing about routing or data. Links
  arrive as children or through a `render` prop: `<Button render={<Link to="/" />}>`.
- Vendored registry components are exempted from lint rules by a **scoped override**
  in the package's `biome.jsonc`, never edited to satisfy the linter and never
  exempted repo-wide.

```ts
// src/lib/utils.ts
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}
```

## 8. Styling

Tailwind v4, no `tailwind.config`. The app's `styles/app.css` is two lines:

```css
@import "@scope/ui/styles";
@source "../**/*.{ts,tsx}";
```

The UI package owns the system: `base.css` (`@import "tailwindcss"`, the
`@custom-variant dark (&:is(.dark *))` that binds `dark:` to a class rather than the
OS), `theme.css` (raw values under `:root, .light` and `.dark`), and `tokens.css`
(`@theme inline { --color-background: var(--background); … }` mapping semantic names
onto them). Components use semantic tokens (`bg-background`, `text-muted-foreground`,
`text-success-foreground`) and never a raw palette colour.

Theme is a cookie read in the root `beforeLoad`, so the server renders the right
class on `<html>` and there is no flash.

The app shell owns page padding; routes render bare content.

**Motion and interaction** follow the `ui-taste` skill the `ui` layer ships
(`.agents/skills/ui-taste/SKILL.md`, adapted from Emil Kowalski's
[Agents with taste](https://emilkowal.ski/ui/agents-with-taste)):

- Easing is chosen by what the element does, and durations come from one token set in `packages/ui`.
- Overlays animate in and out from their trigger (`[data-starting-style]` / `[data-ending-style]`, `--transform-origin`).
- Only `transform` and `opacity` animate, and buttons press to `scale(0.97)`.
- Theme switches suppress transitions for one frame.
- Layout shift stays at 0.

Load it before touching any animation, hover or press state, overlay or type styling.

## 9. Testing

- Runner: `bun test` (`bun:test`). `bunfig.toml` in the app:

  ```toml
  [test]
  preload = ["./src/test/jsdom-preload.ts"]
  root = "./src"     # keeps Playwright specs out of bun test
  ```

- The preload installs one JSDOM on `globalThis`, shims `requestAnimationFrame` and
  `matchMedia`, and disables animations.
- Most tests are of pure modules: `*.pure.ts`, `*.search.ts`, `*.schema.ts`,
  permission predicates. That is the point of extracting them.
- Hooks: `renderHook` inside a `QueryClientProvider`, with `mock.module("@/lib/api", …)`
  followed by a dynamic `await import("./hooks")`.
- Server routes: factor the handler body into a function (`healthResponse()`) and
  test that directly.
- `packages/ui` needs no DOM: assert on `renderToStaticMarkup` output.
- e2e: Playwright on its own ports, one spec per page, role-based storage states.

## 10. Guardrails to install on day one

- **Exhaustive registries.** Anything keyed by a union is a
  `Record<Union, …>`, so adding a member fails typecheck until every surface handles
  it: status → badge variant, step id → `{ icon, Editor }`, range → label.
- **Typed routes.** The `Register` declaration, plus `redirect({ to, params })`.
- **A repo-scanning layout test** (`src/test/*.test.ts`) for any convention the type
  system cannot see — e.g. "no route sets its own page padding". Include a
  vacuous-pass guard (`expect(routeFiles.length).toBeGreaterThan(N)`) so the test
  cannot go green by matching nothing.
- **A reserved-segment contract test** if the URL has a dynamic segment beside
  static ones (`/$workspaceSlug` next to `/settings`): static routes win, so a slug
  equal to a static segment is unreachable. The test reads the routes directory and
  asserts every static segment is in the reserved list the backend refuses.
- **Biome override for `_routes/**`** turning off `useFilenamingConvention` — route
  filenames contain `$` and `_` — scoped to that folder only.

## 11. Things generators leave behind

Delete on sight: generator metadata files, an empty `README.md`, a second test
runner nobody imports, duplicate `NotFound` components, and any doc describing a
data layer the code no longer uses. A stale doc is worse than none — agents follow it.
