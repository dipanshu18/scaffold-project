import type React from "react";
import { Toaster as SonnerToaster, type ToasterProps, toast } from "sonner";
import { cn } from "../../lib/utils";

const toastClassNames = {
	toast:
		"group toast group-[.toaster]:border-border group-[.toaster]:bg-popover group-[.toaster]:text-popover-foreground group-[.toaster]:shadow-lg",
	description: "group-[.toast]:text-muted-foreground",
	actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
	cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
	closeButton: "group-[.toast]:bg-popover group-[.toast]:text-muted-foreground group-[.toast]:border-border",
};

/**
 * The app's toast surface, styled with the project's tokens.
 *
 * Render ONE per app, near the root. `theme` is left to the caller: this package cannot
 * see the theme cookie, so guessing would paint the wrong theme after a dark-mode load.
 *
 * `toast` is re-exported so a consumer only needs this one import:
 *   import { Toaster, toast } from "@__SCOPE__/ui/sonner";
 */
export function Toaster({ className, toastOptions, ...props }: ToasterProps): React.ReactElement {
	return (
		// Sonner owns the rendered root, so a thin wrapper carries the `data-slot` hook
		// without restyling its internals or changing its fixed positioning.
		<div data-slot="sonner">
			<SonnerToaster
				className={cn("toaster group", className)}
				toastOptions={{
					...toastOptions,
					classNames: { ...toastClassNames, ...toastOptions?.classNames },
				}}
				{...props}
			/>
		</div>
	);
}

export type { ExternalToast, ToasterProps } from "sonner";
export { toast };
