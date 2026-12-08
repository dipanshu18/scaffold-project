# Email (@__SCOPE__/email)

React Email templates plus the mailer that delivers them: Resend in a deployed
environment, a console transport locally so a sign-in code is readable without an
inbox.

## Commands

```bash
bun run --filter @__SCOPE__/email test
bun run --filter @__SCOPE__/email typecheck
```

## Layout

```
src/
  mailer.ts              # createMailer(): sender, recipients, subject marker, Result
  transport.ts           # EmailMessage / EmailTransport + createTransport() from config
  transport-choice.pure.ts  # which transport the environment allows
  environment.pure.ts    # local? / subject prefix
  emails/                # layout + templates (React Email components)
  transports/            # console (local only), resend (lazy import), memory (tests)
```

## Usage

```ts
const transport = createTransport({ environment: process.env.DEPLOYMENT_ENVIRONMENT, resendApiKey: process.env.RESEND_API_KEY });
if (!transport.success) throw new Error(transport.error); // fail the deploy, not the sign-in

const mailer = createMailer({ transport: transport.data, from: env.EMAIL_FROM, environment: process.env.DEPLOYMENT_ENVIRONMENT });
const sent = await mailer.send({ to: email, subject: "Your sign-in code", html, text });
if (!sent.success) logger.warn("sign-in email failed", { cause: sent.detail });
```

## Rules

- **The environment decides, and fails CLOSED.** A Resend key always wins (so real mail
  can be tested from a laptop). No key locally is the console transport. No key anywhere
  else is a BOOT error — falling back to the console in a deploy would put live sign-in
  codes in the logs.
- **Every non-production subject is marked** `[STAGING]` / `[DEV]` at send time, so a
  mislabelled deploy shows up in the inbox instead of impersonating production.
- **The transport throws; the mailer returns a `Result`.** `EMAIL_SEND_FAILED` is the
  user-safe error and the provider's reason lives in `detail` for logs.
- **Log counts, never content.** No recipient address, subject or code goes into a log
  line.
- **The Resend SDK is imported lazily** on the first send, so importing this package
  opens nothing.
- **Templates are components, tests render them** (`render` from `@react-email/components`)
  and assert the real copy and links.
- **No `process.env` reads in the package**: the app injects `environment`,
  `resendApiKey` and `from`.

## Not wired

- **Inbound mail and provider webhooks** — this layer sends. A bounce/complaint feed
  belongs to whatever owns the mailbox.
- **Bulk sending and list management** — one transactional message at a time.
