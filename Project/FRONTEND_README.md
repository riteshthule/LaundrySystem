# Clean Laundry frontend

## Preview in VS Code

Open the `Project` folder in VS Code. Right-click
`src/main/resources/static/index.html` and choose **Open with Live Server**.
The workspace settings point Live Server at the static directory. The
dashboard is at http://127.0.0.1:5500/ .

Alternatively, with Node.js installed, run `node dev-server.mjs` from
`Project` and open http://127.0.0.1:4173/ . No package installation is needed.
Use Ctrl+C to stop that preview server.

## Demo data

The default is demo mode. Customers, catalogue changes, orders, payments,
tasks, storage assignments and settings share in-memory data during the
current browser session. Refreshing the page resets it. Demo backups are
memory snapshots and do not create files. Sample rates and workflows are
illustrative and require owner approval before real use.

## Counter workflow

- **New Order** lets staff search by customer name or mobile, select a customer
  and service directly, and optionally assign all items to a shelf at intake.
- **Pending Work** shows each customer's name and the shelf for the item.
  **View / store** opens package information. Billing appears when work is ready.
- **All Orders** and **Ready for Handover** show the customer, shelf, payment
  status and total. Open **Bill & handover** to review the bill, record the
  outstanding payment and confirm handover. Each package must be stored and
  the balance settled before handover.
- Order and bill references remain visible alongside names to distinguish
  repeat orders and customers with similar names.
- **Pending Work** sorts by planned start for pending tasks and due time for
  running tasks, earliest first. Tasks without either time appear last.
  Shoe cleaning is scheduled first for a two-day turnaround, followed by
  36 hours of air drying. Completing the final required task exposes the
  **Bill & handover** action.
- **Cancel order** is available from order details and the counter view.
  It asks for one confirmation. Recorded payments and storage assignments
  remain in the history. See `BACKEND_EXTENSIONS.md` for the live API changes
  and cancellation behavior.

## Local backend integration

The frontend expects the proposed API in
`Handover Documents/Clean_Laundry_Backend_Contracts/openapi.json`.
After the Spring Boot backend is implemented and tested, set
`DEMO_MODE = false` in `src/main/resources/static/js/core/mode.js`.
Serve this static directory from Spring Boot on the same origin as `/api`.
The backend must return `index.html` for frontend routes such as
`/orders/new` and `/customers/1`. PDF and CSV downloads use backend endpoints.
Confirm owner decisions and actual API responses before using real shop data.

## Checks

With Node.js installed, run `node --test tests/frontend.test.mjs` from
`Project`. The tests exercise currency/date helpers and shared demo order,
task, payment, storage, rate and backup flows. Real backend integration
requires separate end-to-end testing.
