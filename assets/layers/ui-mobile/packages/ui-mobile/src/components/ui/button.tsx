import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { ActivityIndicator, Pressable, Text } from "react-native";
import { cn } from "../../lib/utils";

/**
 * The tappable control. `loading` and `disabled` both make it inert — a button that
 * still fires while its first request is in flight is how duplicate records happen.
 */
export const buttonVariants = cva("flex-row items-center justify-center gap-2 rounded-xl px-4", {
	variants: {
		variant: {
			primary: "bg-primary",
			secondary: "bg-muted",
			outline: "border border-border bg-transparent",
			ghost: "bg-transparent",
			danger: "bg-danger",
		},
		size: {
			sm: "h-9",
			md: "h-11",
			lg: "h-14",
		},
	},
	defaultVariants: { variant: "primary", size: "md" },
});

const labelVariants = cva("font-medium text-base", {
	variants: {
		variant: {
			primary: "text-primary-foreground",
			secondary: "text-foreground",
			outline: "text-foreground",
			ghost: "text-foreground",
			danger: "text-white",
		},
	},
	defaultVariants: { variant: "primary" },
});

export type ButtonProps = React.ComponentProps<typeof Pressable> &
	VariantProps<typeof buttonVariants> & {
		/** The visible label; a caller that needs richer content uses its own Pressable. */
		label: string;
		loading?: boolean;
	};

export function Button({
	className,
	variant,
	size,
	label,
	loading = false,
	disabled,
	...props
}: ButtonProps): React.ReactElement {
	const inactive = Boolean(disabled) || loading;
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityState={{ busy: loading, disabled: inactive }}
			className={cn(buttonVariants({ variant, size }), inactive && "opacity-50", className)}
			disabled={inactive}
			{...props}
		>
			{loading ? <ActivityIndicator /> : <Text className={labelVariants({ variant })}>{label}</Text>}
		</Pressable>
	);
}
