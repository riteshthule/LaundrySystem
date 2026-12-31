# Clean Laundry
## Master backend handover

Version 1.0 | Implementation baseline for review | 26 December 2026

Prepared for the backend developer or AI coding assistant. This document brings the supplied project brief, architecture, API contract, backend handover and folder guide into one implementation plan. The companion folder contains the machine-readable API and proposed SQLite baseline extracted from the supplied backend handover PDF.

**Status** — Business scope comes from the brief. The technical contract is a proposed baseline. Owner decisions in section 13 remain open. No backend has been implemented or tested by preparing this document.

## 1. Scope and source authority

Build an offline laundry operations application for Clean Laundry, Nanded City, Pune. Staff use one Windows 10/11 computer to manage customers, orders, bills, processing, physical storage, payments, pickup/delivery and reports.

Use this handover as the entry point. For exact HTTP fields and constraints consult `openapi.json` in the companion folder. For the proposed physical schema consult `db/V001__baseline.sql`. The extracted `IMPLEMENTATION.md` records the original behavioral guidance. The original PDFs remain source evidence. Approved owner decisions take precedence when recorded, and must be reflected in the contract, migrations and tests together.

V1 includes local launch, customer search/history, editable service catalogue, multi-line orders, PDF bills, service-specific work queues, 24 fixed slots plus overflow, manual payments, fulfillment, handover, reporting, settings and local backup/restore.

Out of scope are cloud hosting, online booking, mobile apps, multi-computer sync, automatic UPI or payment gateway integration, notifications, payroll, advanced accounting and printer integration. A printer is unnecessary for PDF bills. Staff accounts and permissions are undecided.

## 2. Technical architecture

Use a modular monolith with Java 21, Spring Boot, Gradle and SQLite. Serve HTML/CSS/plain JavaScript and the REST API from the same local origin. Bind to 127.0.0.1 with a configurable port. Package a compatible Java runtime and Windows launcher. Open the browser after successful startup and migrations.

The browser owns drafts, navigation and formatting. Controllers map HTTP to DTOs. Services own validation, calculations, transitions and transaction boundaries. Repositories own SQL and row mapping. SQLite stores durable records. PDF rendering reads bill snapshots. Backup coordination owns consistent local copies and controlled restore.

Keep mutable data outside the installation folder, for example `%LOCALAPPDATA%\CleanLaundry\data\`. Store logs and backups in separate local locations. Use versioned migrations and test upgrades on a copy of existing data. Choose and document a PDF library suitable for distribution.

## 3. Suggested project layout

```text
clean-laundry/
  build.gradle, settings.gradle, gradlew.bat, gradle/wrapper/
  src/main/java/com/cleanlaundry/
    CleanLaundryApplication.java
    common/, config/, customer/, catalogue/, order/
    workflow/, storage/, billing/pdf/, payment/, fulfillment/
    dashboard/, reporting/, settings/, backup/, history/
  src/main/resources/
    application.yml
    db/migration/
    static/index.html, static/css/, static/js/
  src/test/java/com/cleanlaundry/
  src/test/resources/fixtures/
  docs/api/, docs/database/, docs/decisions/, docs/testing/
  packaging/windows/, scripts/
```

Within a feature use controller, service, repository, model and dto subpackages when useful. Keep feature rules close to their owner. Use `static/js/api/` for HTTP calls, `pages/` for screens, `components/` for reusable UI and `utils/` for formatting. Include build, run and test scripts and a README with exact commands.

## 4. Business flow

1. Find or create a named customer. Name is required; mobile, address and notes are optional. Warn about likely duplicates while allowing shared phone numbers.
2. Add one or more service lines with description, quantity, unit and instructions. Enter the expected handover time and fulfillment choice.
3. Request a server quote. Review the applied rates and total. Save the same draft with its quote fingerprint and retry key.
4. Create the order, item/task snapshots, bill and matching fulfillment jobs in one transaction. Return the saved order and provide the PDF bill.
5. Staff complete eligible item tasks. Show queues by task type and due time. Assign packages to fixed or custom locations and retain movements.
6. Record manual payments as received. Track pickup/delivery independently. Hand over eligible packages and release their active storage assignments.
7. Search history and review billed sales, collections and outstanding balances for the selected period.

## 5. API conventions

The companion OpenAPI file defines the precise request/response schemas and route parameters. All paths below are relative to the local origin. Use JSON and camelCase. PDF returns `application/pdf` and CSV returns `text/csv`.

- IDs and versions are positive integers within JavaScript's exact integer range. Money is integer INR paise, so 7000 means INR 70.00. Quantities are positive decimal strings with up to three fractional digits.
- Input timestamps include an ISO 8601 offset. Store and return UTC with millisecond precision. Convert dates using the configured shop timezone, proposed Asia/Kolkata. Report dates are local YYYY-MM-DD with an exclusive end.
- List pages use page 0 by default, size 25, and size 1–100. Return `items`, `page`, `size`, `totalElements`. Unpaged lists return arrays. Required response properties remain present when nullable.
- Return 200 for reads/actions and 201 for creates. Return 400 `VALIDATION_ERROR` with `fieldErrors` keyed by JSON paths, 404 `NOT_FOUND`, 409 for conflicts and 500 `INTERNAL_ERROR` for unexpected failures. A quote conflict includes `quote`.
- PUT replaces editable fields. Omitted optional fields become null. Reject unknown write properties, invalid enums and client-supplied totals. Proposed length limits are in the API schema and source handover.

## 6. HTTP route catalogue

Customers
- GET `/api/customers` with q, page, size. POST `/api/customers` with CustomerWrite.
- GET and PUT `/api/customers/{id}`. GET `/api/customers/{id}/history` with page, size.

Catalogue and workflows
- GET `/api/services` with active, at. POST `/api/services`. PUT `/api/services/{id}`.
- GET and POST `/api/services/{id}/rates`. GET and PUT `/api/services/{id}/workflow`.

Orders and bills
- POST `/api/orders/quote` with OrderDraft. POST `/api/orders` with OrderCreate.
- GET `/api/orders` with q, from, to, progress, paymentStatus, page, size. GET `/api/orders/{id}`.
- GET `/api/orders/{id}/bill.pdf` returns the historical bill PDF.

Tasks and storage
- GET `/api/tasks` with taskType, status, dueBefore, page, size.
- POST `/api/tasks/{id}/start`, `/complete`, `/skip` with the latest expectedVersion. Complete may include notes; skip requires reason.
- POST `/api/orders/{id}/packages`. GET `/api/storage` with q. POST `/api/storage/locations` with description.
- POST `/api/storage/assignments`. POST `/api/storage/assignments/{id}/move` or `/release`. GET `/api/packages/{id}/storage-history`.
- POST `/api/packages/{id}/handover` with handedOverAt and expectedVersion.

Payments and fulfillment
- GET and POST `/api/orders/{id}/payments`. POST `/api/payments/{id}/reverse` only after owner approval.
- GET `/api/fulfillment` with kind, status, from, to. POST `/api/orders/{id}/fulfillment`.
- POST `/api/fulfillment/{id}/transition` with status, completedAt when completing, notes and expectedVersion.

Dashboard, reports and operations
- GET `/api/dashboard`. GET `/api/reports` and `/api/reports/export.csv` with from, to, groupBy.
- GET and PUT `/api/settings`. GET and POST `/api/backups`. POST `/api/backups/restore` with backupId and confirmed true.

## 7. Core DTOs and integration behavior

CustomerWrite has name plus optional mobile, address and notes. CustomerDetail adds id, customerCode and timestamps. CustomerHistory contains paged orders and customer-wide billed, paid and outstanding totals.

ServiceWrite has code, name, optional nameMr, defaultUnit, pricingMode, active and optional notes. ServiceDetail adds id, currentRate and workflowVersion. RateWrite has ratePaise, effectiveFrom, optional effectiveTo and notes. WorkflowWrite has steps with sequenceNo, taskType, required and optional durationMinutes.

OrderDraft has customerId, dueAt, fulfillmentType, notes, items and fulfillment. Each item has serviceId, description, quantity, unit, optional appliedRatePaise and instructions. OrderCreate adds requestKey and quoteFingerprint. OrderQuote returns priced items, subtotalPaise, adjustments, totalPaise and quoteFingerprint.

OrderSummary includes id, orderNumber, customerId, customerName, createdAt, dueAt, progress, dueIndicator, totalPaise, paidPaise, outstandingPaise and paymentStatus. OrderDetail adds version, fulfillmentType, notes, items with tasks, bill, packages, payments, fulfillmentJobs and history.

Use Unit values KG, PIECE, PAIR, SET, CUSTOM. PricingMode values are FIXED, STARTING, MANUAL. FulfillmentType values are SHOP, PICKUP, DELIVERY, BOTH. PaymentMethod is CASH or UPI. See OpenAPI for the full enum and nullable field dictionary.

Mutations of existing orders carry expectedVersion, including child actions. Resolve the parent order and compare the version in the transaction. Increment only on success and append history. A stale version returns 409 STALE_VERSION with no partial writes. Reload OrderDetail before another mutation.

For create order and payment/reversal, persist a request key and normalized payload hash. Check existing keys before version checks. An identical retry returns the original resource identity with current readable state. A changed payload returns 409 REQUEST_KEY_CONFLICT. Keep the same body and key after an unknown outcome.

## 8. Pricing and billing

FIXED resolves the rate effective at creation. STARTING and MANUAL require an explicit appliedRatePaise after the pricing policy is approved. Do not infer a minimum for STARTING. Require a published workflow and valid pricing configuration for selectable services.

Rate intervals are start-inclusive and end-exclusive. Reject overlaps. A new later rate may close the preceding open interval. Publish a new workflow version atomically and retain old versions for existing orders.

Use exact decimal or checked integer arithmetic. Store quantity_scaled and quantity_scale from 0 to 3. Proposed rounding is half-up to paise per line. Sum rounded lines and apply only approved signed adjustments. Reject overflow and negative totals. PIECE, PAIR and SET use whole quantities under the proposed policy.

Quote performs no writes and reserves no numbers. Fingerprint the normalized priced draft and relevant rate/workflow versions. Reprice at save. If changed, return 409 QUOTE_CHANGED with the full new quote for review. Allocate customer/order/bill numbers transactionally using approved formats and reset periods.

Save bill business, customer and line snapshots. A later rate, customer or settings change must not alter an issued bill. Regenerate PDF from the snapshot. Label any current payment display with its as-of time. Keep bill revisions and completed-order edits disabled until a policy is approved.

Example only — 2.5 kg at 7000 paise plus 4 pieces at 1500 paise gives 17500 + 6000 = 23500 paise. A 10000-paise receipt leaves 13500 outstanding.

## 9. Processing, storage and fulfillment

Copy the published workflow steps into tasks for each order item. Pressing-only work must not create washing tasks. Wash-and-press uses its configured sequence. Shoes may need 36–48 hours of natural drying, subject to owner confirmation. Schedule timed steps backwards from dueAt and flag infeasible schedules.

Start a PENDING task only when earlier required steps are complete. Complete an IN_PROGRESS task when eligible and its configured duration has elapsed. Skip only optional tasks with a reason. Completed/skipped tasks are read-only until a correction policy exists.

Derive PENDING, IN_PROGRESS, READY and HANDED_OVER from tasks and handover. READY requires all required tasks complete. DUE_SOON uses the configured warning window; OVERDUE applies past dueAt to open orders. Payment and storage remain independent of readiness.

Seed fixed slots A1–A4 through F1–F4. Fixed slots allow one active assignment. Custom locations may be shared. A package can span locations and contain quantities from multiple order items. Reject cross-order allocations and totals exceeding the ordered quantity.

Move by releasing the old assignment and inserting a linked new assignment atomically. Release records a reason and retains history. Handover checks readiness and allocations, then releases only the selected package's active assignments. Proposed baseline requires all order quantities allocated and ready before the first handover. Partial handover requires approval.

SHOP has no jobs, PICKUP one pickup job, DELIVERY one delivery job and BOTH one of each. Track planned/actual times and contact/address snapshots. Normal job transitions are PENDING to IN_PROGRESS to COMPLETED. Completion requires completedAt and does not automatically hand over packages. Cancellation remains disabled pending approval.

## 10. Payments and reports

Record manual CASH/UPI receipts with positive amountPaise, receivedAt, optional reference/note, requestKey and expectedVersion. Under the proposed no-credit policy reject overpayment. Paid is the sum of signed entries. Outstanding is bill total less paid. A zero-total bill is PAID, otherwise derive UNPAID, PARTIAL or PAID.

Keep receipts immutable. If approved, a reversal creates a full opposite entry referencing the original receipt, with a reason. Allow at most one reversal per receipt. A reversal does not represent a refund. Credit, refunds, discounts, tax and other adjustments remain disabled until approved.

Report billed sales by bill issuedAt and collections by payment receivedAt. Outstanding as of the exclusive end is bills issued before cutoff less receipts for those orders before cutoff. Count orders billed in range. Support DAY, WEEK, MONTH, YEAR, SERVICE and CUSTOMER grouping. Service rows sum bill lines and have null collections/outstanding until an allocation policy exists.

Use stable IDs for customer/service grouping. Convert an inclusive date-picker end to the next local day for the API. CSV must match the current filters and grouping. Confirm week start and timezone with the owner.

## 11. Database contract

Use the companion SQL as a proposed migration baseline. Apply it once through a versioned migration runner. Enable SQLite foreign keys on every connection. Map snake_case SQL columns to camelCase API DTOs. Use integer paise, scaled integer quantities and fixed-precision UTC timestamps. Test migrations against a copy before upgrading live data.

| Tables | Purpose and important relationships |
| --- | --- |
| customers | Unique customer_code, name, optional contact and notes, timestamps. |
| services, service_rates | Stable service code, pricing mode and effective-dated rate history. |
| workflow_templates, workflow_steps | Versioned service workflows with one active version and unique step sequences. |
| number_sequences | Transactional public numbering by name and period. |
| orders, order_items | Customer and due time, version and request key; items snapshot units, quantities, rates and workflow references. |
| order_tasks | Copied item steps, status, duration, planned and actual times. |
| packages, package_items | Physical bundles and quantities allocated from items of the same order. |
| storage_locations, storage_assignments | Fixed/custom locations and dated assignments with previous-assignment links. |
| bills, bill_lines, bill_adjustments | One issued bill per order, immutable business/customer/line snapshots and approved adjustments. |
| payments | Signed receipt entries, retry keys and optional correction reference. |
| fulfillment_jobs | One job per order and kind, planned/actual times and contact snapshots. |
| history_events | Append meaningful changes with entity, event time and structured details. |
| app_settings, backup_runs | Validated settings groups and backup/restore results. |

Enforce unique public numbers, same-order relationships and fixed-slot exclusivity. A package can have multiple locations. Enforce aggregate package allocations in the transaction. Index customer lookup, order dates/due times, task queues, active assignments, payment and bill dates, and history. Preserve financial records and movement history.

## 12. Frontend integration

| Screen | Backend interaction |
| --- | --- |
| Dashboard | GET dashboard, tasks and fulfillment. Show refresh time and link counts to filtered lists. |
| Customers | Search, create, edit and load history. Return a newly created customer ID to the open order draft. |
| New order | Load active services, quote draft, then save with fingerprint and request key. Invalidate quote after edits. Open bill PDF after save. |
| Orders / details | Search and filter orders. Show items, tasks, bill, packages, payments, jobs and history. |
| Pending work | Filter tasks by type/status/due time. Start, complete or skip eligible tasks. Explain blocked actions. |
| Storage / ready | Display 24 fixed slots and custom locations. Assign, move or release. Hand over ready packages after confirmation. |
| Payments | Load balance and receipts. Record cash/UPI. Show reversal only if approved. |
| Pickup / delivery | Load jobs, plan and transition them. Completion leaves package handover separate. |
| Reports | Apply local date range and grouping. Export the same selection as CSV. |
| Services / settings | Edit catalogue, publish rates/workflows, manage business settings and local backups. |

Keep drafts and formatting in the browser. Use server totals and eligibility. Show loading, empty, validation, conflict and offline states. Preserve input and list filters on error or back navigation. Disable duplicate submissions while busy. Map fieldErrors to controls and use readable status text. After a successful child action, reload order detail for its new version. On a conflict, retain context and ask staff to review refreshed data. On an unknown outcome, retry keyed writes with the same body and key; reload before repeating other actions.

Use keyboard navigation and focus return for dialogs. Test the desktop layout at 1366 × 768 and 125% scaling. Keep the shell visible if the local backend is unavailable.

## 13. Owner decisions before production

Record each answer, approver and date in `docs/decisions/`. These proposals are not signed-off business rules.

| ID | Decision |
| --- | --- |
| D01 | Shared workstation, separate staff accounts and permissions. |
| D02 | Named versus guest customers; individual garments versus groups/packages; partial handover. |
| D03 | Complete rate card, Marathi names, units, variable pricing and extra charges. |
| D04 | Exact task sequences, duration, due-date calculation and shoe drying time. |
| D05 | Payment timing, partial/advance payments, credit, overpayment, refunds, reversals and cancellations. |
| D06 | Discounts, GST/tax treatment, rounding and legal invoice requirements. |
| D07 | Business address, phone, footer, customer/order/bill numbering formats and reset period. |
| D08 | Pickup/delivery charges and required contact/address details. |
| D09 | Editing completed orders, bill revisions and corrections. |
| D10 | Week start, timezone and report definitions. |
| D11 | Target PC, backup destination, schedule, retention and missed-run behavior. |

Draft rates from the brief are washing INR 70/kg, dry cleaning INR 70/piece, pressing INR 15/piece, bedsheets INR 100/kg, saree INR 250+ depending on type, sweater INR 150/piece, shoes INR 200 with pair basis to confirm, and blanket variable by size. Verify all against the complete rate card. Do not seed these as production prices.

Until decisions are recorded, use the proposed named-customer/no-credit baseline for development, with illustrative fixtures only. Keep unapproved adjustments, refunds, reversals, cancellations, partial handover and completed-order edits disabled. Do not invent numbering formats or business invoice details. Configure approved values before production billing.

## 14. Backup, restore and Windows delivery

Manual backup creates a consistent SQLite copy with schema version and bill data. Use a supported SQLite backup mechanism or stop writes and checkpoint before copying. Scheduled backups run only while the app is running and after the owner approves schedule and retention. Record run status, timestamps and destination.

Restore requires a successful backup ID and explicit confirmation after showing its timestamp. Validate the backup and schema compatibility, stop writes, preserve the current database, restore and reopen, verify records and record the outcome. Keep the previous copy recoverable on failure. Test restoration into a separate directory first.

Deliver a Windows launcher and packaged runtime, local installation/update instructions, backup/restore guide and staff guide. Open the local UI after the backend is ready. Show a clear startup error if the port or data directory is unavailable. Verify launch, restart and core operations with internet disconnected on the shop PC.

## 15. Implementation milestones

1. **Confirm and design** — Review open decisions, schema and screen flows. Record approvals and deviations.
2. **Foundation** — Create Gradle project, local Spring Boot startup, static UI shell, SQLite migrations and isolated tests. Verify restart persistence.
3. **Customers and catalogue** — Implement search/history, service metadata, rate intervals and workflow versions.
4. **Orders and billing** — Implement quote/save, numbering, snapshots, retry handling and PDF output.
5. **Processing** — Generate item tasks, enforce sequences and timing, show queues and due indicators.
6. **Storage** — Seed 24 slots, allocate packages, move/release and retain history.
7. **Payments and fulfillment** — Record receipts, balances, jobs and package handover.
8. **Reporting and settings** — Implement summaries, CSV, business settings and approved preferences.
9. **Recovery and release** — Verify backup/restore, Windows packaging, offline operation and owner acceptance.

For each milestone, state the objective, files, tests and completion criteria. Inspect the repository first. Run tests and report actual results. Preserve working features. Explain migration and backup implications before changing existing data. Update the contract, decisions and fixtures when behavior changes.

## 16. Acceptance checklist

| Area | Evidence required |
| --- | --- |
| Customers | Blank name rejected; shared phone allowed; search and history work. |
| Catalogue | Rate overlap rejected; a new rate/template leaves old bills and tasks unchanged. |
| Orders | Mixed-unit quote is correct; invalid quantities/units fail; quote writes nothing; retry creates one order; failed save rolls back all records. |
| Billing | PDF opens without printer or internet and retains original business/customer/line snapshots. |
| Workflow | Pressing-only skips washing; required steps cannot be skipped; timed drying cannot finish early; due indicators match the clock. |
| Storage | Fill 24 slots, reject competing allocation, use overflow and multiple locations, retain moves. |
| Handover | Reject unready or unallocated orders; release only handed-over package locations. |
| Payments | Partial then final receipt reconciles; duplicate retry does not duplicate payment; overpayment rejected under baseline policy. |
| Fulfillment | Correct job kinds and transitions; completion does not hand over a package. |
| Reports | Day/week/month/year and custom ranges reconcile to bills and receipts; CSV matches screen. |
| Recovery | Restore a test copy and compare totals/history; failed restore preserves prior data. |
| Release | Windows offline launch and restart succeed; test loading/error/conflict UI states and record defects. |

Use unit tests for rules, HTTP/controller tests for DTOs and isolated SQLite integration tests for constraints and rollback. Record actual results and environment. Owner acceptance remains pending until tested on the target computer.

## 17. Companion files and handover instruction

The `Clean_Laundry_Backend_Contracts` folder contains `openapi.json`, `db/V001__baseline.sql`, `IMPLEMENTATION.md`, `tests/ACCEPTANCE.md`, `tests/order-fixture.json`, `tests/test_baseline.py` and `README.md`. These were extracted from the embedded attachments in the supplied backend handover PDF. The SQL and API are proposals for review, and the tests are reference checks, not evidence of a running backend. From the companion folder, run `python -m unittest discover -s tests -v` with Python 3.

Suggested instruction for the coding assistant

> Read this master handover and the companion contracts. Inspect the repository, identify the next incomplete milestone and implement it using Java 21, Spring Boot, Gradle and SQLite. Keep the local frontend compatible with the API. Record unresolved owner decisions, run relevant tests and report files changed and actual results. Do not introduce unapproved business policies.

## 18. Frontend integration examples

The following IDs, prices and timestamps are test fixtures. They do not establish production policy. The frontend sends the draft to `POST /api/orders/quote`.

```json
{
  "customerId": 12,
  "dueAt": "2026-12-28T12:00:00+05:30",
  "fulfillmentType": "SHOP",
  "notes": "Separate white garments",
  "items": [
    {"serviceId": 1, "description": "Clothes",
     "quantity": "2.5", "unit": "KG"},
    {"serviceId": 3, "description": "Shirts",
     "quantity": "4", "unit": "PIECE"}
  ],
  "fulfillment": []
}
```

The response supplies priced items, totals and an opaque quoteFingerprint. On save, send the identical draft to `POST /api/orders` with that fingerprint and a new requestKey. Keep the same key and body if the outcome is unknown. A changed quote requires staff review.

Example payment to `POST /api/orders/101/payments`

```json
{
  "amountPaise": 10000,
  "method": "CASH",
  "receivedAt": "2026-12-26T14:30:00+05:30",
  "reference": null,
  "note": "Advance",
  "requestKey": "example-receipt-001",
  "expectedVersion": 3
}
```

For a bill of 23500 paise with no previous receipts, the returned balance is

```json
{
  "totalPaise": 23500,
  "paidPaise": 10000,
  "outstandingPaise": 13500,
  "paymentStatus": "PARTIAL"
}
```

The payment endpoint wraps the balance with the payment record. Reload order detail for the next version. Other child actions follow the same version rule. Task actions return `{task, order}` and handover returns `{package, order}`.

## 19. Baseline choices to review

- The brief permits a due time if used. API v2 proposes required dueAt. Confirm this before finalizing the order form.
- The architecture describes fulfillment with several business labels. API v2 models pickup and delivery as jobs with PENDING, IN_PROGRESS and COMPLETED states. Use job kind and status for display labels, and keep package handover separate.
- API v2 proposes named customers, whole quantities for PIECE/PAIR/SET, half-up line rounding, no credit and full allocation before the first handover. Obtain owner decisions before treating these as production rules.
- The extracted SQL is a starting migration. Validate cross-row rules such as overlapping rates and total package allocations in services within transactions. Review the SQL and DTOs together before the first release.
- The companion README refers to the original reference PDF. Use this master document and the supplied source PDFs for reading; the extracted companion folder contains the machine files and tests.

### Source map

- `Clean_Laundry_Main.pdf` — business goals, scope, initial rates and open questions.
- `CLEAN_LAUNDRY_Architecture.pdf` — modular architecture, workflows and proposed data model.
- `Clean_Laundry_Standalone_API_v2.pdf` — HTTP shapes, state rules, UI bindings and acceptance scenarios.
- `Clean_Laundry_Backend_Handover.pdf` — detailed API dictionary, transaction guidance and embedded contracts.
- `Clean_Laundry_Developer_Folder_Guide.pdf` — suggested project organization and feature ownership.
