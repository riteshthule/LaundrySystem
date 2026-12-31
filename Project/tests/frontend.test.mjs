import test from "node:test";
import assert from "node:assert/strict";
import { read, write } from "../src/main/resources/static/js/core/api.js";
import { rupeesToPaise, formatCurrency } from "../src/main/resources/static/js/utils/currency.js";
import { isValidDate, toApiDateTime } from "../src/main/resources/static/js/utils/dates.js";
import { fetchCustomers, saveCustomer, getCustomerHistory } from "../src/main/resources/static/js/pages/customers.js";
import { listServices, listServiceRates, addServiceRate } from "../src/main/resources/static/js/pages/services.js";
import { loadOrderContext, storageSummary } from "../src/main/resources/static/js/components/counter-order.js";
import { compareTaskDue, loadTaskQueue } from "../src/main/resources/static/js/core/task-queue.js";
import { canCancelOrder } from "../src/main/resources/static/js/components/cancel-order.js";
import { shoeWorkflow, validShoeWorkflow, planWorkflow, taskAvailableAt, earliestShoeHandover,
    SHOE_AIR_DRY_MINUTES } from "../src/main/resources/static/js/core/workflow-schedule.js";

test("money and date helpers", () => {
    assert.equal(rupeesToPaise("250.75"), 25075);
    assert.match(formatCurrency(12500000), /1,25,000/);
    assert.throws(() => rupeesToPaise("1.234"));
    assert.equal(isValidDate("2028-02-29"), true);
    assert.equal(isValidDate("2026-02-29"), false);
    assert.equal(toApiDateTime("2026-12-31T17:30"), "2026-12-31T17:30:00+05:30");
});

test("shared demo order, tasks, payment and storage flow", async () => {
    const dashboard = await read("/dashboard");
    assert.ok(dashboard.counts.todayOrders > 0);
    const customer = await saveCustomer({name:"Test Customer",mobile:null,address:null,notes:null});
    const service = (await listServices()).find(s => s.code === "WASHING");
    const draft = {customerId:customer.id,dueAt:new Date(Date.now()+3600000).toISOString(),
        fulfillmentType:"SHOP",fulfillment:[],notes:null,
        items:[{serviceId:service.id,description:"Clothes",quantity:"2",unit:"KG",instructions:null}]};
    const quote = await write("/orders/quote",draft);
    assert.equal(quote.totalPaise,14000);
    const payload = {...draft,quoteFingerprint:quote.quoteFingerprint,requestKey:"test-order"};
    const order = await write("/orders",payload);
    assert.equal((await write("/orders",payload)).id,order.id);
    assert.equal((await read("/orders/"+order.id)).customerId,customer.id);
    assert.equal((await getCustomerHistory(customer.id)).orders.totalElements,1);
    const payment = {amountPaise:14000,method:"CASH",receivedAt:new Date().toISOString(),requestKey:"test-payment",expectedVersion:order.version};
    assert.equal((await write("/orders/"+order.id+"/payments",payment)).balance.outstandingPaise,0);
    let current = await read("/orders/"+order.id);
    for (const task of current.items[0].tasks) {
        await write("/tasks/"+task.id+"/start",{expectedVersion:current.version});
        current = await read("/orders/"+order.id);
        await write("/tasks/"+task.id+"/complete",{expectedVersion:current.version});
        current = await read("/orders/"+order.id);
    }
    assert.equal(current.progress,"READY");
    const pack = await write("/orders/"+order.id+"/packages",{packageLabel:"Test pack",
        items:[{orderItemId:current.items[0].id,quantity:"2"}],expectedVersion:current.version});
    current = await read("/orders/"+order.id);
    await write("/storage/assignments",{packageId:pack.id,locationId:1,expectedVersion:current.version});
    current = await read("/orders/"+order.id);
    await write("/packages/"+pack.id+"/handover",{handedOverAt:new Date().toISOString(),expectedVersion:current.version});
    assert.equal((await read("/orders/"+order.id)).progress,"HANDED_OVER");
    assert.equal((await fetchCustomers({q:"Test Customer",page:0,size:25})).totalElements,1);
});

test("rates reject overlap and backups remain available", async () => {
    const service = (await listServices())[0];
    const rates = await listServiceRates(service.id);
    assert.ok(rates.totalElements > 0);
    await assert.rejects(addServiceRate(service.id,{ratePaise:100,effectiveFrom:"2020-01-01T00:00:00+05:30",effectiveTo:null}));
    const backup = await write("/backups");
    assert.equal(backup.result,"SUCCESS");
    assert.equal((await read("/backups"))[0].id,backup.id);
});

test("counter view identifies stored orders by shelf and customer", async () => {
    const ready = await read("/orders", {progress: "READY", page: 0, size: 25});
    assert.ok(ready.items.length);
    const row = ready.items[0];
    const {details, locations} = await loadOrderContext([row.id, row.id]);
    assert.equal(details.size, 1);
    const order = details.get(String(row.id));
    assert.equal(order.customerName, row.customerName);
    assert.match(storageSummary(order, locations), /Shelf B2/);
    assert.match(storageSummary(order, locations, order.items[0].id), /Shelf B2/);
    assert.equal(storageSummary(null, locations), "Storage unavailable");
    assert.equal(storageSummary({...order, packages: []}, locations), "Not stored yet");
});

test("work queue sorts all pages by due time before paginating", async () => {
    const pending = Array.from({length: 105}, (_, i) => ({
        id: i + 1, status: "PENDING", sequenceNo: 1,
        dueAt: new Date(Date.UTC(2026, 0, 1, 0, 105 - i)).toISOString()
    }));
    pending.push({id: 200, status: "PENDING", dueAt: null});
    const running = [{id: 300, status: "IN_PROGRESS", dueAt: "2025-12-31T23:00:00Z"}];
    const reader = async (_path, {status, page, size}) => {
        const rows = status === "PENDING" ? pending : running;
        return {items: rows.slice(page * size, (page + 1) * size), totalElements: rows.length};
    };
    const first = await loadTaskQueue({page: 0, size: 2}, undefined, reader);
    assert.deepEqual(first.items.map(t => t.id), [300, 105]);
    assert.equal(first.totalElements, 107);
    const last = await loadTaskQueue({page: 1000, size: 2}, undefined, reader);
    assert.equal(last.items.at(-1).id, 200);
    assert.ok(compareTaskDue({id:1, dueAt:null}, {id:2, dueAt:"2026-01-01T00:00:00Z"}) > 0);
});

test("cancelling preserves receipts and removes work from the queue", async () => {
    const customer = await saveCustomer({name:"Cancellation Test",mobile:null,address:null,notes:null});
    const service = (await listServices()).find(s => s.code === "WASHING");
    const draft = {customerId:customer.id,dueAt:new Date(Date.now()+3600000).toISOString(),
        fulfillmentType:"SHOP",fulfillment:[],notes:null,
        items:[{serviceId:service.id,description:"Clothes",quantity:"1",unit:"KG",instructions:null}]};
    const quote = await write("/orders/quote",draft);
    const order = await write("/orders",{...draft,quoteFingerprint:quote.quoteFingerprint,requestKey:"cancel-test-order"});
    assert.equal(canCancelOrder(order),true);
    await write("/orders/"+order.id+"/payments",{amountPaise:100,method:"CASH",
        receivedAt:new Date().toISOString(),requestKey:"cancel-test-payment",expectedVersion:order.version});
    const current = await read("/orders/"+order.id);
    await assert.rejects(write("/orders/"+order.id+"/cancel",{expectedVersion:order.version}));
    const cancelled = await write("/orders/"+order.id+"/cancel",{expectedVersion:current.version});
    assert.equal(cancelled.progress,"CANCELLED");
    assert.equal(cancelled.paidPaise,100);
    assert.equal(canCancelOrder(cancelled),false);
    assert.equal(canCancelOrder({...current,packages:[{handedOverAt:new Date().toISOString()}]}),false);
    const queue = await loadTaskQueue({page:0,size:100});
    assert.ok(!queue.items.some(t => t.orderId === order.id));
    await assert.rejects(write("/tasks/"+current.items[0].tasks[0].id+"/start",{expectedVersion:cancelled.version}));
    await assert.rejects(write("/orders/"+order.id+"/cancel",{expectedVersion:cancelled.version}));
});

test("shoe workflow reserves 36 hours of drying within a two-day turnaround", () => {
    const due = "2027-01-03T12:00:00Z";
    const steps = shoeWorkflow();
    assert.equal(validShoeWorkflow(steps), true);
    assert.equal(validShoeWorkflow([steps[1], steps[0], steps[2]]), false);
    assert.equal(validShoeWorkflow([steps[0], {...steps[1], durationMinutes: 60}, steps[2]]), false);
    const [clean, dry, check] = planWorkflow(steps, due, true);
    assert.equal(Date.parse(due) - Date.parse(clean.plannedStart), 48 * 3600000);
    assert.equal(clean.dueAt, dry.plannedStart);
    assert.equal(Date.parse(dry.dueAt) - Date.parse(dry.plannedStart), 36 * 3600000);
    assert.equal(check.dueAt, new Date(due).toISOString());
    assert.equal(taskAvailableAt({...dry, startedAt: "2027-01-01T12:00:00Z"}),
        Date.parse("2027-01-01T12:00:00Z") + SHOE_AIR_DRY_MINUTES * 60000);
    assert.equal(compareTaskDue({...clean, id:1, status:"PENDING"},
        {id:2, status:"PENDING", dueAt:"2027-01-02T12:00:00Z"}), -1);
});

test("shoe orders require two days and cannot finish air drying early", async () => {
    const shoe = (await listServices()).find(s => s.code === "SHOE_CLEANING");
    const customer = await saveCustomer({name:"Shoe Test",mobile:null,address:null,notes:null});
    const draft = {customerId:customer.id,dueAt:new Date(earliestShoeHandover()+3600000).toISOString(),
        fulfillmentType:"SHOP",fulfillment:[],notes:null,
        items:[{serviceId:shoe.id,description:"Shoes",quantity:"1",unit:"PAIR",instructions:null}]};
    const quote = await write("/orders/quote",draft);
    await assert.rejects(write("/orders",{...draft,dueAt:new Date(Date.now()+3600000).toISOString(),
        quoteFingerprint:quote.quoteFingerprint,requestKey:"shoe-too-soon"}));
    const order = await write("/orders",{...draft,quoteFingerprint:quote.quoteFingerprint,requestKey:"shoe-test"});
    let current = await read("/orders/"+order.id);
    const [clean,dry] = current.items[0].tasks;
    await assert.rejects(write("/tasks/"+dry.id+"/start",{expectedVersion:current.version}));
    await write("/tasks/"+clean.id+"/start",{expectedVersion:current.version});
    current = await read("/orders/"+order.id);
    await write("/tasks/"+clean.id+"/complete",{expectedVersion:current.version});
    current = await read("/orders/"+order.id);
    await write("/tasks/"+dry.id+"/start",{expectedVersion:current.version});
    current = await read("/orders/"+order.id);
    await assert.rejects(write("/tasks/"+dry.id+"/complete",{expectedVersion:current.version}));
    assert.equal(current.progress,"IN_PROGRESS");
});

