import type React from "react";
import { View } from "react-native";
import { cn } from "../../lib/utils";

/** A surfaced block. The parts are plain views so the content stays the app's. */
export function Card({ className, ...props }: React.ComponentProps<typeof View>): React.ReactElement {
	return <View className={cn("gap-3 rounded-2xl border border-border bg-background p-4", className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.ComponentProps<typeof View>): React.ReactElement {
	return <View className={cn("gap-1", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.ComponentProps<typeof View>): React.ReactElement {
	return <View className={cn("gap-2", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.ComponentProps<typeof View>): React.ReactElement {
	return <View className={cn("flex-row items-center justify-end gap-2", className)} {...props} />;
}
