import { read, write } from "../core/api.js";
import { DEMO_MODE } from "../core/mode.js";
import { fetchCustomers, saveCustomer } from "./customers.js";
import { listServices } from "./services.js";
import { el, heading, card, field, button, link, notice, errorMessage } from "../core/ui.js";
import { formatCurrency, rupeesToPaise } from "../utils/currency.js";
import { toApiDateTime, toDateTimeInput, formatDateTime } from "../utils/dates.js";
import { validateQuantity } from "../utils/validation.js";
import { showSuccess } from "../components/toast.js";
import { openCounterOrder } from "../components/counter-order.js";
import { isShoeService, earliestShoeHandover, validShoeWorkflow } from "../core/workflow-schedule.js";

export function mountOrderForm(container) {
    const screen = heading(container, "New Order", "Choose a customer, add services and review the quote.", link("All Orders", "/orders"));
    if (DEMO_MODE) notice(screen, "Demo mode. Sample records remain in memory until the page is refreshed.");
    const message = el("div");
    screen.append(message);
    const form = el("form", null, "order-form");
    form.noValidate = true;
    const fields = el("fieldset", null, "order-fields");
    form.append(fields);
    screen.append(form);
    const customerCard = card(fields, "1. Customer");
    const picker = el("div", null, "customer-picker");
    customerCard.append(picker);
    const search = field(picker, "Find by name or mobile", {type: "search"});
    const customerChoice = field(picker, "Selected customer", {options: [["", "Select a customer"]], required: true});
    const customerQuick = el("div", null, "quick-actions");
    customerCard.append(customerQuick);
    const customerStatus = el("p", "", "form-help");
    const quick = el("div", null, "card");
    quick.hidden = true;
    customerCard.append(customerStatus, quick);
    const quickName = field(quick, "Customer name", {required: true});
    const quickMobile = field(quick, "Mobile (optional)", {type: "tel"});
    const serviceCard = card(fields, "2. Laundry services");
    const lineArea = el("div");
    serviceCard.append(lineArea);
    const storageCard = card(fields, "3. Storage at intake");
    const shelf = field(storageCard, "Store all items together (optional)", {
        options: [["", "Assign later"]]
    });
    const shelfStatus = el("p", "You can also assign separate packages from the order screen.", "form-help");
    storageCard.append(shelfStatus);
    const deliveryCard = card(fields, "4. Due date and fulfillment");
    const due = field(deliveryCard, "Due date and time", {type: "datetime-local", required: true, help: "Shop local time."});
    const dueShortcuts = el("div", null, "quick-actions");
    for (const [label, hours] of [["In 2 hours", 2], ["Tomorrow, same time", 24]]) {
        dueShortcuts.append(button(label, () => {
            due.value = toDateTimeInput(new Date(Date.now() + hours * 3600000));
            dirty = true; invalidate();
        }));
    }
    due.parentElement.parentElement.after(dueShortcuts);
    const shoeHelp = el("div", null, "alert alert-info");
    shoeHelp.hidden = true;
    shoeHelp.append(el("p", "Shoe cleaning starts first. Allow at least 2 days for handover, including 36 hours of air drying after cleaning."));
    shoeHelp.append(el("p", "The suggested handover time rounds up to the next hour.", "form-help"),
        button("Suggest handover time", () => {setShoeDue(); dirty = true; invalidate();}));
    dueShortcuts.after(shoeHelp);
    const kind = field(deliveryCard, "Fulfillment", {options: [["SHOP","At shop"],["PICKUP","Home pickup"],["DELIVERY","Home delivery"],["BOTH","Pickup and delivery"]], value: "SHOP"});
    const deliveryDetails = el("div");
    deliveryCard.append(deliveryDetails);
    const address = field(deliveryDetails, "Pickup / delivery address", {type: "textarea"});
    const contact = field(deliveryDetails, "Contact number", {type: "tel"});
    deliveryDetails.hidden = true;
    const notes = field(deliveryCard, "Order notes", {type: "textarea"});
    const reviewButton = el("button", "Review Quote", "button button-primary");
    reviewButton.type = "submit";
    fields.append(reviewButton);
    const review = card(screen, "5. Review quote");
    review.hidden = true;
    const summary = el("div");
    review.append(summary);
    let alive = true, busy = false, uncertain = false, reviewed = null, dirty = false;
    let services = [], lines = [], searchTicket = 0, searchTimer, autoShoeDue = "";
    const controller = new AbortController();
    function invalidate() {
        if (uncertain) return;
        reviewed = null;
        review.hidden = true;
        message.replaceChildren();
    }
    function report(e) { if (alive) notice(message, errorMessage(e), "danger"); }
    function chooseCustomer(c) {
        const value = String(c.id);
        if (![...customerChoice.options].some(o => o.value === value))
            customerChoice.add(new Option(c.name + (c.mobile ? " · " + c.mobile : " · Ref " + c.customerCode), value));
        customerChoice.value = value;
        updateCustomerButtons();
    }
    function updateCustomerButtons() {
        for (const b of customerQuick.querySelectorAll("button"))
            b.setAttribute("aria-pressed", String(b.dataset.customerId === customerChoice.value));
    }
    async function findCustomers() {
        const ticket = ++searchTicket;
        customerStatus.textContent = "Searching…";
        try {
            const result = await fetchCustomers({q: search.value.trim(), page: 0, size: 100, signal: controller.signal});
            if (!alive || ticket !== searchTicket) return;
            const selected = customerChoice.selectedOptions[0];
            customerChoice.replaceChildren(new Option("Select a customer", ""));
            if (selected?.value) customerChoice.add(new Option(selected.text, selected.value, true, true));
            for (const c of result.items) {
                if (![...customerChoice.options].some(o => o.value === String(c.id)))
                    customerChoice.add(new Option(c.name + (c.mobile ? " · " + c.mobile : " · Ref " + c.customerCode), String(c.id)));
            }
            customerChoice.value = selected?.value || (search.value.trim() && result.items.length === 1 ? String(result.items[0].id) : "");
            customerQuick.replaceChildren();
            if (!search.value.trim()) {
                for (const c of result.items.slice(0, 4)) {
                    const b = button(c.name + (c.mobile ? " · " + c.mobile.slice(-4) : ""), () => {
                        chooseCustomer(c); dirty = true; invalidate();
                    });
                    b.dataset.customerId = String(c.id);
                    customerQuick.append(b);
                }
            }
            updateCustomerButtons();
            customerStatus.textContent = result.totalElements > 100 ? "Refine your search to see more matches." : result.totalElements + " customers found.";
        } catch (e) { if (alive) customerStatus.textContent = errorMessage(e); }
    }
    const quickSave = button("Save customer", async () => {
        if (!quickName.value.trim() || quickName.value.trim().length > 120) {
            quickName.setCustomValidity("Enter a name of up to 120 characters.");
            quickName.reportValidity(); return;
        }
        quickName.setCustomValidity("");
        quickSave.disabled = true;
        try {
            const c = await saveCustomer({name: quickName.value.trim(), mobile: quickMobile.value.trim() || null, address: null, notes: null});
            if (!alive) return;
            clearTimeout(searchTimer); ++searchTicket;
            chooseCustomer(c); dirty = true; quick.hidden = true; quickName.value = ""; quickMobile.value = "";
            invalidate(); showSuccess(DEMO_MODE ? "Demo customer added." : "Customer saved.");
        } catch (e) {
            report(e);
            if (e.outcomeUnknown) {quickSave.textContent = "Check customer list before retrying"; return;}
        } finally { if (!quickSave.textContent.startsWith("Check")) quickSave.disabled = false; }
    }, true);
    quickName.addEventListener("input", () => quickName.setCustomValidity(""));
    quick.append(quickSave, button("Cancel", () => {quick.hidden = true;}));
    search.addEventListener("input", () => {
        ++searchTicket; clearTimeout(searchTimer);
        customerChoice.replaceChildren(new Option("Select a customer", ""));
        customerQuick.replaceChildren();
        customerStatus.textContent = "Searching…";
        searchTimer = setTimeout(findCustomers, 250);
    });
    customerChoice.addEventListener("change", updateCustomerButtons);
    search.addEventListener("keydown", e => {
        if (e.key === "Enter") {e.preventDefault(); clearTimeout(searchTimer); findCustomers().then(() => customerChoice.focus());}
    });
    customerCard.append(button("+ New customer", () => {
        quick.hidden = false;
        quickName.value = search.value.trim();
        quickName.focus();
    }));
    kind.addEventListener("change", () => {deliveryDetails.hidden = kind.value === "SHOP";});
    function updateLineButtons() {
        lines.forEach(l => l.remove.disabled = lines.length === 1);
    }
    function hasShoes() {
        return lines.some(l => isShoeService(services.find(s => String(s.id) === l.service.value)));
    }
    function setShoeDue() {
        const hour = Math.ceil(earliestShoeHandover() / 3600000) * 3600000;
        due.value = toDateTimeInput(new Date(hour));
        autoShoeDue = due.value;
    }
    function syncShoeDue() {
        const shoe = hasShoes();
        shoeHelp.hidden = !shoe;
        dueShortcuts.querySelectorAll("button").forEach(b => b.disabled = shoe);
        if (shoe && !due.value) setShoeDue();
    }
    function addLine(serviceId = "") {
        const box = el("div", null, "card order-line");
        const service = field(box, "Service", {options: [["","Select a service"], ...services.map(s => [String(s.id), s.name])], required: true});
        const description = field(box, "Item description", {required: true});
        const quantity = field(box, "Quantity", {value: "1", required: true});
        quantity.inputMode = "decimal";
        const rateText = el("p", "Select a service to see its unit and rate.", "form-help");
        box.append(rateText);
        const manual = el("div");
        box.append(manual);
        const rate = field(manual, "Approved rate in rupees");
        rate.inputMode = "decimal";
        manual.hidden = true;
        service.addEventListener("change", () => {
            const s = services.find(x => String(x.id) === service.value);
            description.value = s?.name || "";
            manual.hidden = !s || s.pricingMode === "FIXED";
            rate.value = "";
            rateText.textContent = s ? s.defaultUnit + " · " + (s.currentRate ? formatCurrency(s.currentRate.ratePaise) : "Rate determined at quote") : "Select a service.";
            syncShoeDue();
        });
        const line = {box, service, description, quantity, rate};
        line.remove = button("Remove service", () => {
            if (lines.length <= 1) return;
            lines = lines.filter(x => x !== line); box.remove(); updateLineButtons(); syncShoeDue(); invalidate();
        });
        box.append(line.remove); lineArea.append(box); lines.push(line); updateLineButtons(); invalidate();
        if (serviceId) {service.value = serviceId; service.dispatchEvent(new Event("change", {bubbles: true}));}
        return line;
    }
    const shortcuts = el("div", null, "quick-actions");
    serviceCard.insertBefore(shortcuts, lineArea);
    serviceCard.append(button("+ Another service", () => { dirty = true; addLine().service.focus(); }));
    function buildDraft() {
        if (!Number(customerChoice.value)) throw new Error("Select a customer.");
        if (hasShoes() && autoShoeDue && due.value === autoShoeDue &&
            Date.parse(toApiDateTime(due.value)) < earliestShoeHandover()) setShoeDue();
        const dueAt = toApiDateTime(due.value);
        if (hasShoes() && Date.parse(dueAt) < earliestShoeHandover()) {
            due.focus(); throw new Error("Shoe cleaning needs at least 48 hours before handover. Choose a later time.");
        }
        if (!lines.length) throw new Error("Add at least one service.");
        const items = lines.map(l => {
            const s = services.find(x => String(x.id) === l.service.value);
            if (!s) {l.service.focus(); throw new Error("Select a service for each line.");}
            if (!l.description.value.trim() || l.description.value.trim().length > 500) {
                l.description.focus(); throw new Error("Enter an item description of up to 500 characters.");
            }
            const err = validateQuantity(l.quantity.value);
            if (err) {l.quantity.focus(); throw new Error(err);}
            if (["PIECE","PAIR","SET"].includes(s.defaultUnit) && !/^\d+(?:\.0{1,3})?$/.test(l.quantity.value.trim())) {
                l.quantity.focus(); throw new Error("Pieces, pairs and sets require whole quantities.");
            }
            const item = {serviceId: s.id, description: l.description.value.trim(), quantity: l.quantity.value.trim(), unit: s.defaultUnit, instructions: null};
            if (s.pricingMode !== "FIXED") item.appliedRatePaise = rupeesToPaise(l.rate.value);
            return item;
        });
        const kinds = kind.value === "BOTH" ? ["PICKUP","DELIVERY"] : kind.value === "SHOP" ? [] : [kind.value];
        if (kinds.length && !address.value.trim()) {address.focus(); throw new Error("Enter the pickup or delivery address.");}
        return {customerId: Number(customerChoice.value), dueAt, fulfillmentType: kind.value, notes: notes.value.trim() || null,
            items, fulfillment: kinds.map(k => ({kind: k, address: address.value.trim(), contact: contact.value.trim() || null, plannedAt: null, notes: null}))};
    }

    const create = button("Create Order", async () => {
        if (!reviewed || busy) return;
        if (!uncertain && hasShoes() && Date.parse(reviewed.dueAt) < earliestShoeHandover()) {
            invalidate(); report(new Error("The shoe handover time needs to be at least 48 hours from intake. Review the quote again."));
            return;
        }
        busy = true; create.disabled = true; fields.disabled = true; back.disabled = true;
        create.textContent = "Creating…";
        try {
            const order = await write("/orders", reviewed);
            if (!alive) return;
            dirty = false;
            form.hidden = true; review.hidden = true; message.replaceChildren();
            notice(message, "Order " + order.orderNumber + (DEMO_MODE ? " created in demo mode." : " created."), "success");
            const shelfId = shelf.value;
            if (shelfId) {
                try {
                    let current = await read("/orders/" + order.id);
                    const pack = await write("/orders/" + order.id + "/packages", {
                        packageLabel: current.orderNumber + "-P1",
                        items: current.items.map(i => ({orderItemId: i.id, quantity: i.quantity})),
                        expectedVersion: current.version
                    });
                    current = await read("/orders/" + order.id);
                    await write("/storage/assignments", {packageId: pack.id, locationId: Number(shelfId), expectedVersion: current.version});
                    notice(message, "All items assigned to " + shelf.selectedOptions[0].text + ".", "success");
                } catch (e) {
                    notice(message, "Order created. Storage could not be confirmed. Open the order to check its package and shelf before assigning again.", "warning");
                }
            }
            message.append(button("View / store", () => openCounterOrder(order.id), true), " ",
                link("View Order", "/orders/" + order.id), " ", link("New Order", "/orders/new"));
            showSuccess(DEMO_MODE ? "Demo order created." : "Order created.");
        } catch (e) {
            if (!alive) return;
            message.replaceChildren();
            uncertain = Boolean(e.outcomeUnknown);
            notice(message, uncertain ? "Result unknown. Retry only this same request or check All Orders." : errorMessage(e), "danger");
            if (!uncertain) {fields.disabled = false; back.disabled = false;}
        } finally {
            busy = false; create.disabled = false; create.textContent = uncertain ? "Retry Same Order" : "Create Order";
        }
    }, true);
    const back = button("Back to Edit", () => {if (!uncertain) {invalidate(); due.focus();}});
    review.append(summary, back, create);
    form.addEventListener("input", () => { dirty = true; invalidate(); });
    form.addEventListener("change", () => { dirty = true; invalidate(); });
    function beforeNavigate(event) {
        if (dirty && !window.confirm(uncertain
            ? "The order result is unknown. Check All Orders before creating it again. Leave this screen?"
            : "Leave this screen and discard the unfinished order?")) event.preventDefault();
    }
    function beforeUnload(event) {
        if (dirty) { event.preventDefault(); event.returnValue = ""; }
    }
    document.addEventListener("laundry:before-navigate", beforeNavigate);
    window.addEventListener("beforeunload", beforeUnload);
    form.addEventListener("submit", async e => {
        e.preventDefault();
        if (busy || uncertain) return;
        message.replaceChildren();
        try {
            const draft = buildDraft();
            busy = true; fields.disabled = true; reviewButton.textContent = "Preparing quote…";
            const shoeServices = services.filter(s => isShoeService(s) && lines.some(l => l.service.value === String(s.id)));
            for (const service of shoeServices) {
                const workflow = await read("/services/" + service.id + "/workflow", {}, controller.signal);
                if (!validShoeWorkflow(workflow?.steps || []))
                    throw new Error("Configure the shoe workflow in Services & Rates with washing first and at least 36 hours of air drying.");
            }
            const quote = await write("/orders/quote", draft);
            if (!alive) return;
            reviewed = {...draft, quoteFingerprint: quote.quoteFingerprint, requestKey: crypto.randomUUID()};
            summary.replaceChildren(el("p", "Due: " + formatDateTime(draft.dueAt)));
            quote.items.forEach((i, n) => summary.append(el("p", draft.items[n].description + " · " + i.quantity + " " + i.unit + " · " + formatCurrency(i.ratePaise) + " · " + formatCurrency(i.lineTotalPaise))));
            if (shelf.value) summary.append(el("p", "Storage: " + shelf.selectedOptions[0].text));
            for (const a of quote.adjustments || []) summary.append(el("p", a.description + " · " + formatCurrency(a.amountPaise)));
            summary.append(el("p", "Total " + formatCurrency(quote.totalPaise), "summary-total"));
            review.hidden = false; review.scrollIntoView({block: "start"}); create.focus({preventScroll: true});
        } catch (e) {report(e);} finally {
            busy = false; if (alive) {fields.disabled = false; reviewButton.textContent = "Review Quote";}
        }
    });
    async function init() {
        read("/storage", {}, controller.signal).then(locations => {
            if (!alive) return;
            for (const location of locations.filter(l => l.kind === "CUSTOM" || !l.occupied))
                shelf.add(new Option(location.description, String(location.id)));
        }).catch(() => {
            if (alive) shelfStatus.textContent = "Shelves are unavailable right now. Assign storage from the order screen later.";
        });
        try {
            services = (await listServices({signal: controller.signal})).filter(s => s.active);
            if (!alive) return;
            if (!services.length) {notice(message, "Configure an active service and rate first.", "warning"); return;}
            for (const s of services) {
                shortcuts.append(button("+ " + s.name, () => {
                    dirty = true;
                    const empty = lines.find(l => !l.service.value);
                    const line = empty || addLine();
                    line.service.value = String(s.id);
                    line.service.dispatchEvent(new Event("change", {bubbles: true}));
                    line.quantity.focus();
                }));
            }
            addLine(); await findCustomers();
        } catch (e) {report(e);}
    }
    init();
    return () => {
        alive = false; controller.abort(); clearTimeout(searchTimer);
        document.removeEventListener("laundry:before-navigate", beforeNavigate);
        window.removeEventListener("beforeunload", beforeUnload);
        screen.remove();
    };
}
