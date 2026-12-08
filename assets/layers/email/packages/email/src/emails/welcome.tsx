import { Button, Heading, Section, Text } from "@react-email/components";
import { EmailLayout } from "./layout";
import { emailStyles } from "./theme";

export type WelcomeEmailProps = {
	productName: string;
	name: string;
	/** Where the button goes. Built by the caller from its own configured origin. */
	appUrl: string;
};

/**
 * EXAMPLE template — rename or delete it once the product has a real one. It shows the
 * shape every template follows: a props type, a named export the mailer imports, a
 * default export and `PreviewProps` for the preview server.
 */
export function WelcomeEmail({ productName, name, appUrl }: WelcomeEmailProps) {
	return (
		<EmailLayout preview={`Welcome to ${productName}`}>
			<Heading style={emailStyles.heading}>Welcome, {name}</Heading>
			<Text style={emailStyles.text}>Your {productName} account is ready.</Text>
			<Section>
				<Button href={appUrl} style={emailStyles.button}>
					Open {productName}
				</Button>
			</Section>
		</EmailLayout>
	);
}

WelcomeEmail.PreviewProps = {
	productName: "__NAME__",
	name: "Ada",
	appUrl: "http://localhost:__WEB_PORT__",
} satisfies WelcomeEmailProps;

export default WelcomeEmail;
