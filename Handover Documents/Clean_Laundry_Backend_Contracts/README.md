# Clean Laundry backend handover

Version 2.0.0 proposed implementation baseline. Start with `clean-laundry-reference.pdf` for the readable contract and `IMPLEMENTATION.md` for transaction and business rules. The OpenAPI document is the authority for exact wire names and shapes. The SQL file is the proposed SQLite starting migration.

## Contents

* `clean-laundry-reference.pdf` — readable reference, screen bindings, schema dictionary, routes and implementation rules.
* `openapi.json` — OpenAPI 3.1, 34 paths, 43 operations and 88 component schemas.
* `db/V001__baseline.sql` — executable SQLite baseline, including 24 fixed storage slots.
* `IMPLEMENTATION.md` — transaction sequences, validation and state rules, ownership and open decisions.
* `tests/test_baseline.py` — runnable SQLite and contract consistency checks.
* `tests/ACCEPTANCE.md` — HTTP acceptance matrix for the backend to implement.
* `tests/order-fixture.json` — illustrative test data and expected amounts.

## Start implementation

1. Review the proposed business decisions in the PDF and implementation guide. Keep unapproved behavior disabled.
2. Create the Java 21 / Spring Boot / Gradle application and SQLite repositories. Enable foreign keys on each connection and apply the baseline once through a versioned migration runner.
3. Generate or implement DTOs from OpenAPI. Implement service transactions and derived values using the guide.
4. Implement controllers and local UI integration incrementally. Run the acceptance matrix against a separate test database.
5. Verify offline Windows operation, PDF bills and backup/restore on a test copy before shop deployment.

## Run included checks

From the extracted directory, using Python 3:

```text
python -m unittest discover -s tests -v
```

These checks use in-memory SQLite and do not open shop data. They verify baseline constraints and internal OpenAPI references. The HTTP acceptance matrix requires the backend implementation and is not an executed test suite.

## Scope and decisions

The UI/UX Integration Specification v2.0 replaces the earlier UI specification. The supplied business brief, SRS, architecture and database design remain the underlying scope. No production rate card, workflow, tax, numbering, access policy, payment exception or backup schedule is approved by this package. Obtain owner approval for those choices and update the contract and tests together.

No application backend, installer or production database is included.

