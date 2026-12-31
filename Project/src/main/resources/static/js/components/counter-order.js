import { read, write, download } from "../core/api.js";
import { DEMO_MODE } from "../core/mode.js";
import { el, button, field, facts, notice, errorMessage, link } from "../core/ui.js";
import { formatCurrency } from "../utils/currency.js";
import { formatDateTime } from "../utils/dates.js";
import { showSuccess } from "./toast.js";
import { canCancelOrder, cancelOrder } from "./cancel-order.js";

// Order summaries do not contain package assignments. Fetch the details for
// the visible rows in small batches so the counter can show actual shelf names.
export async function loadOrderContext(ids, signal) {
    const locations = await read("/storage", {}, signal).catch(() => null);
    const details = new Map();
    const unique = [...new Set(ids.filter(id => id != null))];
    for (let i = 0; i < unique.length; i += 6) {
        await Promise.all(unique.slice(i, i + 6).map(async id => {
            const order = await read("/orders/" + id, {}, signal).catch(() => null);
            details.set(String(id), order);
        }));
        if (signal?.aborted) break;
    }
    return {details, locations};
}

export function storageSummary(order, locations, itemId) {
    if (!order || !locations) return "Storage unavailable";
    const packages = (order.packages || []).filter(p => !p.handedOverAt &&
        (itemId == null || (p.items || []).some(i => String(i.orderItemId) === String(itemId))));
    if (!packages.length) return order.progress === "HANDED_OVER" ? "Handed over" : "Not stored yet";
    return packages.map(p => {
        const a = p.activeAssignments?.[0];
        const location = a && locations.find(l => String(l.id) === String(a.locationId));
        const shelf = location?.description || (a ? "Location " + a.locationId : "Not stored yet");
        return shelf + " · " + p.packageLabel;
    }).join("; ");
}

export function openCounterOrder(id, onChanged = () => {}) {
    const dialog = el("dialog", null, "app-dialog counter-dialog");
    dialog.setAttribute("aria-label", "Order counter details");
    const content = el("div");
    const messages = el("div");
    const close = button("Close", () => dialog.close());
    const footer = el("div", null, "quick-actions");
    const reload = button("Refresh", () => run(async () => {}, false));
    footer.append(reload, close);
    dialog.append(content, messages, footer);
    document.body.append(dialog);
    let order, locations, busy = false, changed = false, pendingPayment = null;
    let confirmHandover = false, confirmPack = false;
    const key = () => crypto.randomUUID();
    function setBusy(value) {
        busy = value;
        close.disabled = value;
        reload.disabled = value;
        content.querySelectorAll("button, select").forEach(node => node.disabled = value);
    }
    async function refresh() {
        const data = await Promise.all([read("/orders/" + id), read("/storage").catch(() => null)]);
        [order, locations] = data;
        render();
    }
    async function run(fn, markChanged = true) {
        if (busy) return;
        messages.replaceChildren();
        setBusy(true);
        try {
            if (markChanged) changed = true;
            await fn();
            await refresh();
        } catch (e) {
            // A failed response can follow a successful write. Reload before
            // offering another action, and retain any payment request key.
            try { await refresh(); }
            catch { content.replaceChildren(button("Reload order", () => run(async () => {}))); }
            notice(messages, errorMessage(e), "danger");
        } finally {setBusy(false);}
    }
    function render() {
        content.replaceChildren(el("h2", order.customerName), el("p", "Order " + order.orderNumber, "text-secondary"));
        facts(content, [["Progress", order.progress.replaceAll("_", " ")], ["Due", formatDateTime(order.dueAt)],
            ["Payment", order.paymentStatus], ["Storage", storageSummary(order, locations)]]);
        if (["READY", "HANDED_OVER"].includes(order.progress)) {
        const bill = el("section", null, "counter-section");
        bill.append(el("h3", "Bill " + (order.bill?.billNumber || "")));
        for (const item of order.items) {
            const row = el("div", null, "counter-line");
            row.append(el("span", item.description + " · " + item.quantity + " " + item.unit),
                el("strong", formatCurrency(item.lineTotalPaise)));
            bill.append(row);
        }
        for (const adjustment of order.bill?.adjustments || []) {
            const row = el("div", null, "counter-line");
            row.append(el("span", adjustment.description), el("strong", formatCurrency(adjustment.amountPaise)));
            bill.append(row);
        }
        facts(bill, [["Total", formatCurrency(order.totalPaise)], ["Paid", formatCurrency(order.paidPaise)],
            ["Balance", formatCurrency(order.outstandingPaise)]]);
        if (DEMO_MODE) {
            bill.append(button("Print bill", () => {
                document.body.classList.add("printing-bill");
                dialog.classList.add("print-bill");
                try {window.print();} finally {
                    document.body.classList.remove("printing-bill"); dialog.classList.remove("print-bill");
                }
            }));
        } else {
            const pdf = el("a", "Open bill PDF", "button button-secondary");
            pdf.href = download("/orders/" + id + "/bill.pdf"); pdf.target = "_blank"; pdf.rel = "noopener"; bill.append(pdf);
        }
        content.append(bill);
        if (order.outstandingPaise > 0 || pendingPayment) {
            const payment = el("section", null, "counter-section");
            payment.append(el("h3", "Collect payment"));
            if (pendingPayment) {
                payment.append(el("p", "The previous receipt result needs checking. Retry uses the same receipt request."),
                    button("Retry same receipt", () => run(async () => {
                        await write("/orders/" + id + "/payments", pendingPayment);
                        pendingPayment = null; showSuccess("Payment recorded.");
                    }), true));
            } else {
                const method = field(payment, "Payment method", {options: [["CASH", "Cash"], ["UPI", "UPI"]], value: "CASH"});
                payment.append(button("Record " + formatCurrency(order.outstandingPaise) + " payment", () => {
                    pendingPayment = {amountPaise: order.outstandingPaise, method: method.value,
                        receivedAt: new Date().toISOString(), requestKey: key(), expectedVersion: order.version};
                    run(async () => {
                        try {await write("/orders/" + id + "/payments", pendingPayment);}
                        catch (e) {if (!e.outcomeUnknown) pendingPayment = null; throw e;}
                        pendingPayment = null; showSuccess("Payment recorded.");
                    });
                }, true));
            }
            content.append(payment);
        }
        } else if (order.progress !== "CANCELLED") {
            content.append(el("p", "Bill payment and handover become available when all work is complete.", "form-help"));
        }
        const storage = el("section", null, "counter-section");
        storage.append(el("h3", "Packages and storage"));
        const packages = order.packages || [];
        const available = (locations || []).filter(l => l.kind === "CUSTOM" || !l.occupied);
        if (!locations) storage.append(el("p", "Shelf information is unavailable. Refresh to try again."));
        if (!packages.length && order.progress !== "CANCELLED") {
            storage.append(el("p", "No package has been created yet."));
            if (!confirmPack) storage.append(button("Pack all items together", () => {confirmPack = true; render();}));
            else storage.append(el("p", "Create one package containing all items in this order?"),
                button("Confirm package", () => run(async () => {
                    await write("/orders/" + id + "/packages", {packageLabel: order.orderNumber + "-P1",
                        items: order.items.map(i => ({orderItemId: i.id, quantity: i.quantity})), expectedVersion: order.version});
                    confirmPack = false;
                }), true), button("Cancel", () => {confirmPack = false; render();}));
        }
        for (const p of packages) {
            const row = el("div", null, "counter-package");
            const a = p.activeAssignments?.[0];
            const loc = a && locations?.find(l => String(l.id) === String(a.locationId));
            row.append(el("strong", p.packageLabel), el("p", p.handedOverAt ? "Handed over" :
                loc?.description || (a ? "Location " + a.locationId : "Not stored yet")));
            if (order.progress !== "CANCELLED" && !p.handedOverAt && !a && available.length) {
                const choice = field(row, "Store at", {options: [["", "Select a shelf"], ...available.map(l => [String(l.id), l.description])]});
                const assign = button("Assign shelf", () => {
                    if (!choice.value) {choice.focus(); return;}
                    run(async () => {await write("/storage/assignments", {packageId: p.id, locationId: Number(choice.value), expectedVersion: order.version});});
                });
                row.append(assign);
            }
            storage.append(row);
        }
        storage.append(link("Manage packages", "/orders/" + id));
        content.append(storage);
        if (order.progress === "READY") {
            const handover = el("section", null, "counter-section");
            handover.append(el("h3", "Handover"));
            const remaining = packages.filter(p => !p.handedOverAt);
            const canHandover = !pendingPayment && order.outstandingPaise === 0 && remaining.length &&
                remaining.every(p => p.activeAssignments?.length);
            if (!canHandover) handover.append(el("p", "Record any balance and store each package before handover."));
            else if (!confirmHandover) handover.append(button("Hand over order", () => {confirmHandover = true; render();}, true));
            else handover.append(el("p", "Confirm all remaining packages have been given to the customer."),
                button("Confirm handover", () => run(async () => {
                    for (const p of remaining) {
                        const latest = await read("/orders/" + id);
                        const current = latest.packages.find(x => x.id === p.id);
                        if (!current || current.handedOverAt) continue;
                        await write("/packages/" + p.id + "/handover", {handedOverAt: new Date().toISOString(), expectedVersion: latest.version});
                    }
                    confirmHandover = false; showSuccess("Handover recorded.");
                }), true), button("Cancel", () => {confirmHandover = false; render();}));
            content.append(handover);
        }
        if (canCancelOrder(order)) {
            content.append(button("Cancel order", () => run(async () => {await cancelOrder(order);})));
        }
    }
    dialog.addEventListener("cancel", e => {if (busy) e.preventDefault();});
    dialog.addEventListener("close", () => {dialog.remove(); if (changed) onChanged();}, {once: true});
    content.append(el("p", "Loading order…"));
    dialog.showModal();
    setBusy(true);
    refresh().catch(e => {
        content.replaceChildren(button("Reload order", () => run(async () => {})));
        notice(messages, errorMessage(e), "danger");
    }).finally(() => setBusy(false));
    return dialog;
}
