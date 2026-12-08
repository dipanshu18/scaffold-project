import type { CSSProperties } from "react";

/**
 * Email styling, as INLINE style objects. Email clients ignore stylesheets and CSS
 * variables, so colours are concrete hex values. Replace these with your brand's
 * tokens; when a UI package exists, import its hex palette here so mail and app agree.
 */
export const emailColors = {
	page: "#f4f4f5",
	card: "#ffffff",
	text: "#18181b",
	muted: "#71717a",
	border: "#e4e4e7",
	accent: "#18181b",
	accentText: "#ffffff",
} as const;

const fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const emailStyles = {
	body: { backgroundColor: emailColors.page, fontFamily, margin: 0, padding: "40px 0" },
	card: { backgroundColor: emailColors.card, borderRadius: 8, margin: "0 auto", maxWidth: 480, padding: 32 },
	heading: { color: emailColors.text, fontSize: 20, fontWeight: 600, margin: "0 0 16px" },
	text: { color: emailColors.text, fontSize: 14, lineHeight: "24px", margin: "0 0 16px" },
	muted: { color: emailColors.muted, fontSize: 12, lineHeight: "20px", margin: "16px 0 0" },
	codeBox: {
		border: `1px solid ${emailColors.border}`,
		borderRadius: 8,
		margin: "24px 0",
		padding: 16,
		textAlign: "center",
	},
	code: { color: emailColors.text, fontSize: 30, fontWeight: 700, letterSpacing: 8, margin: 0 },
	button: {
		backgroundColor: emailColors.accent,
		borderRadius: 8,
		color: emailColors.accentText,
		display: "inline-block",
		fontSize: 14,
		fontWeight: 600,
		padding: "12px 20px",
		textDecoration: "none",
	},
} as const satisfies Record<string, CSSProperties>;
