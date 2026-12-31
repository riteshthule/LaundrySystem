import { read, write } from "../core/api.js";
import { el, heading, link, card, field, button, bindLoad, action, confirmAction } from "../core/ui.js";
import { createDataTable } from "../components/data-table.js";
import { createPagination } from "../components/pagination.js";
import { createBadge } from "../components/badge.js";
import { formatCurrency } from "../utils/currency.js";
import { formatDateTime } from "../utils/dates.js";
import { inputDialog } from "../components/input-dialog.js";
import { toApiDateTime, toDateTimeInput } from "../utils/dates.js";
import { loadOrderContext, storageSummary, openCounterOrder } from "../components/counter-order.js";
import { loadTaskQueue } from "../core/task-queue.js";
import { taskAvailableAt, taskDurationMinutes, isShoeService } from "../core/workflow-schedule.js";
import { listServices } from "./services.js";

const progress = [["","All progress"],["PENDING","Pending"],["IN_PROGRESS","In progress"],["READY","Ready"],["HANDED_OVER","Handed over"],["CANCELLED","Cancelled"]];
const payments = [["","All payment statuses"],["UNPAID","Unpaid"],["PARTIAL","Partially paid"],["PAID","Paid"]];
const badge = value => createBadge(value === "NORMAL" ? "ON_TIME" : value);
const orderLink = r => {
    const box = el("div", null, "record-name");
    const a = link(r.customerName || r.orderNumber, "/orders/" + (r.orderId || r.id));
    a.className = "record-link";
    box.append(a);
    if (r.customerName) box.append(el("small", "Order " + r.orderNumber, "text-secondary"));
    return box;
};
const orderColumns = [
    {label: "Customer / order", render: orderLink},
    {label: "Storage", render: r => storageSummary(r._detail, r._locations)},
    {label: "Due", render: r => {
        const box = el("div", null, "record-name");
        box.append(el("span", formatDateTime(r.dueAt)));
        if (["OVERDUE", "DUE_SOON"].includes(r.dueIndicator)) box.append(badge(r.dueIndicator));
        return box;
    }},
    {label: "Progress", render: r => badge(r.progress)},
    {label: "Payment", render: r => badge(r.paymentStatus)},
    {label: "Total", numeric: true, render: r => formatCurrency(r.totalPaise)},
    {label: "Counter", render: r => button(r.progress === "READY" ? "Bill & handover" :
        r.progress === "HANDED_OVER" ? "View bill" : r.progress === "CANCELLED" ? "View order" : "View / store",
        () => openCounterOrder(r.id, () => r._refresh?.()))}
];
export { orderColumns };

export function mountOrderList(container, params = {}, mode = "orders") {
    const title = mode === "ready" ? "Ready for Handover" : mode === "payments" ? "Payments" : "All Orders";
    const screen = heading(container, title, mode === "payments" ? "Select an order to review or record a receipt." : "Find orders and review their current progress.", link("New Order", "/orders/new", true));
    const filters = card(screen, "Filter orders");
    const form = el("form", null, "filter-bar"); filters.append(form);
    const query = params.query || new URLSearchParams();
    const q = field(form, "Order or customer", {type: "search", value: query.get("q") || ""});
    const advanced = el("details", null, "advanced-filters");
    advanced.append(el("summary", "More filters"));
    const extra = el("div", null, "filter-bar");
    advanced.append(extra); form.append(advanced);
    const p = field(extra, "Progress", {options: progress, value: mode === "ready" ? "READY" : query.get("progress") || ""});
    if (mode === "ready") p.parentElement.parentElement.hidden = true;
    const pay = field(extra, "Payment", {options: payments, value: query.get("paymentStatus") || (mode === "payments" ? "UNPAID" : "")});
    const from = field(extra, "From", {type: "date", value: query.get("from") || ""});
    const to = field(extra, "To (exclusive)", {type: "date", value: query.get("to") || ""});
    if (query.get("progress") || query.get("paymentStatus") || from.value || to.value) advanced.open = true;
    const apply = el("button", "Apply", "button button-primary"); apply.type = "submit";
    const results = card(screen, "Orders");
    const columns = mode === "ready" ? orderColumns.filter(c => c.label !== "Progress") : orderColumns;
    const table = createDataTable({caption: title, columns});
    const pager = createPagination({onChange: x => {state = {...state, ...x}; loader.refresh();}});
    let state = {page: 0, size: 25, q: q.value, progress: p.value, paymentStatus: pay.value, from: from.value, to: to.value};
    extra.append(apply, button("Clear", () => {
        q.value = ""; p.value = mode === "ready" ? "READY" : ""; pay.value = ""; from.value = ""; to.value = "";
        applyFilters();
    }));
    results.append(table.element, pager.element);
    function applyFilters() {
        if (from.value && to.value && from.value >= to.value) {to.setCustomValidity("End must be after start."); to.reportValidity(); return;}
        to.setCustomValidity("");
        state = {page: 0, size: state.size, q: q.value.trim(), progress: p.value, paymentStatus: pay.value, from: from.value, to: to.value};
        if (mode === "ready") {p.value = "READY"; state.progress = "READY";}
        const url = new URL(location.href);
        for (const key of ["q","progress","paymentStatus","from","to"]) {
            if (state[key]) url.searchParams.set(key, state[key]); else url.searchParams.delete(key);
        }
        history.replaceState({}, "", url);
        loader.refresh();
    }
    form.addEventListener("submit", e => {e.preventDefault(); applyFilters();});
    let searchTimer;
    q.addEventListener("input", () => {clearTimeout(searchTimer); searchTimer = setTimeout(applyFilters, 300);});
    to.addEventListener("input", () => to.setCustomValidity(""));
    const loader = bindLoad(results, async (signal, current) => {
        table.setLoading(true); pager.setLoading(true);
        try {
            const data = await read("/orders", state, signal);
            if (!current()) return;
            const context = await loadOrderContext(data.items.map(r => r.id), signal);
            if (!current()) return;
            table.setRows(data.items.map(r => ({...r, _detail: context.details.get(String(r.id)),
                _locations: context.locations, _refresh: loader.refresh})));
            pager.setState({...data, loading: false});
        } catch (e) {if (current()) {table.setError(e.message); pager.setLoading(false);}}
    });
    return () => {clearTimeout(searchTimer); loader.cleanup();};
}

export function mountWork(container, params = {}) {
    const screen = heading(container, "Pending Work", "Earliest start-by or due time appears first.");
    const filters = card(screen, "Filter work");
    const form = el("form", null, "filter-bar"); filters.append(form);
    const status = field(form, "Status", {options: [["","All open"],["PENDING","Pending"],["IN_PROGRESS","In progress"],["COMPLETED","Completed"],["SKIPPED","Skipped"]]});
    const type = field(form, "Task type", {options: [["","All types"], ...["WASHING","DRY_CLEANING","NATURAL_DRYING","PRESSING","STARCHING","FOLDING","INSPECTION","READY_CHECK"].map(x => [x,x.replaceAll("_"," ")])]});
    const overdue = field(form, "Due before", {type: "datetime-local"});
    const apply = el("button", "Apply", "button button-primary"); apply.type = "submit"; form.append(apply);
    if (params.query?.get("due") === "overdue") overdue.value = toDateTimeInput();
    let state = {page: 0, size: 25, dueBefore: overdue.value ? toApiDateTime(overdue.value) : ""};
    let readyTimer;
    const completedNotice = el("div"); screen.append(completedNotice);
    const results = card(screen, "Task queue");
    const table = createDataTable({caption: "Processing tasks", columns: [
        {label: "Customer / order", render: orderLink}, {key: "itemDescription", label: "Item"},
        {label: "Clothes stored at", render: r => storageSummary(r._detail, r._locations, r.orderItemId)},
        {label: "Task", render: r => {
            if (r.shoe && r.taskType === "WASHING") return "Shoe cleaning";
            if (r.taskType === "NATURAL_DRYING") {
                const minutes = taskDurationMinutes(r);
                return "Air drying" + (minutes ? " · " + (minutes % 60 === 0 ? minutes / 60 + " h" : minutes + " min") : "");
            }
            return r.taskType.replaceAll("_"," ");
        }},
        {label: "Start / due", render: r => {
            const box = el("div", null, "record-name");
            if (r.status === "PENDING" && r.plannedStart) box.append(el("span", "Start by " + formatDateTime(r.plannedStart)));
            box.append(el("small", "Due " + formatDateTime(r.dueAt), "text-secondary"));
            return box;
        }},
        {label: "Status", render: r => badge(r.status)},
        {label: "Action", render: r => {
            const box = el("div", null, "table-actions");
            box.append(button("View / store", () => openCounterOrder(r.orderId, loader.refresh)));
            const op = r.status === "PENDING" ? "start" : r.status === "IN_PROGRESS" ? "complete" : null;
            const item = r._detail?.items.find(i => String(i.id) === String(r.orderItemId));
            const waiting = op === "start" && item?.tasks.some(t => t.required && t.sequenceNo < r.sequenceNo &&
                !["COMPLETED", "SKIPPED"].includes(t.status));
            const availableAt = op === "complete" ? taskAvailableAt(r) : null;
            if (waiting) box.append(el("small", "Waiting for previous step", "text-secondary"));
            else if (availableAt && availableAt > Date.now())
                box.append(el("small", (r.taskType === "NATURAL_DRYING" ? "Drying until " : "Complete after ") +
                    formatDateTime(availableAt), "text-secondary"));
            else if (op) box.append(button(op === "start" ? "Start" : "Complete", e => action(e.currentTarget, async () => {
                const result = await write("/tasks/" + r.id + "/" + op, {expectedVersion: r.expectedVersion});
                if (result.order?.progress === "READY") {
                    completedNotice.replaceChildren();
                    completedNotice.append(el("p", (r.customerName || r.orderNumber) + " is ready for handover.", "alert alert-success"),
                        button("Bill & handover", () => openCounterOrder(r.orderId, loader.refresh), true));
                }
            }, loader.refresh)));
            if (!r.required && r.status === "PENDING") box.append(button("Skip", e => action(e.currentTarget, async () => {
                const values = await inputDialog("Skip task", [{name: "reason", label: "Reason", required: true}]);
                if (values && values.reason) await write("/tasks/" + r.id + "/skip", {reason: values.reason, expectedVersion: r.expectedVersion});
            }, loader.refresh)));
            return box;
        }}
    ]});
    const pager = createPagination({onChange: x => {state = {...state, ...x}; loader.refresh();}});
    results.append(table.element, pager.element);
    form.addEventListener("submit", e => {
        e.preventDefault();
        try {
            state = {page: 0, size: state.size, status: status.value, taskType: type.value,
                dueBefore: overdue.value ? toApiDateTime(overdue.value) : ""};
            loader.refresh();
        } catch (err) {overdue.setCustomValidity(err.message); overdue.reportValidity();}
    });
    overdue.addEventListener("input", () => overdue.setCustomValidity(""));
    const loader = bindLoad(results, async (signal, current) => {
        table.setLoading(true); pager.setLoading(true);
        try {
            clearTimeout(readyTimer);
            const data = await loadTaskQueue(state, signal);
            if (!current()) return;
            state.page = data.page;
            const tasks = data.items.filter(t => state.status || !["COMPLETED","SKIPPED"].includes(t.status));
            const [context, services] = await Promise.all([
                loadOrderContext(tasks.map(t => t.orderId), signal), listServices({signal}).catch(() => [])
            ]);
            if (!current()) return;
            const next = tasks.filter(t => t.status === "IN_PROGRESS").map(taskAvailableAt)
                .filter(time => time && time > Date.now()).sort((a, b) => a - b)[0];
            if (next) readyTimer = setTimeout(() => loader.refresh(), Math.min(next - Date.now() + 1000, 2147483647));
            table.setRows(tasks.map(t => {
                const detail = context.details.get(String(t.orderId));
                const item = detail?.items.find(i => String(i.id) === String(t.orderItemId));
                const shoe = isShoeService(services.find(s => String(s.id) === String(item?.serviceId)));
                return {...t, shoe, customerName: detail?.customerName, _detail: detail, _locations: context.locations};
            }));
            pager.setState({...data, loading: false});
        } catch (e) {if (current()) {table.setError(e.message); pager.setLoading(false);}}
    });
    return () => {clearTimeout(readyTimer); loader.cleanup();};
}
