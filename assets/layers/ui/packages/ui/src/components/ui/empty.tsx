import type React from "react";
import { cn } from "../../lib/utils";

/**
 * An empty state: what is missing, why, and what to do about it.
 *
 * Compose it from the parts — `Empty` › `EmptyHeader` › (`EmptyMedia`, `EmptyTitle`,
 * `EmptyDescription`) › `EmptyContent` for the action. An app usually needs TWO per list:
 * "nothing here yet" (offer to create the first one) and "nothing matches" (offer to clear
 * the filter). They are different situations with different remedies; showing the first
 * when the user merely mistyped a filter invites them to create a duplicate.
 */
export function Empty({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			className={cn(
				"flex min-w-0 flex-1 flex-col items-center justify-center gap-6 text-balance rounded-lg border border-dashed px-6 py-12 text-center md:py-16",
				className
			)}
			data-slot="empty"
			{...props}
		/>
	);
}

export function EmptyHeader({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			className={cn("flex max-w-sm flex-col items-center gap-2 text-center", className)}
			data-slot="empty-header"
			{...props}
		/>
	);
}

/** An icon in a small framed tile above the title. */
export function EmptyMedia({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			className={cn(
				"mb-2 flex size-10 shrink-0 items-center justify-center rounded-md border bg-card text-foreground [&_svg:not([class*='size-'])]:size-5",
				className
			)}
			data-slot="empty-media"
			{...props}
		/>
	);
}

export function EmptyTitle({ className, ...props }: React.ComponentProps<"h2">): React.ReactElement {
	return <h2 className={cn("font-semibold text-lg", className)} data-slot="empty-title" {...props} />;
}

export function EmptyDescription({ className, ...props }: React.ComponentProps<"p">): React.ReactElement {
	return <p className={cn("text-muted-foreground text-sm", className)} data-slot="empty-description" {...props} />;
}

export function EmptyContent({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			className={cn("flex w-full min-w-0 max-w-sm flex-col items-center gap-3 text-sm", className)}
			data-slot="empty-content"
			{...props}
		/>
	);
}
