# JGPT-FUN

An independent open Jyotish application, licensed **AGPL-3.0-or-later**. The
sign-in preview adds the English entry and a signed-in chat shell. The owner
workspace retains natal and divisional charts, periods, transits and calendar
tools powered by Swiss Ephemeris.

## Run

Node.js 22, npm. The build works without identity configuration. Local sign-in
requires the dedicated Descope project. See `.env.example`.

```sh
npm ci --ignore-scripts
npm run prepare:data
npm test
npm run lint
npm run typecheck
npm run build
npm start
```

Open http://127.0.0.1:3110. For development use `npm run dev` instead of start;
never run duplicate listeners.
Public routes are `/`, `/auth` and `/privacy`. `/chat` requires a verified
session. Owner routes are `/admin`, `/admin/crm` and `/ru/astrology` (with an
optional English workspace at `/en/astrology`). The collection starts empty.
Owner charts, folders, notes and versioned results live
only in IndexedDB in this browser.
Clearing browser data loses the collection. No import or synchronization is included.

To test another birth date, time or place, open a workshop chart, choose
**Edit birth details**, then **Save and calculate**. The displayed result
identifies the birth details and UTC offset used. The D1 table includes houses,
and the divisional and period views use the selected result. Use **Saved
calculations** to reopen a previous result for that chart. Workshop edits are
separate from the account's birth profile in `/chat`.
In the workshop, **Analysis → Aspect table** shows Graha and Rashi drishti
for the selected varga, with their target signs, houses and occupants.

### Authentication

1. Connect the dedicated Descope User Auth resource to JGPT-FUN.
   Configure a sign-up-or-in flow with Google and email OTP, verified emails,
   and the exact deployment origin. Treat preconfigured Google credentials as test-only.
2. Set `NEXT_PUBLIC_DESCOPE_PROJECT_ID` and optionally `JGPT_FUN_AUTH_FLOW_ID`.
   Log in with the intended owner and set `JGPT_FUN_OWNER_USER_ID` to that account's
   immutable Descope user ID in the deployment environment. This is server-side only.
3. Connect the dedicated **private** Vercel Blob store for the CRM, profiles and history.
   The server uses the signed-in user's Descope profile and only records an
   email when Descope confirms it belongs to that account and is verified.
   Each account has one contact, synchronized whenever it opens the chat.
   Existing users enter the CRM after their next chat visit. For a data removal
   request, disable the account in Descope before removing its contact, birth
   profile, reading facts and its `chat-history/v1/<account-key>/` objects from the
   private store. Login does not grant marketing consent.
4. Verify Google and email OTP with test accounts. Check that the owner can
   reach the workshop and CRM, and that a separate signed-in visitor cannot
   reach either route or use the owner calculation API. Verify sign-out.

The chat collects one exact birth profile per account. The server uses the
bundled GeoNames catalog for city search and nearby-place suggestions. A nearby
city provides a time-zone reference for pasted coordinates. The user can confirm
the exact point or explicitly use the selected city's coordinates instead. The
app shows applicable IANA offsets on the birth date and accepts a separately
verified historical offset. An independently verified offset is required for
dates before 1970, or when the database cannot resolve the position and time.
The canonical UTC instant and local civil details are stored separately.
Uncertain details leave the profile unsaved.
CRM links to each contact's profile for the owner. Birth
profiles use the private `birth-profiles/v1/` prefix and the same hashed account
key as contacts. The signed-in account can prepare its calculation using its
saved profile. Only readiness is returned to the browser. The private
`reading-facts/v2/` archive stores the natal chart, all 20 vargas and both dasha
systems by account key and calculation input/version. Earlier answers keep their
`v1` archive. An existing prepared chart gains the new snapshot on the next question.

### Owner and invited readings

Set the dedicated project key `JGPT_FUN_OPENAI_API_KEY` in Vercel as a server
secret. Use `JGPT_FUN_ENABLE_PRODUCTION_READINGS=true` on Production.
`JGPT_FUN_OWNER_MONTHLY_READING_LIMIT` accepts 1–60 in Production and
gives the verified owner a new allowance on the first day of each month in UTC.
Readings require a prepared chart. Set the Production secret
`JGPT_FUN_MONTHLY_INVITEE_KEY` to one verified contact's account key from
the owner CRM to grant five requests per UTC calendar month. This grants
no workshop or CRM access. Remove it and redeploy to withdraw the invitation.
The monthly count is refreshed on page load and after a submission.
For the separate legacy two-request test invitation, set
`JGPT_FUN_PILOT_ACCOUNT_KEY` to the dedicated tester's account key, available
in that contact's owner CRM detail path. Scope it to the intended environment.
The invitation grants readings only. The tester's own chat history
is still readable by that account if the invitation is removed.

The server sends the question, up to three exchanges for the same chart from
the current history page, and only selected workshop facts to GPT-5.4 mini. The question can
select up to four divisional charts alongside D1, Vimshottari and/or Yogini
through Sukshmadasha, transit positions, annual ingress/station events, or Sade
Sati intervals. English and Russian chart names, common topics, and explicit
dates help choose the calculations. A date without a time uses noon in the
specified or birth time zone. Annual results supply at most 32 matching
events with a coverage notice. Prior replies provide conversational context.
The birth profile, CRM fields and account ID are absent from the model request.
The model has no tools, and references shown in the UI resolve against the supplied facts.
Completed exchanges and their calculation references are written to private
Blob with a 365-day TTL and restored after sign-in on another device. The chat
loads the latest 20 exchanges and can load earlier results in pages.

The owner can open **Открыть расчёт в мастерской** under an answer in their
own chat. The read-only view opens the private chart snapshot and the selected
vargas, dasha periods and transit results linked to that turn. It displays UTC
instants, calculation methods and any coverage notices from the answer. The
earliest turns show their original charts and timeline and identify a missing
period selection instant where it was never stored.

Questions are limited to 500 characters. Each OpenAI request has a 650-token
output cap. A conditional per-account Blob lease serializes submissions. A
retry with the same turn ID returns the already saved exchange instead of
using another model request. A stale device receives the updated history
before it can submit a follow-up. Monthly reserves use private
`reading-owner/v1/` and `reading-invited/v1/` markers scoped to account and UTC month.
They persist across deployments and expire after 40 days. Ambiguous and failed
provider calls consume a reservation. The legacy invitation and owner fallback
keep their existing pilot markers in `reading-preview/v1/attempts/`.

### Owner usage report

`/admin/usage` requires the authenticated owner. Private Blob records under
`reading-usage/v1/{production|test}/YYYY-MM/` expire after 365 days. Each real
provider attempt schedules a separate write after the response. Replays,
validation failures and quota denials never reach the meter. A missing write
can leave gaps. Monitor `reading_usage_unavailable` and reconcile with the
provider invoice. Records include UTC time, owner/customer category, model,
service tier, token counts, immutable rate ID and save outcome. Only the
owner's own saved answers have a turn link. No customer ID or text is copied.

Costs are USD estimates from the [standard text rate](https://developers.openai.com/api/docs/models/gpt-5.4-mini).
Count cached tokens separately within input. Output includes reasoning.
Keep historical rate versions when changing prices. Unknown usage or pricing
is excluded from monetary aggregates. Reports cover recorded requests only.
Replace the 100-record monthly read bound before widening invitation limits.

### Owner model comparison

`/admin/compare` uses only the signed-in owner's account. Choose a recent
version 2 reading to reuse the original question, validated archive and
instant, or enter an independent question using the prepared owner chart.
Both calls receive the same evidence, instructions, schema and question
without chat history. Both run with low reasoning, standard tier and a
2,048-token output ceiling. Normal chat keeps its own model and settings.

An explicit launch calls GPT-5.4 mini and GPT-6.3 Astra once each. No
automatic retries or substitutions. Up to five pairs per UTC month, separate
from chat. Identical questions or the same archived turn reuse the result
within the month. Private numbered slots under `model-comparisons/v1/`
are scoped by environment, owner and month. Each stores a pending record
before inference and uses a conditional write to finish. Results are shown
for the current month and expire after 40 days. Include this prefix when
removing owner data. Usage includes both calls even if one fails.
See [Astra prices](https://developers.openai.com/api/docs/models/gpt-6.3-astra)
and [cache accounting](https://developers.openai.com/api/docs/guides/prompt-caching).
Unsupported pricing and long contexts are left unpriced.

## Calculations and delivery

`global-jyotish-geometric-dasha-v6` is the preserved mathematical version, not a
claim that all JHora methods match. See [baseline](docs/engine-baseline.json) and
[calculation methods](docs/calculation-methods.md). The calculation API is a
server-side Node function using sweph 2.10.3-8. It has bounded JSON input, validated
methods, same-origin checks, per-instance request admission and no birth-data logs.
Request admission is not a distributed quota; platform limits remain relevant.

Vercel project `jgpt-fun`. Routine releases go through `main` to Production.
The Git deployment configuration also supports intentional `release/**` branches.
PR CI runs checks on Linux. The UI source link points to the deployed Git SHA.
Application origin: https://jgpt-fun.vercel.app. The previous custom domain
currently serves a separate site.
No offline caching of personal pages or server responses is enabled.

## License and contributions

Copyright (C) 2026 Artemiy / DEOZMSK. This program is free software under the GNU
Affero General Public License, version 3 or (at your option) any later version.
It is provided **without warranty**. See [LICENSE](LICENSE) and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Network users must be offered the corresponding source of a modified deployment.
Contributors retain their rights. Third-party contributions must be reviewed
before any later closed-source reuse; AGPL acceptance is not permission to relicense.
Buying a Swiss professional license does not revoke existing open releases or
replace licenses of other components.
