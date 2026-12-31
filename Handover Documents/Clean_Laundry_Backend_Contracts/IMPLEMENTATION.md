# Clean Laundry backend implementation guide

Contract version 2.0.0. Local, single-computer v1 application. The API contract is a proposed implementation baseline. Approved owner decisions override proposed policies after the contract, migrations and tests are updated together.

## Files and precedence

* `openapi.json` defines exact HTTP paths, methods, query parameters, status codes, JSON property types, required fields and nullable fields.
* `db/V001__baseline.sql` is the proposed physical SQLite baseline from the supplied database document. Apply once on a new database through a versioned migration runner. Do not run it again on an existing database.
* This guide defines behavior that JSON Schema cannot express. The PDF provides the readable reference and UI bindings.
* `tests/` contains runnable baseline checks and a route acceptance matrix. No backend is included.
* UI/UX Integration Specification v2.0 replaces the earlier UI specification. The project brief, SRS, architecture and database design provide the underlying business scope. Unapproved rules remain disabled.

## Runtime and module ownership

Use Java 21, Spring Boot, Gradle, SQLite and local static HTML/CSS/JavaScript. Serve UI and API from the same local origin. Bind to 127.0.0.1 with a configurable port. Place mutable data in a local application-data directory, outside the installation directory. Open the UI only after startup and migrations succeed. On failure show a local startup message.

Suggested modules under com.cleanlaundry are customer, servicecatalog, order, workflow, storage, billing, payment, fulfillment, reporting, settings, backup, history and common. Controllers map HTTP to DTOs. Services own rules and transaction boundaries. Repositories map SQL rows. The browser never reads database rows directly. Use separate DTOs for writes and reads.

## Common wire rules

All JSON names and types come from OpenAPI. Required response properties are present even when nullable. Optional write fields may be omitted or null. PUT replaces editable fields, with omitted optional values set to null. Reject unknown write fields. Validate nonblank strings after trimming. IDs and versions are positive integers; money is integer paise. Quantity is a positive decimal string with at most 3 fractional digits. Preserve mobile numbers as text. Do not accept client-calculated totals.

Timestamp input must include an offset. Normalize to UTC with exactly three fractional digits on output and in SQLite, for example 2026-12-26T08:30:00.000Z. Convert local date ranges using the configured shop timezone, proposed Asia/Kolkata. Date ranges are half-open. Numeric wire limits are 9007199254740991 in absolute value; check intermediate arithmetic and SQLite capacity. Proposed text limits are in the PDF.

Return 400 VALIDATION_ERROR with fieldErrors keyed by request paths for invalid data, 404 NOT_FOUND for missing records, 409 for state/version/key/quote conflicts, and 500 INTERNAL_ERROR for unexpected failures. A quote conflict includes the full OrderQuote under quote. Return 200 for actions and reads, 201 for created resources. Identical keyed create retries return the original resource identity and its current readable state with 201. Return empty arrays for empty collections.

## Persistence and transactions

Enable SQLite foreign keys on every connection. Run the baseline once on a new database and record the migration version using the chosen migration runner. Back up existing data before upgrades and test migrations against a copy. Seed only the 24 fixed slots in the baseline. Configure business details, numbering and approved catalogue/workflows before production billing. Do not seed unapproved prices.

Use short write transactions. SQLite serializes writers; handle a busy write with a bounded retry or return a conflict after re-reading state. For order mutations, read the parent order inside the transaction, compare expectedVersion and update version only when the mutation succeeds. A conditional update on id and version must affect exactly one row. Roll back the entire transaction on failure. Resolve a task, assignment or package to its parent order before checking the version.

For order creation and payment receipts/reversals, check the stored request key before checking the version. Compare a deterministic hash of the normalized request, including action and target where applicable. Same key and same request returns the original resource. Changed request with the same key returns 409 REQUEST_KEY_CONFLICT. Store key and hash in the same transaction as the resource. Do not generate a second record after a timeout. For non-keyed actions, clients reload the affected record before retrying.

## Customers and catalogue

Create customerCode using number_sequences inside the customer transaction. Search name, mobile and code. Shared phones are permitted. History returns a paged order list plus totals for the entire customer. Customer edits never rewrite bill snapshots.

Service code is unique and stable. Deactivate a used service rather than deleting it. Rates use inclusive effectiveFrom and exclusive effectiveTo. Reject overlapping intervals. Inserting a later rate closes the immediately preceding open interval at the new start. Reject conflicts with future intervals. Rate history sorts by effectiveFrom descending.

Publish a workflow by allocating the next service version, inserting immutable steps and deactivating the previous template in one transaction. Require unique positive sequence numbers, at least one required step and nonnegative duration. Sort steps by sequenceNo. Activation requires an approved workflow and valid pricing configuration. Exact routes and timings require owner approval.

## Quote and order creation

Validate the customer, due time, fulfillment kinds, active services and units. Require at least one item. For FIXED use the rate effective at the order timestamp. For approved STARTING/MANUAL require appliedRatePaise. Do not infer a minimum for STARTING until approved. Reject absent rates or templates. PIECE, PAIR and SET use whole quantities under the proposed policy.

Convert quantity to quantity_scaled and quantity_scale, scale 0 to 3. Calculate round-half-up(quantity_scaled * rate_paise / 10^quantity_scale) per line, then sum. Use exact decimal or checked integer arithmetic. Apply only approved signed adjustments. Reject negative totals and overflow. Quote writes nothing and reserves no numbers. Fingerprint the normalized priced draft, including rate and workflow versions. The token is opaque to the client.

On save, first check requestKey. Revalidate and reprice the draft. If the fingerprint differs, return 409 QUOTE_CHANGED with a complete fresh quote. In one transaction allocate order and bill numbers, insert the order with version 1, item snapshots, task snapshots, immutable bill and lines, approved adjustments, matching fulfillment jobs and history. Roll back all records and number allocation on failure. Return OrderDetail.

Use the approved numbering formats and period. number_sequences has a row per name and period_key; allocate and increment within the same transaction. GLOBAL uses a single period key, YEAR uses the shop-local year. Proposed format tokens are {seq} and {year}. Do not invent production formats. Never derive public numbers from database IDs.

## Task and order progress

Create one task per template step per order item. Copy required, sequence, type and duration. Schedule timed steps backwards from dueAt when durations are configured. Flag infeasible schedules for review. Shoe natural drying has a proposed 36-48 hour duration. Do not complete timed drying before elapsed duration unless an exception policy is approved.

Start requires PENDING and all earlier required steps COMPLETED. Set startedAt and IN_PROGRESS. Complete requires IN_PROGRESS and eligible predecessors; set completedAt and COMPLETED. Skip only optional tasks with a reason, from PENDING or IN_PROGRESS. Completed and skipped tasks are read-only. Append history and increment the parent version in the same transaction. Return {task, order}.

Derive order progress. PENDING means no work has started. IN_PROGRESS means work has started and required tasks remain. READY means all required tasks are complete and handover is not complete. HANDED_OVER requires all ordered quantities to be accounted for and all packages handed over. Storage and payment do not determine readiness. Due indicators use shop time and dueAt; exclude handed-over orders from alerts. DUE_SOON applies within dueSoonMinutes, OVERDUE after dueAt.

## Packages and storage

Create packages with unique labels per order and at least one allocation. Each allocation must reference an item of the same order. Convert quantity exactly to the order item scale; reject unrepresentable values. Sum all allocations for each item and reject quantities above the ordered amount. Do not change item quantities after issue in the baseline.

Assign only active locations to packages not handed over. A fixed slot permits one active assignment. A custom location may be shared. A package may have multiple locations. In a transaction check the parent version and availability, insert the assignment, append history and increment version. Return 409 STATE_CONFLICT if occupied. Move releases the old active assignment and creates a new one with previousAssignmentId pointing to the old record. Require the same package. Release requires reason and retains history.

Handover requires all required tasks for the package to be complete. Under the proposed no-partial-handover policy, all order quantities must be allocated and ready before the first package handover. Record handedOverAt and release only that package's active assignments. Check payment restrictions only after owner approval. A job completion never automatically hands over packages. Return {package, order}.

## Payments and fulfillment

PaymentWrite requires positive amountPaise, CASH or UPI, receivedAt, requestKey and expectedVersion. Under the proposed no-credit policy reject amounts greater than outstanding. Sum valid signed entries for paid and subtract from bill total for outstanding. Zero total is PAID. Otherwise zero paid is UNPAID, paid below total is PARTIAL and equal is PAID.

Insert payment, update order version and append history atomically. A reversal is disabled until approved. If enabled, create a full opposite signed entry referencing the original positive receipt on the same order, require a reason and prevent a second reversal. Do not treat a reversal as a refund. Return {payment, balance}. Keep original entries.

SHOP has no fulfillment jobs, PICKUP has one pickup, DELIVERY one delivery and BOTH one of each. Job address, contact and plannedAt are nullable on the wire pending owner policy. Reject duplicate or incompatible kinds. Normal transitions are PENDING to IN_PROGRESS to COMPLETED. Completion requires completedAt. Cancellation remains disabled until approved. Snapshot contact/address, preserve history and update parent version.

## Reports, settings and backup

Report from/to are local dates with exclusive to. Billed sales sum bill totals by issuedAt in range. Collections sum signed payments by receivedAt in range. Outstanding as of cutoff uses all bills issued before to less payments received before to for those orders. Count orders billed in range. Service grouping sums bill lines; return null collections and outstanding without an allocation policy. Customer grouping uses stable customer IDs. Time group keys identify local periods. Confirm week start before enabling weekly reporting. Export the same applied range and grouping to CSV, using INR amounts with two decimals.

Settings groups are business, locale, numbering, workflow and backup. Require business name before billing. Locale currency is INR. Numbering and backup may be null before setup. The proposed backup schedule is OFF or DAILY at localTime HH:mm while the app runs. Confirm retention, destination and missed-run behavior before enabling. Store each group as JSON in app_settings. Updating settings does not change issued bills.

Create consistent backups with a supported SQLite backup mechanism or controlled stop/checkpoint. Never copy a changing database file. Include schema version and bill data. Track RUNNING, SUCCESS or FAILED. Restore requires confirmed:true and a successful backupId. Validate compatibility, stop writes, preserve the current database, restore and reopen, verify integrity and record the outcome in the restored database. Preserve a recoverable previous copy on failure. UI reloads after restart.

## Delivery checklist

Implement and test modules incrementally: foundation, customers/catalogue, orders/billing, tasks, storage, payments/fulfillment, reporting, settings/recovery. Run the included baseline tests and implement the HTTP acceptance cases in tests/ACCEPTANCE.md. Build controller and service tests using isolated SQLite databases. Verify offline Windows launch and restore on a copy. Record actual results and unresolved defects.

## Owner decisions

Confirm staff access, guest customers, garment/package granularity, complete rate card and Marathi labels, workflow timing, payment timing, credit/refunds/reversals, discounts/tax/rounding, business identity and numbering, delivery charges, partial handover, completed edits, report week boundary and backup schedule/retention/destination. Keep unapproved features disabled. Record the approver and date and update this contract and migrations when decisions change persisted behavior.

