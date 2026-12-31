/**
 * Clean Laundry Dashboard
 *
 * Displays the shop overview.
 * Sample data is used during frontend development.
 */

import { createDataTable } from "../components/data-table.js";
import { createBadge } from "../components/badge.js";
import { formatCurrency } from "../utils/currency.js";
import { formatDateTime } from "../utils/dates.js";


/* =========================
   1. Sample Dashboard Data
========================= */

function getSampleDashboardData() {

    const now = Date.now();

    return {

        metrics: {
            todayOrders: 12,
            pendingWork: 8,
            readyOrders: 4,
            collectedPaise: 245000
        },

        recentOrders: [
            {
                id: 101,
                orderNumber: "CL-0101",
                customerName: "Amit Patil",
                createdAt: new Date(now - 20 * 60000).toISOString(),
                totalPaise: 23500,
                status: "IN_PROGRESS"
            },
            {
                id: 102,
                orderNumber: "CL-0102",
                customerName: "Neha Joshi",
                createdAt: new Date(now - 60 * 60000).toISOString(),
                totalPaise: 18000,
                status: "READY"
            },
            {
                id: 103,
                orderNumber: "CL-0103",
                customerName: "Rahul Sharma",
                createdAt: new Date(now - 120 * 60000).toISOString(),
                totalPaise: 32000,
                status: "PENDING"
            }
        ],

        pendingTasks: [
            {
                orderNumber: "CL-0101",
                task: "Ironing",
                status: "IN_PROGRESS"
            },
            {
                orderNumber: "CL-0103",
                task: "Washing",
                status: "PENDING"
            }
        ]

    };
}


/* =========================
   2. Create Metric Card
========================= */

function createMetricCard({
    label,
    value,
    description,
    path
}) {

    const card = document.createElement("article");

    card.className = "metric-card grid-quarter";

    const heading = document.createElement("h3");

    heading.className = "metric-label";
    heading.textContent = label;

    const amount = document.createElement("p");

    amount.className = "metric-value";
    amount.textContent = value;

    const detail = document.createElement("p");

    detail.className = "metric-description";
    detail.textContent = description;

    card.append(heading, amount, detail);

    if (path) {

        const link = document.createElement("a");

        link.href = path;
        link.dataset.route = path;
        link.className = "metric-link";
        link.textContent = `View ${label}`;

        card.append(link);
    }

    return card;
}


/* =========================
   3. Create Navigation Action
========================= */

function createActionLink(text, path, className) {

    const link = document.createElement("a");

    link.href = path;
    link.dataset.route = path;
    link.className = className;
    link.textContent = text;

    return link;
}


/* =========================
   4. Dashboard Screen
========================= */

export function mountDashboard(container) {

    const data = getSampleDashboardData();

    const screen = document.createElement("section");

    screen.className = "screen dashboard-screen";

    screen.innerHTML = `

        <div class="page-heading">

            <div>
                <h2>Dashboard</h2>

                <p>
                    Your daily laundry operations overview.
                </p>
            </div>

            <a
                href="/orders/new"
                data-route="/orders/new"
                class="button button-primary"
            >
                + New Order
            </a>

        </div>

        <p class="dashboard-demo-notice">
            Preview mode — showing sample data.
        </p>

        <section
            class="dashboard-section"
            aria-labelledby="overview-title"
        >

            <div class="section-heading">
                <h3 id="overview-title">Today's Overview</h3>
            </div>

            <div
                id="dashboard-metrics"
                class="content-grid dashboard-metrics"
            ></div>

        </section>

        <section
            class="card dashboard-section"
            aria-labelledby="quick-actions-title"
        >

            <div class="card-header">
                <h3 id="quick-actions-title">
                    Quick Actions
                </h3>
            </div>

            <div
                id="dashboard-actions"
                class="quick-actions"
            ></div>

        </section>

        <section
            class="card dashboard-section"
            aria-labelledby="recent-orders-title"
        >

            <div class="card-header">

                <h3 id="recent-orders-title">
                    Recent Orders
                </h3>

                <a
                    href="/orders"
                    data-route="/orders"
                    class="button button-secondary button-small"
                >
                    View All Orders
                </a>

            </div>

            <div id="recent-orders-table"></div>

        </section>

        <section
            class="card dashboard-section"
            aria-labelledby="pending-work-title"
        >

            <div class="card-header">

                <h3 id="pending-work-title">
                    Pending Work
                </h3>

                <a
                    href="/work"
                    data-route="/work"
                    class="button button-secondary button-small"
                >
                    View Work Queue
                </a>

            </div>

            <div
                id="dashboard-work-list"
                class="work-list"
            ></div>

        </section>

    `;


    /* =========================
       5. Overview Cards
    ========================= */

    const metricsContainer = screen.querySelector(
        "#dashboard-metrics"
    );

    const metrics = [

        {
            label: "Today's Orders",
            value: String(data.metrics.todayOrders),
            description: "Orders received today",
            path: "/orders"
        },

        {
            label: "Pending Work",
            value: String(data.metrics.pendingWork),
            description: "Tasks awaiting completion",
            path: "/work"
        },

        {
            label: "Ready Orders",
            value: String(data.metrics.readyOrders),
            description: "Ready for handover",
            path: "/ready"
        },

        {
            label: "Collections",
            value: formatCurrency(data.metrics.collectedPaise),
            description: "Payments received today",
            path: "/payments"
        }

    ];

    for (const metric of metrics) {
        metricsContainer.append(createMetricCard(metric));
    }


    /* =========================
       6. Quick Actions
    ========================= */

    const actionsContainer = screen.querySelector(
        "#dashboard-actions"
    );

    const actions = [

        {
            label: "Create Order",
            path: "/orders/new"
        },

        {
            label: "Customers",
            path: "/customers"
        },

        {
            label: "Pending Work",
            path: "/work"
        },

        {
            label: "Storage",
            path: "/storage"
        },

        {
            label: "Reports",
            path: "/reports"
        }

    ];

    for (const action of actions) {

        actionsContainer.append(
            createActionLink(
                action.label,
                action.path,
                "quick-action"
            )
        );

    }


    /* =========================
       7. Recent Orders Table
    ========================= */

    const orderTable = createDataTable({

        caption: "Recent laundry orders",

        rowKey: "id",

        columns: [

            {
                key: "orderNumber",
                label: "Order Number"
            },

            {
                key: "customerName",
                label: "Customer"
            },

            {
                key: "createdAt",
                label: "Created",
                render: row => formatDateTime(row.createdAt)
            },

            {
                key: "totalPaise",
                label: "Amount",
                numeric: true,
                render: row => formatCurrency(row.totalPaise)
            },

            {
                key: "status",
                label: "Status",
                render: row => createBadge(row.status)
            },

            {
                label: "Action",

                render: row => createActionLink(
                    "View",
                    `/orders/${row.id}`,
                    "button button-secondary button-small"
                )
            }

        ],

        rows: data.recentOrders,

        emptyMessage: "Recent orders will appear here."

    });

    screen.querySelector("#recent-orders-table")
        .append(orderTable.element);


    /* =========================
       8. Pending Work List
    ========================= */

    const workList = screen.querySelector(
        "#dashboard-work-list"
    );

    for (const task of data.pendingTasks) {

        const item = document.createElement("article");

        item.className = "work-item";

        const content = document.createElement("div");

        const title = document.createElement("h4");

        title.className = "work-item-title";

        title.textContent = task.orderNumber;

        const description = document.createElement("p");

        description.className = "work-item-description";

        description.textContent = task.task;

        content.append(title, description);

        item.append(
            content,
            createBadge(task.status)
        );

        workList.append(item);

    }

    if (data.pendingTasks.length === 0) {

        const message = document.createElement("p");

        message.className = "text-secondary";
        message.textContent = "No pending work to display.";

        workList.append(message);

    }


    /* =========================
       9. Mount Screen
    ========================= */

    container.append(screen);


    /* =========================
       10. Cleanup
    ========================= */

    return function cleanup() {

        orderTable.destroy();

        screen.remove();

    };
}