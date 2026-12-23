# Telephony (@__SCOPE__/telephony)

Text messages and voice calls. Twilio sends them in a deployed environment; locally a
console transport prints them, so a sign-in code is readable without a phone; tests use
a memory transport. The package also owns opt-outs, the non-production delivery gate,
webhook signature checks and TwiML. The webhook routes live in
`apps/api/src/modules/v1/telephony`.

## Commands

```bash
bun run --filter @__SCOPE__/telephony test
bun run --filter @__SCOPE__/telephony typecheck
```

## Layout

```
src/
  messenger.ts              # createMessenger(): normalise, gate, mark, send, Result
  transport.ts              # SmsMessage / CallRequest / TelephonyTransport + createTransport()
  transport-choice.pure.ts  # which transport the environment and credentials allow
  delivery-gate.pure.ts     # opted out? test number? — deliver or skip
  environment.pure.ts       # local? production? body marker
  refusal.ts                # TelephonyRefusal: provider said "opted out" / "invalid number"
  opt-outs.ts               # OptOutStore + the local-only memory stand-in
  keywords.pure.ts          # STOP / START / HELP classification of inbound texts
  webhooks.pure.ts          # inbound text, inbound call and status payloads (zod)
  twilio-signature.ts       # X-Twilio-Signature verify/sign (Web Crypto)
  twiml.pure.ts             # escaped TwiML responses
  transports/               # twilio (fetch, no SDK), console (local only), memory (tests)
```

## Usage

```ts
// apps/api — built lazily once per process in telephony.runtime.ts
const sent = await getMessenger().sendSms({ to: user.phone, body: `Your code is ${code}` });
if (!sent.success) throw new InternalError(sent.error);   // or warn and carry on
if (sent.data.status === "skipped") log.info("sms skipped", { reason: sent.data.reason });

await getMessenger().startCall({ to: user.phone, twiml: sayResponse("Your appointment is tomorrow at 9.") });
```

A worker builds its own messenger the same way (`createTransport` + `createMessenger`)
with the same store, and stores the returned `providerId` so a retried job can tell it
already sent.

## Rules

- **The environment decides, and fails CLOSED.** Both Twilio credentials always select
  Twilio. Exactly one is an error everywhere. Neither, locally, is the console transport;
  neither anywhere else is a BOOT error. The console transport and the memory opt-out
  store both refuse to exist outside a local environment.
- **Outside production, a real transport reaches only `TELEPHONY_TEST_NUMBERS`.** A
  staging database restored from production is full of customers' phones. The gate does
  not apply to inert transports (console, memory), so local logs show every message.
- **An opted-out number is never texted.** The lookup fails closed: if the store cannot
  answer, the text is not sent. A Twilio `21610` (recipient unsubscribed) is recorded in
  the store and reported as a skip. SMS opt-out does not decide voice.
- **A skip is a success** (`{ status: "skipped", reason }`), so a queue job completes
  instead of retrying a message that must never go out.
- **Creates are never retried by the transport.** A request that reached Twilio but lost
  its response would text the person twice. The caller owns retry.
- **Every webhook is verified before it is parsed**, against the PUBLIC url
  (`TELEPHONY_WEBHOOK_BASE_URL` + path + query). Without the token and base url, every
  webhook is a 403.
- **Webhook schemas are deliberately non-strict.** The payload is signed, and Twilio adds
  fields; each schema names only what the app reads.
- **TwiML is only built by `twiml.pure.ts`**, which escapes everything. Text from a
  person inside unescaped XML could add verbs, such as placing a call.
- **Keyword matching is the floor, not the whole rule.** US rules require honouring an
  opt-out made in other reasonable words ("please stop texting me"). Treat a `message`
  reply as something a person or a classifier reviews, never as consent.
- **Log sids, counts, intents and statuses — never a number or a body.** Only the local
  console transport prints them.
- **No `process.env` reads in the package**: the app injects credentials, the sending
  number, the environment, the test numbers and the store.

## Testing

`bun test`. The Twilio transport is tested with a scripted fake `fetch` that records each
request. The signature test checks against a value computed independently with
`openssl`. The messenger is tested with the memory transport, which claims to reach phones
so the gate is exercised exactly as Twilio meets it. To replay a webhook locally, sign it
with `signTwilioRequest` and POST it with the `x-twilio-signature` header.

## Not wired

- **A durable opt-out store.** The memory stand-in refuses to deploy. Back `OptOutStore`
  with a table keyed by E.164 that records when and how each change arrived.
- **Consent capture, quiet hours and marketing rules** (TCPA/CTIA, A2P 10DLC
  registration, toll-free verification). These are product and legal decisions; this layer
  enforces only the opt-out floor.
- **Reply handling.** `message` intents are logged. Route them to an inbox or a job.
- **MMS, WhatsApp, Messaging Services, call recording, and voice do-not-call lists.**
- **Rate limiting and per-recipient throttles.** Put sends on a queue (`jobs` layer) when
  volume grows.
