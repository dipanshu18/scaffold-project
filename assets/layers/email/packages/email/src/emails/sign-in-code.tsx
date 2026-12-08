import { Heading, Section, Text } from "@react-email/components";
import { EmailLayout } from "./layout";
import { emailStyles } from "./theme";

export type SignInCodeEmailProps = {
	productName: string;
	code: string;
	/** Passed by the caller from the SAME constant that configures the code's lifetime, so the copy cannot drift from the server. */
	expiresInMinutes: number;
};

/** The one-time sign-in code. The auth layer sends it for every email-OTP request. */
export function SignInCodeEmail({ productName, code, expiresInMinutes }: SignInCodeEmailProps) {
	return (
		<EmailLayout preview={`Your ${productName} sign-in code is ${code}`}>
			<Heading style={emailStyles.heading}>Your sign-in code</Heading>
			<Text style={emailStyles.text}>
				Use this code to finish signing in to {productName}. It expires in {expiresInMinutes} minutes.
			</Text>
			<Section style={emailStyles.codeBox}>
				<Text style={emailStyles.code}>{code}</Text>
			</Section>
			<Text style={emailStyles.muted}>If you didn't ask for this code, you can ignore this email.</Text>
		</EmailLayout>
	);
}

/** Sample data for the React Email preview server (`bunx --bun react-email dev`). */
SignInCodeEmail.PreviewProps = {
	productName: "__NAME__",
	code: "123456",
	expiresInMinutes: 10,
} satisfies SignInCodeEmailProps;

export default SignInCodeEmail;
