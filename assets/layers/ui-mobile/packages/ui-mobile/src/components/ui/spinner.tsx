import type React from "react";
import { ActivityIndicator, View } from "react-native";
import { cn } from "../../lib/utils";

export type SpinnerProps = React.ComponentProps<typeof ActivityIndicator> & {
	/** Layout for the wrapper; the indicator itself is the platform's. */
	className?: string;
};

/** The platform's own indicator, centred. It is the animation the OS draws best. */
export function Spinner({ className, ...props }: SpinnerProps): React.ReactElement {
	return (
		<View className={cn("items-center justify-center", className)}>
			<ActivityIndicator accessibilityLabel="Loading" {...props} />
		</View>
	);
}
