import { isProductionEnvironment } from "./environment.pure";

export type Channel = "sms" | "voice";
export type SkipReason = "opted-out" | "not-a-test-number";
export type DeliveryDecision = { kind: "deliver" } | { kind: "skip"; reason: SkipReason };

/**
 * Whether one text or call may go out. A skip is a decision, not an error: a queue job
 * that is told "skipped" completes instead of retrying a send that must never happen.
 *
 * - An opted-out number is never texted, in any environment. Voice consent is separate
 *   and is not decided here.
 * - Outside production, a transport that reaches real phones delivers ONLY to the test
 *   numbers: a staging database restored from production is full of customers' phones.
 *   An inert transport (console, memory) has no phone to reach, so it is not gated.
 */
export function decideDelivery(input: {
	environment: string | null | undefined;
	channel: Channel;
	recipient: string;
	optedOut: boolean;
	reachesPhones: boolean;
	testNumbers: ReadonlySet<string>;
}): DeliveryDecision {
	if (input.channel === "sms" && input.optedOut) return { kind: "skip", reason: "opted-out" };
	if (!input.reachesPhones || isProductionEnvironment(input.environment)) return { kind: "deliver" };
	return input.testNumbers.has(input.recipient) ? { kind: "deliver" } : { kind: "skip", reason: "not-a-test-number" };
}
