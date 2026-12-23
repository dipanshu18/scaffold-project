import { t } from "elysia";
import { errorResponse } from "@/lib/response-schemas";

/**
 * Twilio reads TwiML (XML) back on success. A 403 is an unsigned or mis-signed request
 * and a 400 a signed payload missing what the app reads; both are rendered by onError.
 */
export const twimlResponse = { 200: t.String(), 400: errorResponse, 403: errorResponse, 500: errorResponse };
