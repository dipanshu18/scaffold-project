import type React from "react";
import { cn } from "../../lib/utils";

/**
 * The top of a page: what this screen is, and what you can do on it.
 *
 * The app shell owns page padding; this header owns only its own spacing. `actions` is a
 * node rather than a list of button props so a page can put a link, a menu or a primary
 * button there without this package learning about either.
 */
export type PageHeaderProps = Omit<React.ComponentProps<"header">, "title"> & {
	/** A short label above the title (a section, a workspace). */
	eyebrow?: React.ReactNode;
	title: React.ReactNode;
	description?: React.ReactNode;
	actions?: React.ReactNode;
};

export function PageHeader({
	actions,
	children,
	className,
	description,
	eyebrow,
	title,
	...props
}: PageHeaderProps): React.ReactElement {
	return (
		<header
			className={cn("flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between", className)}
			data-slot="page-header"
			{...props}
		>
			<div className="grid min-w-0 gap-1" data-slot="page-header-heading">
				{eyebrow ? (
					<p className="font-medium text-muted-foreground text-sm" data-slot="page-header-eyebrow">
						{eyebrow}
					</p>
				) : null}
				<h1 className="truncate font-semibold text-2xl tracking-tight" data-slot="page-header-title">
					{title}
				</h1>
				{description ? (
					<p className="text-muted-foreground text-sm" data-slot="page-header-description">
						{description}
					</p>
				) : null}
				{children}
			</div>
			{actions ? (
				<div className="flex shrink-0 flex-wrap items-center gap-2" data-slot="page-header-actions">
					{actions}
				</div>
			) : null}
		</header>
	);
}
