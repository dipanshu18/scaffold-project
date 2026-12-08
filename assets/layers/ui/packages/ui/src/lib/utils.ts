import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * The one way classes are combined in this repo: conditional classes via `clsx`, then
 * conflicting Tailwind utilities resolved by `tailwind-merge`, so a caller's
 * `className="px-2"` reliably beats a component's `px-3` instead of both landing in the
 * markup and stylesheet order picking a winner.
 *
 * tailwind-merge only knows Tailwind's own scales. If you add a custom utility in
 * `styles/tokens.css` that competes with a built-in group (a `rounded-card` radius, say),
 * switch to `extendTailwindMerge` and register it, or overrides of it stop being
 * deterministic.
 */
export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}
