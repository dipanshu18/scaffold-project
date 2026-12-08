#!/usr/bin/env bun
/**
 * One brand source → every favicon and app icon.
 *
 *   bun run assets:icons                      # apps/web/public (the default)
 *   bun run assets:icons --out apps/api/public
 *   bun run assets:icons --out apps/mobile/assets/icons --sizes 192,512
 *
 * `assets/brand/logo.svg` is the single source of truth. Edit it, run this, commit the
 * emitted files — a hand-exported 32px favicon drifts from the mark the moment the logo
 * changes, and nobody notices until a browser tab looks wrong.
 *
 * Rasterisation is `sharp` (librsvg). It understands plain SVG including embedded
 * gradients; a source that bundles a raster <image> is the one case worth checking by
 * eye after the run.
 */
import pngToIco from "png-to-ico";
import sharp from "sharp";

/** Bun has no path module: a file URL resolves `..` and normalizes the separators. */
const ROOT = Bun.fileURLToPath(new URL("..", import.meta.url)).replace(/\/+$/, "");

function flag(name: string, fallback: string): string {
	const index = process.argv.indexOf(`--${name}`);
	const value = index === -1 ? undefined : process.argv[index + 1];
	return value && !value.startsWith("--") ? value : fallback;
}

/** A flag is either absolute or relative to the repo root. */
function fromRoot(path: string): string {
	return path.startsWith("/") ? path : `${ROOT}/${path}`;
}

const sourcePath = fromRoot(flag("source", "assets/brand/logo.svg"));
const outDir = fromRoot(flag("out", "apps/web/public"));
const sizes = flag("sizes", "16,32,180,192,512")
	.split(",")
	.map((size) => Number.parseInt(size.trim(), 10))
	.filter((size) => Number.isInteger(size) && size > 0);

if (sizes.length === 0) {
	console.error("✖ --sizes produced no valid pixel sizes (e.g. --sizes 16,32,180)");
	process.exit(1);
}

const svg = new Uint8Array(await Bun.file(sourcePath).arrayBuffer());
const png = (size: number): Promise<Buffer> => sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();

// Bun.write creates the parent directories on first write.
await Bun.write(`${outDir}/favicon.svg`, Bun.file(sourcePath));

// A single multi-resolution .ico browsers pick from; 16/32/48 is the conventional set.
const icoSizes = [16, 32, 48];
await Bun.write(`${outDir}/favicon.ico`, await pngToIco(await Promise.all(icoSizes.map(png))));

// Named files for the sizes that have a conventional name, plus a generic size-N.
const NAMES: Record<number, string> = {
	16: "favicon-16x16.png",
	32: "favicon-32x32.png",
	180: "apple-touch-icon.png",
	192: "icon-192.png",
	512: "icon-512.png",
};
for (const size of sizes) {
	const name = NAMES[size] ?? `icon-${size}.png`;
	await Bun.write(`${outDir}/${name}`, await png(size));
}

console.log(`✔ ${sizes.length + 2} icon files written to ${outDir} from ${sourcePath}`);
