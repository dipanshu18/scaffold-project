import type { AriaAttributes } from "react";
import { createContext, useContext } from "react";

/**
 * The wiring a `Field` hands to whatever control it contains.
 *
 * `Field` owns the ids and the label/description/error copy; the control only has to
 * read this context. That split is why `Input` and `Textarea` stay simple and why a
 * consumer can wrap any other control with `useFieldControlProps` without learning the
 * component internals.
 */
export type FieldControlState = {
	/** The id the label targets and the control should carry. */
	controlId: string;
	/** Space-separated ids of the description and error, when either is rendered. */
	describedBy?: string;
	/** True when the field is showing an error, so the control should say `aria-invalid`. */
	invalid: boolean;
	required?: boolean;
	disabled?: boolean;
};

export const FieldControlContext = createContext<FieldControlState | null>(null);

/** The subset of control props `Field` can complete. */
export type FieldControlProps = {
	id?: string;
	"aria-describedby"?: string;
	"aria-invalid"?: AriaAttributes["aria-invalid"];
	"aria-required"?: AriaAttributes["aria-required"];
	required?: boolean;
	disabled?: boolean;
};

/**
 * Merges a control's own props with the surrounding `Field`.
 *
 * The caller always wins: an explicit `id`, `aria-describedby` or `aria-invalid` is
 * kept, and every other prop is passed through untouched. Outside a `Field` this is the
 * identity function, so the hook costs nothing and a control can be used bare.
 *
 * The return type intersects the input type so a spread keeps the control's full prop
 * surface (`name`, `value`, `onChange`, …) rather than narrowing it to the wiring fields.
 */
export function useFieldControlProps<T extends FieldControlProps>(props: T): T & FieldControlProps {
	const field = useContext(FieldControlContext);
	if (!field) return props;

	const describedBy = [props["aria-describedby"], field.describedBy].filter(Boolean).join(" ") || undefined;

	return {
		...props,
		id: props.id ?? field.controlId,
		"aria-describedby": describedBy,
		"aria-invalid": props["aria-invalid"] ?? (field.invalid ? true : undefined),
		"aria-required": props["aria-required"] ?? (field.required ? true : undefined),
		required: props.required ?? field.required,
		disabled: props.disabled ?? field.disabled,
	};
}
