# Data contract and quality methodology

## Record model

The versioned JSON snapshot has `schemaVersion: 1`, `synthetic: true`, `asOf` (strict YYYY-MM-DD), and four arrays. The marker is an input guard, not proof of provenance: supply only independently generated data to this demo.

| Table | Grain | Fields |
| --- | --- | --- |
| owners | one CRM user | id, name, region, active (boolean) |
| accounts | one account | id, name, domain, region |
| contacts | one contact | id, name, email, accountId |
| opportunities | one opportunity | id, name, ownerId, accountId, region, stage, amountCents, closeDate, lastActivity, nextStep, probability, forecastCategory, lossReason |

IDs are unique within table; all named fields must be present, allowing null business values. Fields are scalar and bounded; no more than 10,000 rows altogether. Amounts use positive integer EUR cents (up to €1 billion per record), probability is an integer-percent policy value. A record with a bad business value produces a finding; an invalid structural snapshot stops the audit. Precise validation lives in `web/engine.js`.

The stage policy is an illustration, not a vendor standard:

| Stage | Probability | Category |
| --- | ---: | --- |
| Discovery | 10% | Pipeline |
| Qualification | 30% | Pipeline |
| Proposal | 60% | Upside |
| Negotiation | 85% | Commit |
| Closed Won | 100% | Closed |
| Closed Lost | 0% | Omitted |

## Audit rules / actions

| ID | Rule | Severity | What happens |
| --- | --- | --- | --- |
| DQ01 | Unknown stage | Critical | Verify stage; exclude from open pipeline denominator. |
| DQ02 | Missing/inactive owner | Critical | Route to central RevOps; never assign automatically. |
| DQ03 | Missing/invalid positive integer amount | Critical | Verify amount. |
| DQ04 | Missing account reference | Critical | Verify account linkage. |
| DQ05 | Open close date before snapshot | High | Confirm date; no automatic roll-forward. |
| DQ06 | Invalid close date | High | Validate calendar date. |
| DQ07 | Open missing/future/stale activity | High | Confirm activity; strictly greater than threshold days is stale. |
| DQ08 | Open missing next step | High | Ask owner to document it. |
| DQ09 | Stage probability not equal to policy | Medium | Human-approved local policy patch candidate. |
| DQ10 | Category not equal to policy | Medium | Human-approved local policy patch candidate. |
| DQ11 | Closed Lost missing loss reason | Medium | Confirm verified reason. |
| DQ12 | Exact duplicate normalized valid account domain | High | One finding per member with candidate IDs; manual review only. |
| DQ13 | Exact duplicate normalized syntactic email | High | One finding per member with candidate IDs; manual review only. |
| DQ14 | Missing or syntactically invalid email | Medium | Verify with authorised source; no deliverability claim. |
| DQ15 | Contact's account ID not found | Critical | Review orphan association. |
| DQ16 | Missing account name | Medium | Verify name. |

DQ05, DQ07 and DQ08 apply only to the four recognised open stages. Dates are calendar-day comparisons against the snapshot date, not runtime clocks. Exact duplicate rules trim and lowercase; they do not prove real duplicate identity. Domain syntax is simplified. Critical means urgent governance review, not commercial materiality.

## KPIs and priority

- Clean rate = unique auditable records with no finding divided by auditable records. Opportunities, contacts and accounts count once; owners are lookup records.
- Open finding count = rule-record pairs. A record may fail several controls.
- Open pipeline = known positive amounts on recognised open stages, each opportunity once.
- Exposed pipeline = open pipeline amounts on opportunities with any finding, counted once, not sum of finding-level amounts. It is not a loss estimate. Invalid stages and bad amounts are not priced.
- Queue sorts critical → high → medium, then descending known open amount and stable rule/record ID. An inactive/unresolved owner and all account/contact findings route to RevOps central triage.
- Regional scope uses opportunity/account region; contact region uses its valid parent account or Unassigned.
- Acknowledged findings remain findings; acknowledgment is review status, not remediation.
- Only DQ09/DQ10 can produce patches. Explicit simulated approval re-audits and compares old/new values, never changes other fields, and records an event. Any stale or undocumented patch is rejected. No automated stage, date, amount, owner, email, account or merge update.
- Owner digests use snapshot date and owner ID as a proposed deduplication key; actual persistent retries/delivery/outbox are outside this lab.

The public dashboard calculates these results entirely in the browser from generated demo records. The standalone CLI and local API share the same engine. No runtime network calls from the dashboard except the page and local static assets.
