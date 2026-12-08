import { Button as BaseButton } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { cn } from "../../lib/utils";
import { Spinner } from "./spinner";

/**
 * The button's visual variants, exported so a non-button element that should look like
 * one (a router `Link`, an external `<a>`) can borrow them:
 *
 *   <Link className={buttonVariants({ variant: "outline" })} to="/new" />
 *
 * Prefer `<Button render={<Link to="/new" />} />` when the element can accept the
 * button's behaviour and aria attributes; use the class helper when it cannot.
 */
export const buttonVariants = cva(
	"inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium text-sm outline-none transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary/90",
				// `text-background` rather than `text-destructive-foreground`: the token set
				// pairs destructive with a darker red for text ON a tint, which is unreadable
				// on a solid fill. The theme background is white in light mode and near-black
				// in dark mode, so it stays legible on the red in both.
				destructive: "bg-destructive text-background hover:bg-destructive/90",
				outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
				secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
				ghost: "hover:bg-accent hover:text-accent-foreground",
				link: "text-primary underline-offset-4 hover:underline",
			},
			size: {
				default: "h-9 px-4 py-2 has-[>svg]:px-3",
				sm: "h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5",
				lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
				icon: "size-9",
			},
		},
		defaultVariants: { variant: "default", size: "default" },
	}
);

export type ButtonProps = Omit<React.ComponentProps<typeof BaseButton>, "className"> &
	VariantProps<typeof buttonVariants> & {
		className?: string;
		/** Show a spinner and refuse interaction while an action is in flight. */
		loading?: boolean;
	};

/**
 * The button, built on Base UI's `Button` so it keeps the primitive's keyboard and
 * focus behaviour.
 *
 * `render` is how a router link becomes a button without this package importing a
 * router: `<Button render={<Link to="/new" />} />`. Base UI needs to know the rendered
 * element is not a native button in that case, so `nativeButton` defaults to `false`
 * whenever `render` is supplied. A custom component that DOES render a `<button>` must
 * pass `nativeButton` explicitly.
 *
 * When `render` is used, the label belongs inside the rendered element — a `render`
 * element replaces `children`.
 */
export function Button({
	children,
	className,
	disabled,
	loading = false,
	nativeButton,
	render,
	size,
	variant,
	...props
}: ButtonProps): React.ReactElement {
	return (
		<BaseButton
			aria-busy={loading || undefined}
			className={cn(buttonVariants({ variant, size }), className)}
			data-loading={loading || undefined}
			data-slot="button"
			disabled={disabled || loading}
			nativeButton={nativeButton ?? (render ? false : undefined)}
			render={render}
			{...props}
		>
			{loading ? <Spinner /> : null}
			{children}
		</BaseButton>
	);
}
