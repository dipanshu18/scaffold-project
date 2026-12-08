import type React from "react";
import { useFieldControlProps } from "../../lib/field-context";
import { cn } from "../../lib/utils";

/**
 * A multi-line text control.
 *
 * There is no Base UI textarea primitive, so this is a native `<textarea>` with the
 * same visual language as `Input` and the same `Field` wiring.
 */
export type TextareaProps = React.ComponentProps<"textarea"> & {
	className?: string;
};

export function Textarea({ className, ...props }: TextareaProps): React.ReactElement {
	const controlProps = useFieldControlProps(props);

	return (
		<textarea
			className={cn(
				"flex min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none transition-[color,box-shadow] selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30",
				"focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
				"aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
				className
			)}
			data-slot="textarea"
			{...controlProps}
		/>
	);
}
