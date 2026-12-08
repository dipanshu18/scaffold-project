---
name: brand-assets
description: Produce favicons, apple-touch icons, PWA icons and app icons from one SVG brand mark. Use when adding a favicon, an app icon, a PWA manifest icon set, or when the logo changes and every surface must follow.
---

# Brand assets

One source, one command. Never hand-export an icon: a 32px favicon that was drawn once
drifts from the mark the next time the logo changes, and nobody notices until a browser
tab looks wrong.

## Workflow

1. Replace `assets/brand/logo.svg` (or point `--source` at a new file). Keep it:
   - square, with the mark inside the centre 80% — an app icon is masked to a circle or
     squircle on several platforms, and the safe zone is what survives;
   - readable at 16px: one strong shape, no hairlines, no text;
   - self-contained (no external fonts or network references).
2. Run:

   ```bash
   bun run assets:icons                         # apps/web/public
   bun run assets:icons --out apps/api/public   # another surface
   bun run assets:icons --out apps/mobile/assets/icons --sizes 192,512
   ```

3. Look at the 16px and 32px output. If the mark disappeared, simplify the SVG rather
   than patching the raster.
4. Commit the source SVG and the emitted files together.

## What the script emits

| File | Size | Used by |
| --- | --- | --- |
| `favicon.svg` | vector | modern browsers |
| `favicon.ico` | 16/32/48 multi-resolution | browsers, bookmarks, older Windows |
| `favicon-16x16.png`, `favicon-32x32.png` | 16, 32 | HTML `<link>` tags |
| `apple-touch-icon.png` | 180 | iOS home screen (opaque background, no transparency) |
| `icon-192.png`, `icon-512.png` | 192, 512 | web app manifest (`512` also `maskable`) |

## Rules

- **The source is the SVG.** PNG/JPG masters are a second source of truth by definition.
- **Transparency is a bug on touch icons.** Give the SVG a background shape; iOS fills
  transparency with black.
- **Do not ship a manifest that points at files you did not emit.** `icon-512.png` is
  the one a PWA install actually uses.
- **An app icon is not a favicon.** Mobile/desktop stores need the platform's own
  export (1024×1024, no alpha, no rounded corners baked in); the same SVG is the input,
  the store tooling is the output step.
