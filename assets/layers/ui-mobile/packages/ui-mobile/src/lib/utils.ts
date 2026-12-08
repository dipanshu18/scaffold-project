import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * The one way classes are combined in this package: conditional classes via `clsx`,
 * then conflicting Tailwind utilities resolved by `tailwind-merge`, so a caller's
 * `className="px-2"` reliably beats a component's `px-4`.
 *
 * uniwind compiles these class names into React Native styles at build time, so the
 * app's Metro/Babel setup must include uniwind — otherwise `className` is just an
 * unknown prop and nothing is styled.
 */
export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}
