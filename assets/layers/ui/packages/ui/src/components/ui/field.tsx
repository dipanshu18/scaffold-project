import type React from "react";
import { useContext, useId } from "react";
import { FieldControlContext } from "../../lib/field-context";
import { cn } from "../../lib/utils";
import { Label } from "./label";

/** A value `FieldError` knows how to read: a string, or anything with a `message`. */
export type FieldMessage = string | { message?: string } | null | undefined;

function messageText(value: FieldMessage): string | null {
	if (typeof value === "string") {
		return value.trim() || null;
	}
	if (value && typeof value === "object" && typeof value.message === "string") {
		return value.message.trim() || null;
	}
	return null;
}

function isPresent(node: React.ReactNode): boolean {
	return node !== null && node !== undefined && node !== false && node !== "";
}

/**
 * A labelled form field with its description and error wired to the control.
 *
 * `Field` generates the control id and the description/error ids, puts them on the
 * control through `FieldControlContext`, and renders the copy in the order a screen
 * reader announces it. `Input` and `Textarea` opt in by calling
 * `useFieldControlProps`; any other control can do the same.
 *
 * Use `errors` when the messages come from a form library (`react-hook-form` hands you
 * `{ message } | undefined`), and `error` when you already have copy to render. Both
 * paths produce one `role="alert"` paragraph so a validation message is announced once.
 *
 * For a layout that a single control cannot express, compose the parts yourself:
 * `FieldLabel`, `FieldDescription` and `FieldError` are exported. In that mode the
 * caller owns the ids, because `Field` cannot tell which child is the control.
 */
export type FieldProps = Omit<React.ComponentProps<"div">, "id"> & {
	/** The control id. Omit it to let `Field` generate one. */
	id?: string;
	label?: React.ReactNode;
	description?: React.ReactNode;
	error?: React.ReactNode;
	errors?: ReadonlyArray<FieldMessage>;
	required?: boolean;
	/** Disable the field and the control inside it. */
	disabled?: boolean;
};

export function Field({
	children,
	className,
	description,
	disabled,
	error,
	errors,
	id,
	label,
	required,
	...props
}: FieldProps): React.ReactElement {
	const generatedId = useId();
	const controlId = id ?? generatedId;
	const showDescription = isPresent(description);
	const showError = isPresent(error) || (errors?.some((value) => messageText(value) !== null) ?? false);
	const descriptionId = showDescription ? `${controlId}-description` : undefined;
	const errorId = showError ? `${controlId}-error` : undefined;
	const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;

	return (
		<FieldControlContext.Provider value={{ controlId, describedBy, disabled, invalid: showError, required }}>
			<div
				className={cn("grid gap-2", className)}
				data-disabled={disabled || undefined}
				data-invalid={showError || undefined}
				data-slot="field"
				{...props}
			>
				{isPresent(label) ? (
					<FieldLabel htmlFor={controlId} required={required}>
						{label}
					</FieldLabel>
				) : null}
				{children}
				{showDescription ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
				{showError ? (
					<FieldError errors={errors} id={errorId}>
						{error}
					</FieldError>
				) : null}
			</div>
		</FieldControlContext.Provider>
	);
}

export type FieldLabelProps = React.ComponentProps<typeof Label> & {
	/** Show the required marker beside the label. The control still carries `required`. */
	required?: boolean;
};

export function FieldLabel({ children, className, htmlFor, required, ...props }: FieldLabelProps): React.ReactElement {
	const field = useContext(FieldControlContext);

	return (
		<Label className={className} data-slot="field-label" htmlFor={htmlFor ?? field?.controlId} {...props}>
			{children}
			{required ? (
				<span aria-hidden="true" className="text-destructive">
					*
				</span>
			) : null}
		</Label>
	);
}

export function FieldDescription({ className, ...props }: React.ComponentProps<"p">): React.ReactElement {
	return <p className={cn("text-muted-foreground text-sm", className)} data-slot="field-description" {...props} />;
}

export type FieldErrorProps = Omit<React.ComponentProps<"p">, "children"> & {
	children?: React.ReactNode;
	errors?: ReadonlyArray<FieldMessage>;
};

export function FieldError({ children, className, errors, ...props }: FieldErrorProps): React.ReactElement | null {
	const messages = errors?.map(messageText).filter((message): message is string => message !== null) ?? [];

	if (messages.length === 0 && !isPresent(children)) {
		return null;
	}

	return (
		<p
			className={cn("whitespace-pre-line font-medium text-destructive text-sm", className)}
			data-slot="field-error"
			role="alert"
			{...props}
		>
			{messages.length > 0 ? messages.join("\n") : children}
		</p>
	);
}
