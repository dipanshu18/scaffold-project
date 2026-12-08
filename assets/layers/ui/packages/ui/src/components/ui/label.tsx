import type React from "react";
import { cn } from "../../lib/utils";

export function Label({ className, ...props }: React.ComponentProps<"label">): React.ReactElement {
	return (
		<label
			className={cn(
				"flex select-none items-center gap-2 font-medium text-sm leading-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
				className
			)}
			data-slot="label"
			{...props}
		/>
	);
}
