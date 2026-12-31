# Backend changes for the updated counter workflow

The supplied OpenAPI contract has no cancellation endpoint or `CANCELLED`
order progress value. Demo mode implements the following proposed extension.
Implement and agree on these changes before enabling the live frontend.

## Order cancellation

- Add `CANCELLED` to the order progress enum and support it in order filters.
- Add `POST /api/orders/{id}/cancel` with JSON
  `{"expectedVersion": 3}`. Return the updated order detail and reject stale
  versions with HTTP 409.
- The current frontend permits cancellation before any package is handed over.
  Retain the order, history, bill and recorded payments. Do not issue a refund
  or free occupied shelves automatically. Staff can release storage after
  physically resolving the packages. Define the shop's refund and reporting
  policy before using cancellation with paid orders in production.
- Exclude cancelled orders from active work and fulfillment queues. Reject
  further work, payment, package assignment and handover on cancelled orders.

## Due-time queue

The current frontend loads all matching task pages, sorts pending tasks by
`plannedStart` when available and other tasks by `dueAt`, then paginates.
Tasks without a time appear last. For larger shops, add equivalent server-side
sorting with nulls last and a stable tie-breaker, then request sorted pages.
Open task queries should exclude cancelled and completed orders.

## Shoe cleaning and air drying

Demo mode schedules shoe cleaning first, with a 48-hour handover window and
at least 2,160 minutes of natural drying after cleaning. The shoe workflow
template is available in **Services & Rates → Workflow**.

For live use, publish the shoe workflow and implement the scheduling rules
on the backend. Set each task's `plannedStart` and `dueAt` from the promised
handover time. Schedule cleaning to start by 48 hours before handover and
finish before the drying window. Schedule drying after cleaning, and reject
completion until at least 2,160 minutes have elapsed since its actual start.
Validate the minimum handover time when creating orders containing shoes.
Existing orders need a separate review if their workflow was created earlier.

The frontend prioritizes `plannedStart` for pending tasks and `dueAt` for
running tasks. If the backend omits `plannedStart`, it falls back to `dueAt`.
