import { read } from "../core/api.js";
import { DEMO_MODE } from "../core/mode.js";
import { el, heading, card, link, notice, bindLoad } from "../core/ui.js";
import { createDataTable } from "../components/data-table.js";
import { createBadge } from "../components/badge.js";
import { formatCurrency } from "../utils/currency.js";
import { formatDateTime } from "../utils/dates.js";

export function mountOverview(container) {
    const screen = heading(container, "Dashboard", "Your daily laundry operations overview.", link("New Order", "/orders/new", true));
    if (DEMO_MODE) notice(screen, "Demo workspace · Changes last until the browser is refreshed.");
    const body = el("div"); screen.append(body);
    const loader = bindLoad(body, async (signal, current) => {
        const [d, orders] = await Promise.all([read("/dashboard", {}, signal), read("/orders", {page: 0, size: 5}, signal)]);
        if (!current()) return;
        body.replaceChildren();
        const grid = el("div", null, "content-grid dashboard-metrics");
        body.append(grid);
        for (const [label, value, path] of [
            ["Today's orders", d.counts.todayOrders, "/orders"],
            ["Pending work", d.counts.pending, "/work"],
            ["Ready for handover", d.counts.ready, "/ready"],
            ["Overdue", d.counts.overdue, "/work?due=overdue"]
        ]) {
            const c = el("article", null, "metric-card grid-quarter");
            c.append(el("h3", label, "metric-label"), el("p", value, "metric-value"), link("View", path));
            grid.append(c);
        }
        const finances = card(body, "Financial overview");
        const fg = el("div", null, "content-grid"); finances.append(fg);
        for (const [label, amount] of [["Billed today", d.financials.billedPaise], ["Collected today", d.financials.collectedPaise], ["Outstanding", d.financials.outstandingAsOfPaise]]) {
            const c = el("div", null, "metric-card grid-third");
            c.append(el("p", label, "metric-label"), el("p", formatCurrency(amount), "metric-value")); fg.append(c);
        }
        const recent = card(body, "Recent orders");
        const table = createDataTable({caption: "Recent orders", rows: orders.items, columns: [
            {label: "Order", render: r => link(r.orderNumber, "/orders/" + r.id)},
            {key: "customerName", label: "Customer"},
            {label: "Due", render: r => formatDateTime(r.dueAt)},
            {label: "Progress", render: r => createBadge(r.progress)},
            {label: "Total", numeric: true, render: r => formatCurrency(r.totalPaise)}
        ]});
        recent.append(table.element, link("All Orders", "/orders"));
        const quick = card(body, "Quick actions");
        const actions = el("div", null, "quick-actions"); quick.append(actions);
        for (const [label, path] of [["Customers","/customers"],["Pending Work","/work"],["Storage","/storage"],["Payments","/payments"],["Reports","/reports"]])
            actions.append(link(label, path));
    });
    return loader.cleanup;
}
