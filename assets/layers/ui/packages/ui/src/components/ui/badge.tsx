import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { cn } from "../../lib/utils";

/**
 * A compact status label.
 *
 * The status variants (`success`, `warning`, `info`, `destructive`) carry the literal
 * meaning of their token and are deliberately tinted rather than solid: a status badge
 * should not compete with the primary action beside it. Do not reach for `success` to
 * mean "fresh" or `destructive` to mean "important".
 */
export const badgeVariants = cva(
	"inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-md border px-2 py-0.5 font-medium text-xs transition-colors [&>svg]:pointer-events-none [&>svg]:size-3",
	{
		variants: {
			variant: {
				default: "border-transparent bg-primary text-primary-foreground",
				secondary: "border-transparent bg-secondary text-secondary-foreground",
				outline: "border-border text-foreground",
				destructive: "border-destructive/30 bg-destructive/10 text-destructive",
				success: "border-success/30 bg-success/10 text-success-foreground",
				warning: "border-warning/30 bg-warning/10 text-warning-foreground",
				info: "border-info/30 bg-info/10 text-info-foreground",
			},
		},
		defaultVariants: { variant: "default" },
	}
);

export type BadgeProps = React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps): React.ReactElement {
	return <span className={cn(badgeVariants({ variant }), className)} data-slot="badge" {...props} />;
}
