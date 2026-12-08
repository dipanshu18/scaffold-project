import { SpinnerIcon } from "@phosphor-icons/react";
import type React from "react";
import { cn } from "../../lib/utils";

/** Pattern A — a styled wrapper: no primitive, no variants, just classes and a slot. */
export function Spinner({ className, ...props }: React.ComponentProps<typeof SpinnerIcon>): React.ReactElement {
	return (
		<SpinnerIcon
			aria-label="Loading"
			className={cn("size-4 animate-spin", className)}
			data-slot="spinner"
			role="status"
			{...props}
		/>
	);
}
