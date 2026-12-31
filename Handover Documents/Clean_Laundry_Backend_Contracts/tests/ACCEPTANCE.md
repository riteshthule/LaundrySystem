# HTTP acceptance matrix

Run against a fresh isolated SQLite test database and a locally running backend. These are acceptance cases for the implementation, not claims that a backend has already passed them. Reset the database between independent cases. Use OpenAPI response schemas to validate every successful and error response.

## Fixture setup

Create a named customer, approved test business/numbering settings, two active services with effective rates and published workflows. Use washing KG at 7000 paise and pressing PIECE at 1500 paise. Publish WASHING then NATURAL_DRYING for washing and PRESSING only for pressing. Set test durations explicitly. Use a controllable clock. Refer to returned IDs and versions as C, S, O, T, P, L and V. Values are test data only.

## Customers and catalogue

| Request | Expected result |
|---|---|
| POST /api/customers with name blank | 400, fieldErrors.name, no row |
| POST /api/customers with name and mobile | 201 CustomerDetail; public code assigned |
| GET /api/customers?q=mobile&page=0&size=25 | 200 page with matching customer |
| PUT /api/customers/{id} | 200 updated detail; existing bill snapshot unchanged |
| GET /api/customers/{id} | 200 detail; unknown ID 404 |
| GET /api/customers/{id}/history | 200 page and totals scoped to customer |
| POST second customer with same mobile | 201; shared phone permitted |
| POST /api/services with valid ServiceWrite | 201 service; duplicate code 409 |
| GET /api/services?active=true&at={timestamp} | 200 list with effective rate or null |
| PUT /api/services/{id} | 200 metadata updated; old bills unchanged |
| POST /api/services/{id}/rates | 201 interval; overlap 409; open predecessor closes atomically |
| GET /api/services/{id}/rates | 200 page, newest effectiveFrom first |
| PUT /api/services/{id}/workflow | 200 new version; duplicate sequence 400 |
| GET /api/services/{id}/workflow | 200 active template; absent template 404 |

## Orders and bills

| Request | Expected result |
|---|---|
| POST /api/orders/quote with mixed fixture | 200; 17500 + 6000 = 23500, no writes |
| POST quote with quantity "0", "1.0001" or incompatible unit | 400 with item field path |
| POST quote with inactive service or absent workflow | 409 state conflict; no writes |
| POST /api/orders with unchanged draft, key and fingerprint | 201 OrderDetail; one bill, tasks, history, version 1 |
| Repeat same order key and body | 201 same order identity, no duplicate |
| Repeat key with changed body | 409 REQUEST_KEY_CONFLICT |
| Change effective rate before save | 409 QUOTE_CHANGED with complete new quote; no order |
| Force bill insert failure in test transaction | No order, items, tasks, bill or consumed sequence committed |
| GET /api/orders?q={number}&progress=READY | 200 filtered page; newest first |
| GET /api/orders/{id} | 200 detail with all collections and version |
| GET /api/orders/{id}/bill.pdf | 200 application/pdf; opens without printer |
| Change service rate and business details, re-fetch PDF | Original issued values remain unchanged |

## Work and storage

| Request | Expected result |
|---|---|
| GET /api/tasks?taskType=PRESSING | 200 page with parent IDs and version |
| POST /api/tasks/{id}/start with expectedVersion V | 200 task IN_PROGRESS, order version V+1 |
| Start a task before required predecessor completes | 409, no changes |
| POST /api/tasks/{id}/complete | 200 COMPLETED with completedAt; early timed drying 409 |
| POST /api/tasks/{id}/skip with reason | Optional task 200 SKIPPED; required task 409 |
| POST /api/orders/{id}/packages | 201 package; over-allocation or cross-order item rejected |
| GET /api/storage | 200 list includes 24 fixed locations and occupancy |
| POST /api/storage/locations | 201 CUSTOM location; blank description 400 |
| POST /api/storage/assignments | 201 active assignment; occupied fixed slot 409 |
| POST /api/storage/assignments/{id}/move | 201 new assignment linked to released original |
| POST /api/storage/assignments/{id}/release | 200 released assignment with history |
| GET /api/packages/{id}/storage-history | 200 ordered entries with locationDescription |
| POST /api/packages/{id}/handover | 200 package and order; only its active locations released |
| Handover before required work or allocation complete | 409; all assignments unchanged |
| Two writes using the same parent version | One succeeds, other 409 STALE_VERSION |

## Payments and fulfillment

| Request | Expected result |
|---|---|
| POST /api/orders/{id}/payments with 10000 CASH | 201; paid 10000, outstanding 13500, PARTIAL |
| Repeat same receipt key and body | 201 same payment; no duplicate |
| New key and 13500 UPI | 201; paid 23500, outstanding 0, PAID |
| Amount 0 or negative | 400 |
| Amount exceeds outstanding | 409 under proposed no-credit policy |
| GET /api/orders/{id}/payments | 200 entries and current balance |
| POST /api/payments/{id}/reverse | 409 while disabled; approved mode appends exact opposite once |
| POST /api/orders/{id}/fulfillment | 201 matching kind; duplicate kind 409 |
| GET /api/fulfillment?kind=DELIVERY | 200 jobs with order context |
| POST /api/fulfillment/{id}/transition | PENDING to IN_PROGRESS to COMPLETED; missing completedAt 400 |
| Complete delivery | No package handover or automatic payment |

## Reports and administration

| Request | Expected result |
|---|---|
| GET /api/dashboard | 200 counts and financials for shop-local today |
| GET /api/reports?from=2026-12-01&to=2027-01-01&groupBy=DAY | 200; inclusive start, exclusive end, correct bill and receipt dates |
| GET /api/reports with SERVICE grouping | Service line totals; collections and outstanding null |
| GET /api/reports/export.csv with same filters | 200 CSV reconciles to report |
| GET /api/settings | 200 settings groups |
| PUT /api/settings | 200 validated values persist; invalid group 400 |
| POST /api/backups | 201 run result; consistent copy includes schema and bill data |
| GET /api/backups | 200 run history |
| POST /api/backups/restore with confirmed false | 400; no restore |
| Restore successful backup with confirmed true | Controlled restart, restored records match copy |
| Invalid or incompatible backup | No replacement; previous database remains recoverable |

## Additional checks

Test UTC/local midnight boundaries, decimal rounding, zero-total bills, missing records, invalid enum values, duplicate keys with changed payload, stale versions, interrupted transactions, full fixed storage, offline restart and printer-free PDF generation. Test the frontend with mocked loading, empty, validation and conflict responses. Record actual results and defects on the target Windows computer.

