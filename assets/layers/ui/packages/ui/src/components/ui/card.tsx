import type React from "react";
import { cn } from "../../lib/utils";

/**
 * A surface that groups related content.
 *
 * Compose it: `Card` › `CardHeader` (`CardTitle`, `CardDescription`, `CardAction`) ›
 * `CardContent` › `CardFooter`. The card owns the border and padding rhythm so a page
 * does not re-invent it per section; `CardAction` is the optional top-right slot, kept
 * on the same row as the title.
 */
export function Card({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			className={cn("flex flex-col gap-6 rounded-xl border bg-card py-6 text-card-foreground shadow-sm", className)}
			data-slot="card"
			{...props}
		/>
	);
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			className={cn(
				"grid auto-rows-min items-start gap-1.5 px-6 has-data-[slot=card-action]:grid-cols-[1fr_auto]",
				className
			)}
			data-slot="card-header"
			{...props}
		/>
	);
}

export function CardTitle({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return <div className={cn("font-semibold leading-none", className)} data-slot="card-title" {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<"p">): React.ReactElement {
	return <p className={cn("text-muted-foreground text-sm", className)} data-slot="card-description" {...props} />;
}

/** The top-right slot of a `CardHeader`, for a link or an icon button. */
export function CardAction({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)}
			data-slot="card-action"
			{...props}
		/>
	);
}

export function CardContent({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return <div className={cn("px-6", className)} data-slot="card-content" {...props} />;
}

export function CardFooter({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return <div className={cn("flex items-center px-6", className)} data-slot="card-footer" {...props} />;
}
