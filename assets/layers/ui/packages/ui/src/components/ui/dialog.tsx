import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "@phosphor-icons/react";
import type React from "react";
import { cn } from "../../lib/utils";

/**
 * A modal dialog.
 *
 * Base UI owns the hard parts: focus is trapped while it is open, Escape and outside
 * presses close it, and focus returns to the trigger afterwards. These wrappers only add
 * classes and slots, so the primitive's behaviour is never re-implemented here.
 *
 * `Dialog` is the root and renders no element, so it has no `data-slot`; every part that
 * does render carries one.
 */
export const Dialog = DialogPrimitive.Root;

export function DialogTrigger({
	className,
	...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Trigger>, "className"> & {
	className?: string;
}): React.ReactElement {
	return <DialogPrimitive.Trigger className={cn("select-none", className)} data-slot="dialog-trigger" {...props} />;
}

export function DialogPortal({ ...props }: React.ComponentProps<typeof DialogPrimitive.Portal>): React.ReactElement {
	return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

export function DialogBackdrop({
	className,
	...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Backdrop>, "className"> & {
	className?: string;
}): React.ReactElement {
	return (
		<DialogPrimitive.Backdrop
			className={cn(
				"fixed inset-0 z-50 bg-background/80 backdrop-blur-sm transition-opacity data-[ending-style]:opacity-0 data-[starting-style]:opacity-0",
				className
			)}
			data-slot="dialog-backdrop"
			{...props}
		/>
	);
}

export type DialogContentProps = Omit<React.ComponentProps<typeof DialogPrimitive.Popup>, "className"> & {
	className?: string;
	/** Render the top-right close button. Set `false` when the dialog has its own. */
	showCloseButton?: boolean;
};

export function DialogContent({
	children,
	className,
	showCloseButton = true,
	...props
}: DialogContentProps): React.ReactElement {
	return (
		<DialogPrimitive.Portal data-slot="dialog-portal">
			<DialogBackdrop />
			<DialogPrimitive.Popup
				className={cn(
					"fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border bg-popover p-6 text-popover-foreground shadow-lg transition-all data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
					className
				)}
				data-slot="dialog-content"
				{...props}
			>
				{children}
				{showCloseButton ? (
					<DialogPrimitive.Close
						className="absolute top-4 right-4 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none"
						data-slot="dialog-close"
					>
						<XIcon aria-hidden="true" className="size-4" />
						<span className="sr-only">Close</span>
					</DialogPrimitive.Close>
				) : null}
			</DialogPrimitive.Popup>
		</DialogPrimitive.Portal>
	);
}

export function DialogHeader({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return <div className={cn("flex flex-col gap-1.5 pr-8 text-left", className)} data-slot="dialog-header" {...props} />;
}

export function DialogFooter({ className, ...props }: React.ComponentProps<"div">): React.ReactElement {
	return (
		<div
			className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
			data-slot="dialog-footer"
			{...props}
		/>
	);
}

export function DialogTitle({
	className,
	...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Title>, "className"> & { className?: string }): React.ReactElement {
	return (
		<DialogPrimitive.Title
			className={cn("font-semibold text-lg leading-none", className)}
			data-slot="dialog-title"
			{...props}
		/>
	);
}

export function DialogDescription({
	className,
	...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Description>, "className"> & {
	className?: string;
}): React.ReactElement {
	return (
		<DialogPrimitive.Description
			className={cn("text-muted-foreground text-sm", className)}
			data-slot="dialog-description"
			{...props}
		/>
	);
}

export function DialogClose({
	className,
	...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Close>, "className"> & { className?: string }): React.ReactElement {
	return <DialogPrimitive.Close className={cn("select-none", className)} data-slot="dialog-close" {...props} />;
}
