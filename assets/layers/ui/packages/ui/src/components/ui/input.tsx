import { Input as BaseInput } from "@base-ui/react/input";
import type React from "react";
import { useFieldControlProps } from "../../lib/field-context";
import { cn } from "../../lib/utils";

/**
 * A one-line text control.
 *
 * Base UI's `Input` is the primitive because it participates in Base UI forms and
 * supports the `render` prop. Inside a `Field`, `useFieldControlProps` fills the id and
 * the aria wiring; used bare, the same component renders a plain input.
 */
export type InputProps = Omit<React.ComponentProps<typeof BaseInput>, "className"> & {
	className?: string;
};

export function Input({ className, ...props }: InputProps): React.ReactElement {
	const controlProps = useFieldControlProps(props);

	return (
		<BaseInput
			className={cn(
				"flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs outline-none transition-[color,box-shadow] selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:font-medium file:text-foreground file:text-sm placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30",
				"focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
				"aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
				className
			)}
			data-slot="input"
			{...controlProps}
		/>
	);
}
