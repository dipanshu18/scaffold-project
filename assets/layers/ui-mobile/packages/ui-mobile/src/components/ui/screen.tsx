import type React from "react";
import { ScrollView, View } from "react-native";
import { cn } from "../../lib/utils";

/**
 * The page frame every route renders into: a full-bleed background, an optional
 * header, and a scrollable body. Composing screens from these keeps padding,
 * backgrounds and keyboard behaviour off individual screens, where they drift.
 *
 * A route that needs a different frame is a signal the frame is missing something —
 * add a part here rather than hand-rolling one in the screen.
 */
export function Screen({ className, ...props }: React.ComponentProps<typeof View>): React.ReactElement {
	return <View className={cn("flex-1 bg-background", className)} {...props} />;
}

export function ScreenHeader({ className, ...props }: React.ComponentProps<typeof View>): React.ReactElement {
	return <View className={cn("gap-1 border-border border-b px-4 pb-4 pt-2", className)} {...props} />;
}

export function ScreenContent({ className, ...props }: React.ComponentProps<typeof View>): React.ReactElement {
	return <View className={cn("flex-1 gap-4 px-4 py-4", className)} {...props} />;
}

export function ScreenScroll({ className, ...props }: React.ComponentProps<typeof ScrollView>): React.ReactElement {
	return <ScrollView className={cn("flex-1", className)} keyboardShouldPersistTaps="handled" {...props} />;
}
