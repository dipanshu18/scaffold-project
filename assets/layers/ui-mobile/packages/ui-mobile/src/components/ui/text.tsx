import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { Text as NativeText } from "react-native";
import { cn } from "../../lib/utils";

/**
 * Type is a token, not a number. Sizes and tones come from the package's theme so a
 * screen cannot invent a one-off colour, and `className` still wins for a local
 * exception.
 */
export const textVariants = cva("text-foreground", {
	variants: {
		size: {
			xs: "text-xs",
			sm: "text-sm",
			base: "text-base",
			lg: "text-lg",
			xl: "text-xl",
		},
		weight: {
			regular: "font-normal",
			medium: "font-medium",
			semibold: "font-semibold",
			bold: "font-bold",
		},
		tone: {
			default: "text-foreground",
			muted: "text-muted-foreground",
			danger: "text-danger",
		},
	},
	defaultVariants: { size: "base", weight: "regular", tone: "default" },
});

export type TextProps = React.ComponentProps<typeof NativeText> & VariantProps<typeof textVariants>;

export function Text({ className, size, weight, tone, ...props }: TextProps): React.ReactElement {
	return <NativeText className={cn(textVariants({ size, weight, tone }), className)} {...props} />;
}
