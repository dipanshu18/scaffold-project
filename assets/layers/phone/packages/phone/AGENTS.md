# Phone (@__SCOPE__/phone)

Parses phone numbers out of free text and renders them for display. It stores nothing
and reads no environment; `libphonenumber-js` carries the numbering plans.

## Commands

```bash
bun run --filter @__SCOPE__/phone test
bun run --filter @__SCOPE__/phone typecheck
```

## Usage

```ts
import { toE164, formatPhone } from "@__SCOPE__/phone/phone";

const stored = toE164(form.phone, { defaultCountry: "US" }); // "+14155552671" | null
if (!stored) return validationError("phone", "That number is not valid.");

const label = formatPhone(stored); // "(415) 555-2671"
```

## Rules

- **Store E.164, never the typed text.** `toE164` returns `null` for anything invalid,
  and parsing never throws: free text from a form, CSV or CRM is hostile input.
- **A national number needs a region.** Pass the user's or the business's country; never
  let the server's own region decide one. Without `defaultCountry`, only `+…` numbers
  can be understood.
- **Display formatting is separate and explicit.** `formatPhone` is for labels;
  comparisons use E.164, and a legacy CRM that searches by national digits uses
  `nationalDigits`.
- **Do not deduplicate on national digits.** Two countries can share one; the E.164 form
  is the identity.
- **The module is pure.** No I/O, no clock, no env, so it is safe in a browser bundle
  and a server route.
