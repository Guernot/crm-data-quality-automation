# CRM workflow automation lab: execution and production boundary

## 1. Run without integration credentials

Install Node.js 20+ and clone this repository. Run `node tools/audit.mjs --demo --out output`. The resulting report and digests are tangible outputs; investigate all findings in the browser demo. Run `node --test tests/*.test.mjs` to verify the rules and API contract.

### Manual n8n workflow

1. Download [manual-demo.json](../web/workflows/manual-demo.json).
2. In your n8n editor, import the JSON using the workflow menu. Keep it inactive/unpublished.
3. Run the Manual trigger. The generator produces one snapshot item, then Audit quality rules produces one report item, then Prepare owner digests produces one item per owner (or a no-findings marker).
4. Inspect the report output and final digest items. They have `delivery: PREVIEW_ONLY`; they do not deliver email, Slack messages or tasks.

### Local API n8n workflow

1. Start `node tools/api.mjs` on the same machine/network namespace as n8n; the default binds only to `127.0.0.1:8765`.
2. Confirm GET `http://127.0.0.1:8765/v1/snapshot` returns the synthetic snapshot.
3. Download and import [api-daily-audit.json](../web/workflows/api-daily-audit.json). Keep inactive for initial manual testing.
4. Run the Manual trigger. The HTTP Request node fetches one full synthetic snapshot; the remaining nodes run identical quality and digest logic.
5. The optional schedule trigger is configured for weekdays 08:00 (Europe/Paris). Publishing/activating is deliberately left to the instance administrator. As supplied, the schedule repeats the fixed demo snapshot; it is not live operational monitoring. For container/cloud n8n, loopback refers to the n8n process/container; the fixture server must be reachable in a deliberately configured private network, or use the manual workflow instead. Do not expose the unauthenticated mock server to the internet.

The workflow definitions use built-in manual/schedule, HTTP Request and JavaScript Code nodes with no credentials. The same JavaScript payloads are executed in automated Node VM tests; this verifies parity rather than certifying every n8n version or a live import. Use your own instance for end-to-end validation.

## 2. REST interface (mock only)

| Method and route | Response |
| --- | --- |
| GET /health | Synthetic read-only health marker |
| GET /v1/snapshot | Seeded snapshot, schema version 1 |
| GET /v1/audit | Default-rule report and owner digests |
| POST /v1/audit | Audit a local synthetic snapshot supplied as JSON `{"snapshot": {...}, "staleDays": 30}`; no server state change |

POST requires JSON and is limited to 4 MiB. Invalid snapshots return 400, non-JSON 415, unknown routes/methods 404. The API has no writeback endpoint, credentials, CORS integration or authentication; it is a local training adapter only.

## 3. Real CRM adaptation (design, not deployed)

This project models a generic CRM; no actual Salesforce or HubSpot records are accessed. A future connector can read authorised fields and map the vendor-specific metadata to the snapshot contract. For example:

| Concept | Salesforce-style fields to map (verify org schema) |
| --- | --- |
| Opportunity key | Id |
| Account relation / owner | AccountId / OwnerId |
| Sales stage | StageName, mapped to six demo stages |
| Forecast state | Probability and ForecastCategoryName, using actual organisation policy |
| Amount and currency | Amount + CurrencyIsoCode where enabled; convert to agreed EUR reporting basis and integer cents |
| Close date / next action | CloseDate / NextStep |
| Activity | LastActivityDate or approved activity source |
| Lost reason | Organisation-specific reason field, if configured |
| Account/contact | Id, Name and authorised domain/email/account relationship |
| User | Id, Name, IsActive and authorised territory mapping |

These field names are a proposed mapping, not a verified schema for your CRM. Use describe metadata and a sandbox service account to confirm field access, custom fields, stages, currencies, and effective record-level permissions. Exclude closed-stage fields and obsolete task definitions only if supported by the actual business policy.

A production implementation should:
- use least-privilege read access and managed secrets; paginate, handle API limits, and confirm full incremental snapshot consistency;
- store findings, approvals and source-version IDs in a private database, retaining appropriate access and retention controls;
- define durable per-run and per-task idempotency keys, retries, delivery state and an outbox; a dry-run key is not idempotent delivery by itself;
- send only the minimum necessary payload to approved internal channels; do not send customer emails or deal values to external services by default;
- add authenticated approval, maker-checker separation, fresh-row version checks, and a sandbox rollback trial before enabling any writeback;
- run the rule engine against the organisation's actual stage/category policy, documented exception rules and accepted quality thresholds. Start read-only; verify results before changing source records.

## References (official n8n documentation, consulted 22 Dec 2026)

- [Using the Code node](https://docs.n8n.io/code/code-node/): JavaScript and run-once-for-all-items execution.
- [Export and import workflows](https://docs.n8n.io/workflows/export-import/): workflow JSON imports and credential sanitisation.
- [Schedule Trigger](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.scheduletrigger/): interval scheduling and workflow timezone/publishing requirements.
