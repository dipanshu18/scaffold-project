import { Body, Container, Head, Html, Preview } from "@react-email/components";
import type { ReactNode } from "react";
import { emailStyles } from "./theme";

export type EmailLayoutProps = {
	/** The inbox preview line shown beside the subject. */
	preview: string;
	children: ReactNode;
};

/** The shell every email shares, so a template supplies only its content. */
export function EmailLayout({ preview, children }: EmailLayoutProps) {
	return (
		<Html lang="en">
			<Head />
			<Preview>{preview}</Preview>
			<Body style={emailStyles.body}>
				<Container style={emailStyles.card}>{children}</Container>
			</Body>
		</Html>
	);
}
