// In-memory demonstration data. No records here are written to the shop database.
import { fetchCustomers, saveCustomer, getCustomer } from "../pages/customers.js";
import { listServices, saveService, addServiceRate } from "../pages/services.js";
import { toDateInput } from "../utils/dates.js";
import { isShoeService, shoeWorkflow, validShoeWorkflow, planWorkflow, earliestShoeHandover } from "./workflow-schedule.js";

const orders = [];
const workflows = new Map();
const locations = Array.from({length: 24}, (_, i) => ({
    id: i + 1, kind: "FIXED", code: String.fromCharCode(65 + Math.floor(i / 6)) + (i % 6 + 1),
    description: "Shelf " + String.fromCharCode(65 + Math.floor(i / 6)) + (i % 6 + 1),
    occupied: false, activeAssignments: []
}));
const assignments = [];
const backups = [];
const requests = new Map();
let sequence = 100;
let initialization;
let settings = {
    business: { name: "Clean Laundry (demo)", address: "", phone: "", taxDetails: "", footer: "" },
    locale: { timeZone: "Asia/Kolkata", currency: "INR" },
    numbering: { customerFormat: "CL-C-{SEQ}", orderFormat: "CL-O-{SEQ}", billFormat: "CL-B-{SEQ}", period: "GLOBAL" },
    workflow: { dueSoonMinutes: 30 },
    backup: { destination: "Demo memory", schedule: "OFF", localTime: null, retentionCount: 5 }
};
const copy = x => structuredClone(x);
const now = () => new Date().toISOString();
const id = () => ++sequence;
const fail = message => { throw new Error(message); };
const page = (items, p = {}) => {
    const size = Math.max(1, Math.min(100, Number(p.size) || 25));
    const index = Math.max(0, Number(p.page) || 0);
    return { items: items.slice(index * size, (index + 1) * size), page: index, size, totalElements: items.length };
};
function findOrder(key) {
    return orders.find(o => String(o.id) === String(key)) || fail("Order not found.");
}
function version(order, body) {
    if (order.version !== body.expectedVersion) {
        const e = new Error("This order changed. Refresh and review it before continuing.");
        e.status = 409;
        throw e;
    }
}
function requireActive(order) {
    if (order.progress === "CANCELLED") fail("This order has been cancelled.");
}
function touch(order, event) {
    order.version++;
    order.history.unshift({ id: id(), entityType: "ORDER", entityId: order.id,
        eventType: event, occurredAt: now(), details: {} });
}
function summary(o) {
    const {id, orderNumber, customerId, customerName, createdAt, dueAt, progress,
        dueIndicator, totalPaise, paidPaise, outstandingPaise, paymentStatus} = o;
    return {id, orderNumber, customerId, customerName, createdAt, dueAt, progress,
        dueIndicator, totalPaise, paidPaise, outstandingPaise, paymentStatus};
}
function due(o) {
    if (["READY", "HANDED_OVER", "CANCELLED"].includes(o.progress)) return "NORMAL";
    const diff = Date.parse(o.dueAt) - Date.now();
    return diff < 0 ? "OVERDUE" : diff <= settings.workflow.dueSoonMinutes * 60000 ? "DUE_SOON" : "NORMAL";
}
function updateProgress(o) {
    if (o.progress === "CANCELLED") return;
    const tasks = o.items.flatMap(i => i.tasks).filter(t => t.required);
    if (o.packages.length && o.packages.every(p => p.handedOverAt)) o.progress = "HANDED_OVER";
    else if (tasks.length && tasks.every(t => ["COMPLETED", "SKIPPED"].includes(t.status))) o.progress = "READY";
    else if (tasks.some(t => t.status !== "PENDING")) o.progress = "IN_PROGRESS";
    else o.progress = "PENDING";
    o.dueIndicator = due(o);
}
function refreshLocations() {
    for (const l of locations) {
        l.activeAssignments = assignments.filter(a => a.locationId === l.id && !a.releasedAt);
        l.occupied = l.activeAssignments.length > 0;
    }
}
async function quote(draft) {
    await getCustomer(draft.customerId);
    const services = await listServices();
    if (!draft.items?.length) fail("Add at least one service.");
    const items = draft.items.map(i => {
        const s = services.find(x => x.id === i.serviceId && x.active);
        if (!s) fail("Select an active service.");
        const ratePaise = s.pricingMode === "FIXED" ? s.currentRate?.ratePaise : i.appliedRatePaise;
        if (!Number.isSafeInteger(ratePaise) || ratePaise < 0) fail("Configure a rate for " + s.name + ".");
        if (!/^\d+(\.\d{1,3})?$/.test(i.quantity) || !/[1-9]/.test(i.quantity)) fail("Enter a positive quantity.");
        const [whole, fraction = ""] = i.quantity.split(".");
        const scaled = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"));
        const total = (BigInt(ratePaise) * scaled + 500n) / 1000n;
        if (total > BigInt(Number.MAX_SAFE_INTEGER)) fail("Amount is too large.");
        return {serviceId: i.serviceId, quantity: i.quantity, unit: i.unit, ratePaise, lineTotalPaise: Number(total)};
    });
    const subtotalPaise = items.reduce((n, i) => n + i.lineTotalPaise, 0);
    if (!Number.isSafeInteger(subtotalPaise)) fail("Amount is too large.");
    return {items, subtotalPaise, adjustments: [], totalPaise: subtotalPaise, quoteFingerprint: JSON.stringify(items)};
}
async function createOrder(draft) {
    if (requests.has(draft.requestKey)) return copy(requests.get(draft.requestKey));
    const q = await quote(draft);
    if (q.quoteFingerprint !== draft.quoteFingerprint) fail("The quote changed. Review it again.");
    const services = await listServices();
    for (const item of draft.items) {
        if (!isShoeService(services.find(s => s.id === item.serviceId))) continue;
        if (!validShoeWorkflow(workflows.get(item.serviceId)?.steps || []))
            fail("Configure washing followed by at least 36 hours of air drying for shoes.");
        if (Date.parse(draft.dueAt) < earliestShoeHandover())
            fail("Allow at least 48 hours from intake for shoe cleaning and air drying. Review the handover time.");
    }
    const customer = await getCustomer(draft.customerId);
    const orderId = id();
    const o = {
        id: orderId, orderNumber: "CL-O-" + orderId, customerId: customer.id, customerName: customer.name,
        createdAt: now(), dueAt: draft.dueAt, progress: "PENDING", dueIndicator: "NORMAL",
        totalPaise: q.totalPaise, paidPaise: 0, outstandingPaise: q.totalPaise,
        paymentStatus: q.totalPaise ? "UNPAID" : "PAID", version: 1,
        fulfillmentType: draft.fulfillmentType, notes: draft.notes || null,
        items: draft.items.map((i, n) => ({
            id: id(), ...i, ratePaise: q.items[n].ratePaise, lineTotalPaise: q.items[n].lineTotalPaise,
            tasks: planWorkflow(workflows.get(i.serviceId)?.steps || [], draft.dueAt,
                isShoeService(services.find(s => s.id === i.serviceId))).map(step => ({
                ...step, id: id(), status: "PENDING",
                startedAt: null, completedAt: null, notes: null
            }))
        })),
        bill: {id: id(), billNumber: "CL-B-" + orderId, issuedAt: now(),
            subtotalPaise: q.subtotalPaise, adjustments: [], totalPaise: q.totalPaise},
        packages: [], payments: [], fulfillmentJobs: (draft.fulfillment || []).map(j => ({
            ...j, id: id(), orderId, status: "PENDING", completedAt: null
        })), history: []
    };
    updateProgress(o);
    orders.unshift(o);
    requests.set(draft.requestKey, o);
    return copy(o);
}
async function initialize() {
    const services = await listServices();
    const prices = {WASHING: 7000, IRONING: 1500, DRY_CLEANING: 12000, SHOE_CLEANING: 20000};
    for (const s of services) {
        if (!(s.code in prices)) continue;
        if (!s.currentRate) await addServiceRate(s.id, {ratePaise: prices[s.code], effectiveFrom: "2020-01-01T00:00:00+05:30", effectiveTo: null, notes: "Demo fixture"});
        if (!s.active) await saveService({code: s.code, name: s.name, nameMr: s.nameMr,
            defaultUnit: s.defaultUnit, pricingMode: s.pricingMode, active: true, notes: s.notes}, s.id);
        workflows.set(s.id, {id: id(), serviceId: s.id, version: 1, active: true, createdAt: now(),
            steps: isShoeService(s) ? shoeWorkflow().map((step, index) => ({...step, id: id(), sequenceNo: index + 1})) :
                [{id: id(), sequenceNo: 1, taskType: s.code === "IRONING" ? "PRESSING" : "WASHING",
                required: true, durationMinutes: null},
                {id: id(), sequenceNo: 2, taskType: "READY_CHECK", required: true, durationMinutes: null}]});
    }
    const customers = await fetchCustomers({q: "", page: 0, size: 25});
    if (!customers.items.length || !services.length) return;
    for (let n = 0; n < Math.min(3, customers.items.length); n++) {
        const s = services[n % services.length];
        const draft = {customerId: customers.items[n].id, dueAt: new Date(Date.now() + (n + 1) * 3600000).toISOString(),
            fulfillmentType: "SHOP", fulfillment: [], notes: null,
            items: [{serviceId: s.id, description: s.name, quantity: "2", unit: s.defaultUnit, instructions: null}]};
        const q = await quote(draft);
        const created = await createOrder({...draft, requestKey: "seed-" + n, quoteFingerprint: q.quoteFingerprint});
        const order = findOrder(created.id);
        if (n > 0) {
            const steps = order.items[0].tasks;
            for (const task of (n === 2 ? steps : steps.slice(0, 1))) {
                task.status = "COMPLETED";
                task.startedAt = now();
                task.completedAt = now();
            }
            updateProgress(order);
            touch(order, "DEMO_PROGRESS");
            const pack = {id: id(), orderId: order.id, packageLabel: order.orderNumber + "-P1",
                items: order.items.map(i => ({orderItemId: i.id, quantity: i.quantity})),
                handedOverAt: null, activeAssignments: []};
            const assignment = {id: id(), packageId: pack.id, locationId: 6 + n,
                assignedAt: now(), releasedAt: null, previousAssignmentId: null};
            pack.activeAssignments.push(assignment);
            order.packages.push(pack);
            assignments.push(assignment);
            touch(order, "STORAGE_ASSIGNED");
        }
    }
    const shoe = services.find(isShoeService);
    if (shoe) {
        const draft = {customerId: customers.items[0].id,
            dueAt: new Date(earliestShoeHandover() + 60000).toISOString(),
            fulfillmentType: "SHOP", fulfillment: [], notes: null,
            items: [{serviceId: shoe.id, description: shoe.name, quantity: "1", unit: shoe.defaultUnit, instructions: null}]};
        const q = await quote(draft);
        await createOrder({...draft, requestKey: "seed-shoes", quoteFingerprint: q.quoteFingerprint});
    }
}
function tasks() {
    return orders.filter(o => o.progress !== "CANCELLED").flatMap(o => o.items.flatMap(i => i.tasks
        .filter(t => !["READY", "HANDED_OVER"].includes(o.progress) || !["PENDING", "IN_PROGRESS"].includes(t.status))
        .map(t => ({
        ...t, orderId: o.id, orderNumber: o.orderNumber, orderItemId: i.id,
        itemDescription: i.description, dueIndicator: taskDue(t), expectedVersion: o.version
    }))));
}
function taskDue(task) {
    if (!["PENDING", "IN_PROGRESS"].includes(task.status)) return "NORMAL";
    const time = Date.parse((task.status === "PENDING" && task.plannedStart) || task.dueAt || "");
    if (!Number.isFinite(time)) return "NORMAL";
    const diff = time - Date.now();
    return diff < 0 ? "OVERDUE" : diff <= settings.workflow.dueSoonMinutes * 60000 ? "DUE_SOON" : "NORMAL";
}
function jobs() {
    return orders.filter(o => o.progress !== "CANCELLED").flatMap(o => o.fulfillmentJobs.map(j => ({...j, orderNumber: o.orderNumber, expectedVersion: o.version})));
}
function balance(o) {
    return {totalPaise: o.totalPaise, paidPaise: o.paidPaise, outstandingPaise: o.outstandingPaise, paymentStatus: o.paymentStatus};
}
export async function demoRequest(method, path, data = {}) {
    initialization ??= initialize();
    await initialization;
    if (method === "GET") {
        const historyMatch = path.match(/^\/customer-history\/(\d+)$/);
        if (historyMatch) {
            const list = orders.filter(o => o.customerId === Number(historyMatch[1]));
            return copy({orders: page(list.map(summary), data),
                billedPaise: list.reduce((n,o) => n + o.totalPaise, 0),
                paidPaise: list.reduce((n,o) => n + o.paidPaise, 0),
                outstandingPaise: list.reduce((n,o) => n + o.outstandingPaise, 0)});
        }
        if (path === "/dashboard") {
            orders.forEach(o => o.dueIndicator = due(o));
            const today = new Intl.DateTimeFormat("en-CA", {timeZone: settings.locale.timeZone}).format(new Date());
            const todayOrders = orders.filter(o => new Intl.DateTimeFormat("en-CA", {timeZone: settings.locale.timeZone}).format(new Date(o.createdAt)) === today);
            return copy({today, refreshedAt: now(), counts: {todayOrders: todayOrders.length,
                pending: orders.filter(o => ["PENDING","IN_PROGRESS"].includes(o.progress)).length,
                ready: orders.filter(o => o.progress === "READY").length,
                overdue: orders.filter(o => due(o) === "OVERDUE").length,
                dueSoon: orders.filter(o => due(o) === "DUE_SOON").length},
                financials: {billedPaise: todayOrders.reduce((n,o) => n + o.totalPaise,0),
                collectedPaise: orders.flatMap(o => o.payments).filter(p => toDateInput(p.receivedAt) === toDateInput()).reduce((n,p) => n + p.amountPaise,0),
                    outstandingAsOfPaise: orders.reduce((n,o) => n + o.outstandingPaise,0)},
                fulfillmentReminders: jobs().filter(j => j.status !== "COMPLETED")});
        }
        if (path === "/orders") {
            const q = String(data.q || "").toLowerCase();
            return copy(page(orders.filter(o => (!q || [o.orderNumber,o.customerName].some(v => v.toLowerCase().includes(q))) &&
                (!data.progress || o.progress === data.progress) && (!data.paymentStatus || o.paymentStatus === data.paymentStatus) &&
                (!data.from || toDateInput(o.createdAt) >= data.from) && (!data.to || toDateInput(o.createdAt) < data.to))
                .map(o => ({...summary(o), dueIndicator: due(o)})), data));
        }
        let m = path.match(/^\/orders\/(\d+)$/);
        if (m) return copy(findOrder(m[1]));
        m = path.match(/^\/orders\/(\d+)\/payments$/);
        if (m) { const o = findOrder(m[1]); return copy({payments: o.payments, balance: balance(o)}); }
        if (path === "/tasks") return copy(page(tasks().filter(t =>
            (!data.status || t.status === data.status) && (!data.taskType || t.taskType === data.taskType) &&
            (!data.dueBefore || (t.dueAt && t.dueAt < data.dueBefore))), data));
        if (path === "/storage") { refreshLocations(); return copy(locations.filter(l =>
            !data.q || (l.code + " " + l.description).toLowerCase().includes(String(data.q).toLowerCase()))); }
        m = path.match(/^\/packages\/(\d+)\/storage-history$/);
        if (m) return copy(assignments.filter(a => a.packageId === Number(m[1])));
        if (path === "/fulfillment") return copy(jobs().filter(j =>
            (!data.kind || j.kind === data.kind) && (!data.status || j.status === data.status) &&
            (!data.from || j.plannedAt && j.plannedAt >= data.from) &&
            (!data.to || j.plannedAt && j.plannedAt < data.to)));
        m = path.match(/^\/services\/(\d+)\/workflow$/);
        if (m) return copy(workflows.get(Number(m[1])) || null);
        if (path === "/settings") return copy(settings);
        if (path === "/backups") return copy(backups);
        if (path === "/reports") {
            const inRange = timestamp => toDateInput(timestamp) >= data.from && toDateInput(timestamp) < data.to;
            const rows = orders.filter(o => inRange(o.createdAt));
            const groups = new Map();
            function groupKey(timestamp, order) {
                const date = toDateInput(timestamp);
                if (data.groupBy === "CUSTOMER") return order.customerName;
                if (data.groupBy === "YEAR") return date.slice(0,4);
                if (data.groupBy === "MONTH") return date.slice(0,7);
                if (data.groupBy === "WEEK") {
                    const d = new Date(date + "T00:00:00Z");
                    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
                    return d.toISOString().slice(0,10);
                }
                return date;
            }
            function group(key) {
                if (!groups.has(key)) groups.set(key, {key, billedPaise:0, collectedPaise:0, outstandingAsOfPaise:0, orderCount:0});
                return groups.get(key);
            }
            const serviceNames = new Map((await listServices()).map(s => [s.id,s.name]));
            for (const o of rows) {
                if (data.groupBy === "SERVICE") {
                    for (const item of o.items) group(serviceNames.get(item.serviceId) || item.description).billedPaise += item.lineTotalPaise;
                } else {
                    const r = group(groupKey(o.createdAt,o));
                    r.billedPaise += o.totalPaise; r.orderCount++;
                }
            }
            const beforeCutoff = orders.filter(o => toDateInput(o.createdAt) < data.to);
            const outstanding = beforeCutoff.reduce((n,o) => n + o.totalPaise -
                o.payments.filter(p => toDateInput(p.receivedAt) < data.to).reduce((a,p) => a + p.amountPaise,0),0);
            const collected = orders.flatMap(o => o.payments).filter(p => inRange(p.receivedAt)).reduce((n,p) => n + p.amountPaise,0);
            if (data.groupBy !== "SERVICE") {
                for (const o of beforeCutoff) {
                    const key = groupKey(o.createdAt,o);
                    if (groups.has(key)) groups.get(key).outstandingAsOfPaise += o.totalPaise -
                        o.payments.filter(p => toDateInput(p.receivedAt) < data.to).reduce((n,p) => n + p.amountPaise,0);
                    for (const p of o.payments.filter(p => inRange(p.receivedAt))) group(groupKey(p.receivedAt,o)).collectedPaise += p.amountPaise;
                }
            } else {
                for (const r of groups.values()) {r.collectedPaise = null; r.outstandingAsOfPaise = null; r.orderCount = null;}
            }
            return {from: data.from, to: data.to, currency: "INR", billedPaise: rows.reduce((n,o) => n + o.totalPaise,0),
                collectedPaise: collected, outstandingAsOfPaise: outstanding, orderCount: rows.length, rows: [...groups.values()]};
        }
    }
    if (method === "POST" && path === "/orders/quote") return quote(data);
    if (method === "POST" && path === "/orders") return createOrder(data);
    let cancellation = path.match(/^\/orders\/(\d+)\/cancel$/);
    if (method === "POST" && cancellation) {
        const o = findOrder(cancellation[1]);
        version(o, data);
        if (!["PENDING", "IN_PROGRESS", "READY"].includes(o.progress) || o.packages.some(p => p.handedOverAt))
            fail("This order cannot be cancelled after handover or cancellation.");
        o.progress = "CANCELLED";
        o.dueIndicator = "NORMAL";
        touch(o, "ORDER_CANCELLED");
        return copy(o);
    }
    let m = path.match(/^\/tasks\/(\d+)\/(start|complete|skip)$/);
    if (method === "POST" && m) {
        const o = orders.find(x => x.items.some(i => i.tasks.some(t => t.id === Number(m[1])))) || fail("Task not found.");
        version(o, data); requireActive(o);
        const item = o.items.find(i => i.tasks.some(t => t.id === Number(m[1])));
        const t = item.tasks.find(x => x.id === Number(m[1]));
        if (item.tasks.some(x => x.sequenceNo < t.sequenceNo && x.required && !["COMPLETED","SKIPPED"].includes(x.status))) fail("Complete earlier tasks first.");
        if (m[2] === "start" && t.status === "PENDING") {t.status = "IN_PROGRESS"; t.startedAt = now();}
        else if (m[2] === "complete" && t.status === "IN_PROGRESS") {
            if (t.durationMinutes && Date.now() < Date.parse(t.startedAt) + t.durationMinutes * 60000) fail("The task duration has not elapsed.");
            t.status = "COMPLETED"; t.completedAt = now(); t.notes = data.notes || null;
        } else if (m[2] === "skip" && !t.required && t.status === "PENDING" && data.reason) {t.status = "SKIPPED"; t.notes = data.reason;}
        else fail("This task cannot make that transition.");
        updateProgress(o); touch(o, "TASK_" + m[2].toUpperCase());
        return copy({task: t, order: summary(o)});
    }
    m = path.match(/^\/orders\/(\d+)\/payments$/);
    if (method === "POST" && m) {
        if (requests.has(data.requestKey)) return copy(requests.get(data.requestKey));
        const o = findOrder(m[1]); version(o, data); requireActive(o);
        if (!Number.isSafeInteger(data.amountPaise) || data.amountPaise <= 0 || data.amountPaise > o.outstandingPaise) fail("Enter an amount within the outstanding balance.");
        const p = {id: id(), amountPaise: data.amountPaise, method: data.method, receivedAt: data.receivedAt,
            recordedAt: now(), reference: data.reference || null, note: data.note || null, correctionOf: null};
        o.payments.push(p); o.paidPaise += p.amountPaise; o.outstandingPaise -= p.amountPaise;
        o.paymentStatus = o.outstandingPaise ? "PARTIAL" : "PAID"; touch(o, "PAYMENT_RECORDED");
        const result = {payment: p, balance: balance(o)};
        requests.set(data.requestKey, result); return copy(result);
    }
    m = path.match(/^\/orders\/(\d+)\/packages$/);
    if (method === "POST" && m) {
        const o = findOrder(m[1]); version(o, data); requireActive(o);
        if (!data.items?.length || !data.packageLabel) fail("Enter a package label and allocation.");
        for (const a of data.items) {
            const i = o.items.find(x => x.id === a.orderItemId) || fail("Item not found.");
            const used = o.packages.flatMap(p => p.items).filter(x => x.orderItemId === i.id).reduce((n,x) => n + Number(x.quantity),0);
            if (!(Number(a.quantity) > 0) || used + Number(a.quantity) > Number(i.quantity) + 1e-9) fail("Allocation exceeds the item quantity.");
        }
        const p = {id: id(), orderId: o.id, packageLabel: data.packageLabel, items: data.items, handedOverAt: null, activeAssignments: []};
        o.packages.push(p); touch(o, "PACKAGE_CREATED"); return copy(p);
    }
    if (method === "POST" && path === "/storage/locations") {
        if (!data.description) fail("Enter a description.");
        const l = {id: id(), kind: "CUSTOM", code: null, description: data.description, occupied: false, activeAssignments: []};
        locations.push(l); return copy(l);
    }
    if (method === "POST" && path === "/storage/assignments") {
        const o = orders.find(x => x.packages.some(p => p.id === data.packageId)) || fail("Package not found.");
        version(o, data); requireActive(o); refreshLocations();
        const l = locations.find(x => x.id === data.locationId) || fail("Location not found.");
        if (l.kind === "FIXED" && l.occupied) fail("This slot is occupied.");
        const p = o.packages.find(x => x.id === data.packageId);
        if (p.handedOverAt || p.activeAssignments.length) fail("Package already assigned or handed over.");
        const a = {id: id(), packageId: p.id, locationId: l.id, assignedAt: now(), releasedAt: null, previousAssignmentId: null};
        assignments.push(a); p.activeAssignments.push(a); touch(o, "STORAGE_ASSIGNED"); return copy(a);
    }
    m = path.match(/^\/storage\/assignments\/(\d+)\/(move|release)$/);
    if (method === "POST" && m) {
        const a = assignments.find(x => x.id === Number(m[1])) || fail("Assignment not found.");
        if (a.releasedAt) fail("Assignment is already released.");
        const o = orders.find(x => x.packages.some(p => p.id === a.packageId));
        version(o, data);
        const p = o.packages.find(x => x.id === a.packageId);
        refreshLocations();
        let next = null;
        if (m[2] === "move") {
            requireActive(o);
            const l = locations.find(x => x.id === data.locationId) || fail("Location not found.");
            if (l.id === a.locationId || l.kind === "FIXED" && l.occupied) fail("Choose another available location.");
            next = {...a, id: id(), locationId: l.id, assignedAt: now(), releasedAt: null, previousAssignmentId: a.id};
            assignments.push(next);
        }
        a.releasedAt = now(); p.activeAssignments = next ? [next] : [];
        touch(o, "STORAGE_" + m[2].toUpperCase()); return copy(next || a);
    }
    m = path.match(/^\/packages\/(\d+)\/handover$/);
    if (method === "POST" && m) {
        const o = orders.find(x => x.packages.some(p => p.id === Number(m[1]))) || fail("Package not found.");
        version(o, data); requireActive(o);
        const p = o.packages.find(x => x.id === Number(m[1]));
        if (o.progress !== "READY" || p.handedOverAt || !p.activeAssignments.length) fail("Package must be ready and stored.");
        if (o.outstandingPaise) fail("Outstanding balance must be resolved first.");
        p.handedOverAt = data.handedOverAt;
        p.activeAssignments.forEach(a => a.releasedAt = data.handedOverAt); p.activeAssignments = [];
        updateProgress(o); touch(o, "PACKAGE_HANDOVER"); return copy({package: p, order: summary(o)});
    }
    m = path.match(/^\/orders\/(\d+)\/fulfillment$/);
    if (method === "POST" && m) {
        const o = findOrder(m[1]); version(o, data); requireActive(o);
        const j = {...data, id: id(), orderId: o.id, status: "PENDING", completedAt: null};
        delete j.expectedVersion; o.fulfillmentJobs.push(j); touch(o, "JOB_CREATED"); return copy(j);
    }
    m = path.match(/^\/fulfillment\/(\d+)\/transition$/);
    if (method === "POST" && m) {
        const o = orders.find(x => x.fulfillmentJobs.some(j => j.id === Number(m[1]))) || fail("Job not found.");
        version(o, data); requireActive(o);
        const j = o.fulfillmentJobs.find(x => x.id === Number(m[1]));
        if (!(j.status === "PENDING" && data.status === "IN_PROGRESS" ||
            j.status === "IN_PROGRESS" && data.status === "COMPLETED" && data.completedAt)) fail("Invalid job transition.");
        j.status = data.status; j.completedAt = data.completedAt || null; touch(o, "JOB_UPDATED"); return copy(j);
    }
    m = path.match(/^\/services\/(\d+)\/workflow$/);
    if (method === "PUT" && m) {
        const serviceId = Number(m[1]);
        if (!data.steps?.length || !data.steps.some(s => s.required)) fail("Add at least one required step.");
        const service = (await listServices()).find(s => s.id === serviceId);
        if (isShoeService(service) && !validShoeWorkflow(data.steps))
            fail("Shoe cleaning requires washing followed by at least 36 hours of natural drying.");
        const w = {id: id(), serviceId, version: (workflows.get(serviceId)?.version || 0) + 1,
            active: true, createdAt: now(), steps: data.steps.map(s => ({...s, id: id()}))};
        workflows.set(serviceId, w); return copy(w);
    }
    if (method === "PUT" && path === "/settings") {settings = copy(data); return copy(settings);}
    if (method === "POST" && path === "/backups") {
        const b = {id: id(), kind: "BACKUP", startedAt: now(), finishedAt: now(), destination: "Demo memory", result: "SUCCESS", message: "Demo snapshot"};
        backups.unshift(b); b.snapshot = copy({orders, locations, assignments, settings}); return copy(b);
    }
    if (method === "POST" && path === "/backups/restore") {
        const b = backups.find(x => x.id === data.backupId) || fail("Backup not found.");
        if (!data.confirmed) fail("Confirm restore first.");
        const s = copy(b.snapshot);
        orders.splice(0, orders.length, ...s.orders); locations.splice(0, locations.length, ...s.locations);
        assignments.splice(0, assignments.length, ...s.assignments); settings = s.settings;
        refreshLocations();
        const run = {id: id(), kind: "RESTORE", startedAt: now(), finishedAt: now(), destination: "Demo memory", result: "SUCCESS", message: "Demo snapshot restored"};
        backups.unshift(run); return copy(run);
    }
    fail("This operation is unavailable in the demo.");
}
