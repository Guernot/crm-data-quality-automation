# CRM Data Quality & Workflow Automation

> **Portfolio case study** · [View the full portfolio](https://guernot.github.io/#case-crm) · [CRM quality workspace](https://guernot.github.io/crm-data-quality-automation/)
>
> **Business challenge:** Pipeline hygiene and accountable remediation  
> **Demonstration:** Rule-based CRM audit, prioritised findings, local approvals and dry-run workflow templates.  
> **Synthetic reference:** 636 auditable synthetic records · 16 rules · 228 demo findings

**Revenue Operations · CRM governance · JavaScript / Node.js · REST API · n8n**

An independent, reproducible RevOps portfolio project by Guernot Exantus. It demonstrates an end-to-end daily CRM quality process: inspect a point-in-time dataset, prioritise exceptions, route work to accountable owners, preview digest notifications and simulate controlled corrections.

**[Open the interactive dashboard](https://guernot.github.io/crm-data-quality-automation/)** · [Integration guide](docs/integration.md) · [Audit methodology](docs/methodology.md)

> Entirely synthetic CRM data, generated independently. No employer, customer, candidate, financial-account, or payroll records, credentials, private source code or secrets. This is a demonstration, not a live Salesforce or HubSpot deployment.

## What the workspace demonstrates

| View | What you can do |
| --- | --- |
| Quality overview | Analyse clean-record rate, severity, pipeline exposure (deduplicated), rule distribution and workload by owner; filter Europe regions and configure activity threshold. |
| Remediation queue | Search/filter findings, inspect evidence and suggested action, acknowledge a finding without hiding it, export CSV and approve two bounded policy-based corrections on a local copy only. |
| Workflow lab | Inspect and export per-owner dry-run notification JSON, download two n8n workflow templates, view and export the simulated approval journal. |
| Rules & data | Inspect all 16 control rules, sample stage/probability policy, source snapshot and report JSON. |

### Synthetic baseline (21 Dec 2026, all regions, 30-day inactivity threshold)

- 360 opportunities, 96 accounts, 180 contacts; 12 active sellers across France, Benelux, DACH and Nordics.
- 636 auditable records (seller lookup table excluded); 443 have no findings, giving a **69.65%** clean-record rate.
- 228 findings: **38 critical, 116 high, 74 medium**, spread across 193 unique records.
- 236 recognised open opportunities; €21,136,343 of known positive amounts, of which €11,092,358 across 123 distinct open opportunities have one or more findings.
- 59 policy-patch candidates (32 probability and 27 category findings). A patch changes a local copy only after explicit approval and revalidates old values.
- Stable rule/record finding IDs; 13 owner-grouped digests, including central RevOps triage.

These are outputs from the seeded demo, not observed business outcomes. Exposure is a prioritisation signal, not expected loss or a forecast adjustment. Unknown amounts and unrecognised stages are excluded from open pipeline totals.

## Reproduce locally (Node.js 20+)

No npm dependencies are needed.

```bash
node tools/audit.mjs --demo --out output
node --test tests/*.test.mjs
node tools/build-workflows.mjs --check
```

The command produces `output/snapshot.json`, `output/audit.json` and `output/owner-digests.json` (ignored by Git). To re-audit a validated synthetic snapshot:

```bash
node tools/audit.mjs --input output/snapshot.json --stale-days 45 --out output-45
```

For a local browser preview:

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory web
```

Open `http://127.0.0.1:8000/`.

## Workflow templates

- [Manual synthetic audit](web/workflows/manual-demo.json): manual trigger → deterministic synthetic snapshot → rule engine → owner digests.
- [API weekday audit](web/workflows/api-daily-audit.json): manual or weekday 08:00 Europe/Paris schedule → read mock CRM API → same rule engine → owner digests.

The JSON is generated directly from the executable engine and fixture source; CI checks reproducibility and executes the actual JavaScript embedded in the Code nodes in a local Node VM harness. The HTTP adapter is tested against a local ephemeral server. Both templates are inactive, with no credential references, external delivery or update/merge node. Import and runtime testing in a real n8n installation remains a deployment step; the Node harness is not a full n8n runtime.

Start the loopback mock REST API with:

```bash
node tools/api.mjs
curl http://127.0.0.1:8765/v1/snapshot
curl http://127.0.0.1:8765/v1/audit
```

See [integration guide](docs/integration.md) for n8n import, credentials boundary, Salesforce-compatible field mapping and production adoption checklist.

## Verification and limitations

24 automated tests cover deterministic generation, all 16 rules, invalid payloads, boundary dates, unique-record KPI reconciliation, deduplication, task routing, refusal of stale/unsafe patches, code parity of both workflows, and actual local REST endpoint requests. See the [Actions](../../actions) run history.

The rule engine uses explicit illustrative stage probabilities and forecast categories, not an out-of-the-box Salesforce policy. Exact duplicate candidates require human review; no fuzzy identity resolution or automatic merge. Contact email checks are syntax only. The mock API is not a production authentication boundary; never expose it publicly or use it with live CRM data. Browser state is ephemeral. The routing digest is a preview with a suggested owner/day deduplication key, not a persistent delivery system. No AI model is used: this is deterministic, explainable workflow automation rather than a claim of autonomous AI governance.
