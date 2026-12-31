import { read, write, download } from "../core/api.js";
import { DEMO_MODE } from "../core/mode.js";
import { el, heading, card, link, button, facts, bindLoad, action, confirmAction, notice } from "../core/ui.js";
import { inputDialog } from "../components/input-dialog.js";
import { createBadge } from "../components/badge.js";
import { createDataTable } from "../components/data-table.js";
import { formatCurrency, rupeesToPaise } from "../utils/currency.js";
import { formatDateTime, toApiDateTime, toDateTimeInput } from "../utils/dates.js";
import { showSuccess } from "../components/toast.js";
import { openCounterOrder, storageSummary } from "../components/counter-order.js";
import { canCancelOrder, cancelOrder } from "../components/cancel-order.js";
import { taskAvailableAt } from "../core/workflow-schedule.js";

export function mountOrderDetail(container, params) {
    const id = params.id;
    const screen = heading(container, "Order Details", "Review progress, billing and handover.", link("All Orders", "/orders"));
    const body = el("div"); screen.append(body);
    let pendingPayment = null;
    let taskTimer;
    const loader = bindLoad(body, async (signal, current) => {
        const [o, locations] = await Promise.all([read("/orders/" + id, {}, signal), read("/storage", {}, signal)]);
        if (!current()) return;
        clearTimeout(taskTimer);
        const nextAvailability = [];
        body.replaceChildren();
        const run = fn => e => action(e.currentTarget, fn, loader.refresh);
        const workFinished = ["READY", "HANDED_OVER"].includes(o.progress);
        const cancelled = o.progress === "CANCELLED";
        const header = card(body, o.customerName + " · " + o.orderNumber);
        header.append(createBadge(o.progress), " ", createBadge(o.paymentStatus));
        header.append(button(o.progress === "READY" ? "Bill & handover" : workFinished ? "View bill" : "View / store",
            () => openCounterOrder(id, loader.refresh), true));
        if (canCancelOrder(o)) header.append(button("Cancel order", run(async () => {
            try {await cancelOrder(o);}
            catch (e) {if (e.outcomeUnknown) await loader.refresh(); throw e;}
        })));
        facts(header, [["Due",formatDateTime(o.dueAt)],["Created",formatDateTime(o.createdAt)],
            ["Total",formatCurrency(o.totalPaise)],["Outstanding",formatCurrency(o.outstandingPaise)],
            ["Fulfillment",o.fulfillmentType],["Notes",o.notes]]);
        if (workFinished && DEMO_MODE) header.append(button("Preview demo bill", () => {
            const dialog = el("dialog", null, "app-dialog");
            dialog.append(el("h2", "Bill " + o.bill.billNumber));
            facts(dialog, [["Customer",o.customerName],["Issued",formatDateTime(o.bill.issuedAt)]]);
            for (const i of o.items) dialog.append(el("p", i.description + " · " + i.quantity + " " + i.unit + " · " + formatCurrency(i.lineTotalPaise)));
            dialog.append(el("p", "Total " + formatCurrency(o.totalPaise)), button("Print / Save as PDF", () => {
                document.body.classList.add("printing-bill"); dialog.classList.add("print-bill");
                window.print(); document.body.classList.remove("printing-bill");
            }), button("Close", () => dialog.close()));
            dialog.addEventListener("close", () => dialog.remove(), {once:true});
            document.body.append(dialog); dialog.showModal();
        }));
        else if (workFinished) {
            const a = el("a", "Open PDF Bill", "button button-secondary");
            a.href = download("/orders/" + id + "/bill.pdf"); a.target = "_blank"; a.rel = "noopener"; header.append(a);
        }
        const items = card(body, "Services and tasks");
        for (const item of o.items) {
            const part = el("article", null, "order-line card");
            part.append(el("h4", item.description), el("p", item.quantity + " " + item.unit + " · " + formatCurrency(item.ratePaise) + " each · " + formatCurrency(item.lineTotalPaise)));
            part.append(el("p", "Stored at: " + storageSummary(o, locations, item.id), "storage-location"));
            items.append(part);
            for (const task of item.tasks || []) {
                const row = el("div", null, "work-item");
                row.append(el("span", task.sequenceNo + ". " + (task.taskType === "NATURAL_DRYING" ? "Air drying" : task.taskType.replaceAll("_"," "))), createBadge(task.status));
                const op = cancelled ? null : task.status === "PENDING" ? "start" : task.status === "IN_PROGRESS" ? "complete" : null;
                const waiting = op === "start" && item.tasks.some(t => t.required && t.sequenceNo < task.sequenceNo &&
                    !["COMPLETED", "SKIPPED"].includes(t.status));
                const availableAt = op === "complete" ? taskAvailableAt(task) : null;
                if (waiting) row.append(el("small", "Waiting for previous step", "text-secondary"));
                else if (availableAt && availableAt > Date.now()) {
                    nextAvailability.push(availableAt);
                    row.append(el("small", "Complete after " + formatDateTime(availableAt), "text-secondary"));
                }
                else if (op) row.append(button(op === "start" ? "Start" : "Complete", run(async () => {
                    await write("/tasks/" + task.id + "/" + op, {expectedVersion:o.version});
                })));
                part.append(row);
            }
        }
        if (nextAvailability.length)
            taskTimer = setTimeout(() => loader.refresh(), Math.min(Math.min(...nextAvailability) - Date.now() + 1000, 2147483647));
        const packages = card(body, "Packages and storage");
        const addPackage = button("Add Package", run(async () => {
            const defs = [{name:"label", label:"Package label", required:true},
                ...o.items.map(i => ({name:"item" + i.id, label:i.description + " · ordered " + i.quantity + " " + i.unit}))];
            const v = await inputDialog("Create package", defs, "Enter quantities to include in this package.");
            if (!v) return;
            const allocations = o.items.filter(i => v["item" + i.id]).map(i => ({orderItemId:i.id, quantity:v["item" + i.id]}));
            if (!allocations.length || allocations.some(a => !/^\d+(\.\d{1,3})?$/.test(a.quantity) || Number(a.quantity) <= 0))
                throw new Error("Enter positive quantities with up to three decimals.");
            await write("/orders/" + id + "/packages", {packageLabel:v.label, items:allocations, expectedVersion:o.version});
        }));
        if (!cancelled) packages.append(addPackage);
        if (!o.packages.length) packages.append(el("p", "No packages created yet.", "text-secondary"));
        const available = locations.filter(l => l.kind === "CUSTOM" || !l.occupied);
        const choices = available.map(l => [String(l.id), l.description]);
        for (const p of o.packages) {
            const row = el("article", null, "work-item");
            row.append(el("strong", p.packageLabel));
            const assignment = p.activeAssignments?.[0];
            const location = assignment && locations.find(l => l.id === assignment.locationId);
            row.append(el("span", p.handedOverAt ? "Handed over" : location?.description || "Not stored"));
            if (!cancelled && !p.handedOverAt && choices.length) row.append(button(assignment ? "Move" : "Assign", run(async () => {
                const v = await inputDialog(assignment ? "Move package" : "Assign storage", [{name:"location", label:"Location", options:choices, value:choices[0][0]}]);
                if (!v) return;
                if (assignment) await write("/storage/assignments/" + assignment.id + "/move", {locationId:Number(v.location), expectedVersion:o.version});
                else await write("/storage/assignments", {packageId:p.id, locationId:Number(v.location), expectedVersion:o.version});
            })));
            if (assignment) row.append(button("Release", run(async () => {
                const v = await inputDialog("Release storage", [{name:"reason",label:"Reason",required:true}]);
                if (v?.reason) await write("/storage/assignments/" + assignment.id + "/release", {reason:v.reason, expectedVersion:o.version});
            })));
            if (!p.handedOverAt && o.progress === "READY" && assignment) row.append(button("Hand Over", run(async () => {
                if (await confirmAction("Hand over package", "Confirm that this package has been handed to the customer.", "Hand Over"))
                    await write("/packages/" + p.id + "/handover", {handedOverAt:new Date().toISOString(), expectedVersion:o.version});
            }), true));
            const history = el("div");
            row.append(button("Storage History", e => action(e.currentTarget, async () => {
                const entries = await read("/packages/" + p.id + "/storage-history");
                history.replaceChildren();
                for (const a of entries) history.append(el("p", formatDateTime(a.assignedAt) + " · Location " + a.locationId + (a.releasedAt ? " · Released" : " · Active")));
                if (!entries.length) history.append(el("p", "No storage history."));
            })), history);
            packages.append(row);
        }
        const payment = card(body, "Payments");
        const ledger = await read("/orders/" + id + "/payments", {}, signal);
        if (!current()) return;
        facts(payment, [["Paid",formatCurrency(ledger.balance.paidPaise)],["Outstanding",formatCurrency(ledger.balance.outstandingPaise)]]);
        const pt = createDataTable({caption:"Payment receipts", rows:ledger.payments, columns:[
            {label:"Received",render:r => formatDateTime(r.receivedAt)}, {key:"method",label:"Method"},
            {label:"Amount",numeric:true,render:r => formatCurrency(r.amountPaise)}, {key:"reference",label:"Reference"}
        ]});
        payment.append(pt.element);
        if (workFinished && o.outstandingPaise > 0) payment.append(button("Record Payment", run(async () => {
            if (pendingPayment) throw new Error("Check the previous payment result before recording another.");
            const v = await inputDialog("Record payment", [
                {name:"amount",label:"Amount in rupees",required:true},
                {name:"method",label:"Method",options:[["CASH","Cash"],["UPI","UPI"]],value:"CASH"},
                {name:"receivedAt",label:"Received at",type:"datetime-local",value:toDateTimeInput(),required:true},
                {name:"reference",label:"Reference (optional)"},
                {name:"note",label:"Note (optional)",type:"textarea"}
            ], "Outstanding " + formatCurrency(o.outstandingPaise));
            if (!v) return;
            const amountPaise = rupeesToPaise(v.amount);
            if (amountPaise <= 0 || amountPaise > o.outstandingPaise) throw new Error("Enter an amount within the outstanding balance.");
            if (!await confirmAction("Confirm receipt", "Record " + formatCurrency(amountPaise) + " by " + v.method + "?", "Record Payment")) return;
            const payload = {amountPaise, method:v.method, receivedAt:toApiDateTime(v.receivedAt),
                reference:v.reference || null, note:v.note || null, requestKey:crypto.randomUUID(), expectedVersion:o.version};
            try { await write("/orders/" + id + "/payments", payload); showSuccess("Payment recorded."); }
            catch (e) {
                if (e.outcomeUnknown) {
                    pendingPayment = payload;
                    await loader.refresh();
                }
                throw e;
            }
        }), true));
        if (pendingPayment) {
            notice(payment, "A receipt result is unknown. Check the ledger or retry the same request.", "warning");
            payment.append(button("Retry Same Receipt", run(async () => {
                await write("/orders/" + id + "/payments", pendingPayment); pendingPayment = null;
            })));
        }
        const jobs = card(body, "Pickup and delivery");
        for (const j of o.fulfillmentJobs || []) {
            const r = el("div", null, "work-item");
            r.append(el("span", j.kind + " · " + (j.address || "—")), createBadge(j.status));
            if (!cancelled && ["PENDING","IN_PROGRESS"].includes(j.status)) r.append(button(j.status === "PENDING" ? "Start" : "Complete", run(async () => {
                const status = j.status === "PENDING" ? "IN_PROGRESS" : "COMPLETED";
                if (await confirmAction("Update " + j.kind.toLowerCase(), "Mark this job " + status.replaceAll("_"," ").toLowerCase() + "?", "Update Job"))
                    await write("/fulfillment/" + j.id + "/transition", {status, expectedVersion:o.version,
                        completedAt:status === "COMPLETED" ? new Date().toISOString() : null});
            })));
            jobs.append(r);
        }
        if (!cancelled) jobs.append(button("Add Fulfillment Job", run(async () => {
            const v = await inputDialog("Add pickup or delivery", [
                {name:"kind",label:"Kind",options:[["PICKUP","Pickup"],["DELIVERY","Delivery"]],value:"PICKUP"},
                {name:"address",label:"Address",required:true}, {name:"contact",label:"Contact"},
                {name:"plannedAt",label:"Planned time",type:"datetime-local"}
            ]);
            if (v) await write("/orders/" + id + "/fulfillment", {kind:v.kind,address:v.address,
                contact:v.contact || null, plannedAt:v.plannedAt ? toApiDateTime(v.plannedAt) : null, expectedVersion:o.version});
        })));
        const history = card(body, "History");
        if (!o.history.length) history.append(el("p", "No history events yet."));
        for (const h of o.history) history.append(el("p", formatDateTime(h.occurredAt) + " · " + h.eventType.replaceAll("_"," ")));
    });
    return () => {clearTimeout(taskTimer); loader.cleanup();};
}
