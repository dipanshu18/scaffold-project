import type React from "react";
import { cn } from "../../lib/utils";

/**
 * A placeholder shaped like the content that is about to arrive. Size it to the loaded
 * element (`h-4 w-32`, `size-8 rounded-full`) so swapping data in does not shift the
 * layout — a skeleton that jumps is worse than a spinner.
 */
export function Skeleton({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			aria-hidden="true"
			className={cn(
				"animate-skeleton rounded-sm [--skeleton-highlight:--alpha(var(--color-white)/64%)] [background:linear-gradient(120deg,transparent_40%,var(--skeleton-highlight),transparent_60%)_var(--color-muted)_0_0/200%_100%_fixed] dark:[--skeleton-highlight:--alpha(var(--color-white)/4%)]",
				className
			)}
			data-slot="skeleton"
			{...props}
		/>
	);
}
