import { read, write, download } from "../core/api.js";
import { DEMO_MODE } from "../core/mode.js";
import { el, heading, card, field, button, link, notice, bindLoad, action, confirmAction, facts, errorMessage } from "../core/ui.js";
import { createDataTable } from "../components/data-table.js";
import { createBadge } from "../components/badge.js";
import { inputDialog } from "../components/input-dialog.js";
import { formatDateTime, getToday, toApiDateTime } from "../utils/dates.js";
import { formatCurrency } from "../utils/currency.js";
import { showSuccess } from "../components/toast.js";

export function mountStorage(container) {
    const screen = heading(container, "Storage", "Find occupied slots and manage package locations.", link("All Orders", "/orders"));
    const filters = card(screen, "Find a location");
    const q = field(filters, "Location or slot", {type:"search"});
    filters.append(button("Search", () => loader.refresh(), true), button("Clear", () => {q.value = ""; loader.refresh();}));
    const results = card(screen, "Storage locations");
    const table = createDataTable({caption:"Storage locations", columns:[
        {label:"Location",render:r => r.code || r.description},
        {key:"description",label:"Description"}, {key:"kind",label:"Kind"},
        {label:"Status",render:r => createBadge(r.occupied ? "OCCUPIED" : "AVAILABLE")},
        {label:"Packages",render:r => (r.activeAssignments || []).map(a => "Package " + a.packageId).join(", ") || "—"}
    ]});
    results.append(table.element);
    const loader = bindLoad(results, async (signal,current) => {
        table.setLoading(true);
        try {const data = await read("/storage",{q:q.value.trim()},signal); if (current()) table.setRows(data);}
        catch(e) {if (current()) table.setError(e.message);}
    });
    results.append(button("Add Custom Location", e => action(e.currentTarget, async () => {
        const v = await inputDialog("Add custom location", [{name:"description",label:"Location description",required:true}]);
        if (v?.description) await write("/storage/locations", v);
    }, loader.refresh)));
    screen.append(el("p", "Assign, move or release a package from its order details.", "text-secondary"));
    return loader.cleanup;
}

export function mountFulfillment(container) {
    const screen = heading(container, "Pickup / Delivery", "Review and update fulfillment jobs.");
    const filters = card(screen, "Filters");
    const form = el("form", null, "filter-bar"); filters.append(form);
    const kind = field(form, "Kind", {options:[["","All"],["PICKUP","Pickup"],["DELIVERY","Delivery"]]});
    const status = field(form, "Status", {options:[["","All"],["PENDING","Pending"],["IN_PROGRESS","In progress"],["COMPLETED","Completed"],["CANCELLED","Cancelled"]]});
    const from = field(form, "From", {type:"date"});
    const to = field(form, "To (exclusive)", {type:"date"});
    const submit = el("button","Apply","button button-primary"); submit.type = "submit"; form.append(submit);
    const results = card(screen, "Jobs");
    const table = createDataTable({caption:"Fulfillment jobs", columns:[
        {label:"Order",render:r => link(r.orderNumber,"/orders/" + r.orderId)},
        {key:"kind",label:"Kind"}, {key:"address",label:"Address"}, {key:"contact",label:"Contact"},
        {label:"Planned",render:r => formatDateTime(r.plannedAt)},
        {label:"Status",render:r => createBadge(r.status)},
        {label:"Action",render:r => {
            const box = el("div", null, "table-actions");
            if (["PENDING","IN_PROGRESS"].includes(r.status)) box.append(button(r.status === "PENDING" ? "Start" : "Complete", e => action(e.currentTarget, async () => {
                const next = r.status === "PENDING" ? "IN_PROGRESS" : "COMPLETED";
                if (await confirmAction("Update job", "Mark this job " + next.replaceAll("_"," ").toLowerCase() + "?", "Update"))
                    await write("/fulfillment/" + r.id + "/transition", {status:next,expectedVersion:r.expectedVersion,
                        completedAt:next === "COMPLETED" ? new Date().toISOString() : null});
            }, loader.refresh)));
            return box;
        }}
    ]});
    results.append(table.element);
    let filtersApplied = {};
    const loader = bindLoad(results, async (signal,current) => {
        table.setLoading(true);
        try {const data = await read("/fulfillment", filtersApplied, signal); if (current()) table.setRows(data);}
        catch(e) {if (current()) table.setError(e.message);}
    });
    form.addEventListener("submit", e => {
        e.preventDefault();
        if (from.value && to.value && from.value >= to.value) {to.setCustomValidity("End must be after start."); to.reportValidity(); return;}
        filtersApplied = {kind:kind.value,status:status.value,
            from:from.value ? toApiDateTime(from.value + "T00:00") : "", to:to.value ? toApiDateTime(to.value + "T00:00") : ""};
        loader.refresh();
    });
    to.addEventListener("input", () => to.setCustomValidity(""));
    return loader.cleanup;
}
function addDays(date, n) {
    const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0,10);
}
export function mountReports(container) {
    const screen = heading(container, "Reports", "Review billed sales, collections and outstanding balances.");
    const panel = card(screen, "Report filters");
    const form = el("form", null, "filter-bar"); panel.append(form);
    const today = getToday();
    const preset = field(form, "Period", {options:[["DAY","Day"],["WEEK","Week"],["MONTH","Month"],["YEAR","Year"],["CUSTOM","Custom"]],value:"DAY"});
    const from = field(form, "From", {type:"date",value:today,required:true});
    const to = field(form, "To (exclusive)", {type:"date",value:addDays(today,1),required:true});
    const group = field(form, "Group by", {options:["DAY","WEEK","MONTH","YEAR","SERVICE","CUSTOMER"],value:"DAY"});
    const apply = el("button","Apply","button button-primary"); apply.type = "submit"; form.append(apply);
    preset.addEventListener("change", () => {
        if (preset.value === "CUSTOM") return;
        let start = today, end = addDays(today,1);
        if (preset.value === "WEEK") {const day = new Date(today + "T00:00:00Z").getUTCDay(); start = addDays(today,-((day + 6)%7)); end = addDays(start,7);}
        if (preset.value === "MONTH") {start = today.slice(0,7) + "-01"; const d = new Date(start + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth()+1); end = d.toISOString().slice(0,10);}
        if (preset.value === "YEAR") {start = today.slice(0,4) + "-01-01"; end = (Number(today.slice(0,4))+1) + "-01-01";}
        from.value = start; to.value = end;
    });
    for (const input of [from,to]) input.addEventListener("change", () => {preset.value = "CUSTOM"; to.setCustomValidity("");});
    const results = card(screen, "Report results");
    let applied = {from:from.value,to:to.value,groupBy:group.value};
    const summary = el("div"); results.append(summary);
    const table = createDataTable({caption:"Report rows", columns:[
        {key:"key",label:"Group"}, {key:"orderCount",label:"Orders",numeric:true},
        ...[["billedPaise","Billed"],["collectedPaise","Collected"],["outstandingAsOfPaise","Outstanding"]].map(([key,label]) =>
            ({label,numeric:true,render:r => formatCurrency(r[key])}))
    ]});
    results.append(table.element);
    const exportButton = button("Export CSV", async () => {
        if (!DEMO_MODE) {const a = el("a"); a.href = download("/reports/export.csv",applied); a.download = "clean-laundry-report.csv"; a.click(); return;}
        try {
            const report = await read("/reports", applied);
            const keys = ["key","orderCount","billedPaise","collectedPaise","outstandingAsOfPaise"];
            const quote = v => '"' + String(v ?? "").replaceAll('"','""') + '"';
            const csv = [keys.join(","), ...report.rows.map(r => keys.map(k => quote(r[k])).join(","))].join("\n");
            const url = URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
            const a = el("a"); a.href = url; a.download = "demo-report.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
        } catch(e) {notice(summary,errorMessage(e),"danger");}
    });
    results.append(exportButton);
    const loader = bindLoad(results, async (signal,current) => {
        table.setLoading(true); exportButton.disabled = true;
        try {
            const r = await read("/reports",applied,signal);
            if (!current()) return;
            summary.replaceChildren(el("p", applied.from + " to " + applied.to + " (exclusive)", "text-secondary"));
            facts(summary, [["Orders",r.orderCount],["Billed",formatCurrency(r.billedPaise)],["Collected",formatCurrency(r.collectedPaise)],["Outstanding",formatCurrency(r.outstandingAsOfPaise)]]);
            table.setRows(r.rows); exportButton.disabled = false;
        } catch(e) {if (current()) table.setError(e.message);}
    });
    form.addEventListener("submit", e => {
        e.preventDefault();
        if (!from.value || !to.value || from.value >= to.value) {to.setCustomValidity("End must be after start."); to.reportValidity(); return;}
        applied = {from:from.value,to:to.value,groupBy:group.value}; loader.refresh();
    });
    return loader.cleanup;
}

export function mountSettings(container) {
    const screen = heading(container, "Settings", "Review shop details and application preferences.", link("Backup / Restore","/settings/backup"));
    if (DEMO_MODE) notice(screen,"Demo settings are kept in memory for this session.");
    const body = el("div"); screen.append(body);
    const loader = bindLoad(body, async (signal,current) => {
        const s = await read("/settings",{},signal); if (!current()) return;
        body.replaceChildren();
        const panel = card(body,"Shop settings");
        const form = el("form"); panel.append(form);
        const name = field(form,"Business name",{value:s.business.name,required:true});
        const address = field(form,"Address",{value:s.business.address,type:"textarea"});
        const phone = field(form,"Phone",{value:s.business.phone,type:"tel"});
        const tax = field(form,"Tax details",{value:s.business.taxDetails});
        const footer = field(form,"Bill footer",{value:s.business.footer});
        const due = field(form,"Due soon threshold (minutes)",{value:s.workflow.dueSoonMinutes,type:"number",required:true});
        due.min = "0"; due.step = "1";
        panel.append(el("p","Time zone: " + s.locale.timeZone + " · Currency: " + s.locale.currency,"text-secondary"));
        panel.append(el("p","Numbering: " + s.numbering.customerFormat + " / " + s.numbering.orderFormat + " / " + s.numbering.billFormat,"text-secondary"));
        const save = el("button","Save Settings","button button-primary"); save.type = "submit"; form.append(save);
        form.addEventListener("submit", e => {
            e.preventDefault();
            action(save, async () => {
                const minutes = Number(due.value);
                if (!name.value.trim() || !Number.isSafeInteger(minutes) || minutes < 0) throw new Error("Check the business name and threshold.");
                await write("/settings",{...s,business:{name:name.value.trim(),address:address.value || null,phone:phone.value || null,
                    taxDetails:tax.value || null,footer:footer.value || null},workflow:{...s.workflow,dueSoonMinutes:minutes}},"PUT");
                showSuccess("Settings saved.");
            },loader.refresh);
        });
    });
    return loader.cleanup;
}

export function mountBackups(container) {
    const screen = heading(container,"Backup / Restore","Manage local application snapshots.",link("Settings","/settings"));
    if (DEMO_MODE) notice(screen,"Demo mode uses memory only. No files are backed up or restored.");
    const prefs = card(screen,"Backup preferences");
    const runs = card(screen,"Backup history");
    const table = createDataTable({caption:"Backup runs",columns:[
        {key:"kind",label:"Kind"},{label:"Started",render:r => formatDateTime(r.startedAt)},
        {key:"destination",label:"Destination"},{label:"Result",render:r => createBadge(r.result === "SUCCESS" ? "COMPLETED" : r.result)},
        {key:"message",label:"Message"}, {label:"Action",render:r => r.kind === "BACKUP" && r.result === "SUCCESS"
            ? button("Restore", e => action(e.currentTarget, async () => {
                if (await confirmAction("Restore backup","This replaces current local records. The application may restart. Continue?","Restore Backup"))
                    await write("/backups/restore",{backupId:r.id,confirmed:true});
            },loader.refresh)) : "—"}
    ]});
    runs.append(table.element);
    const loader = bindLoad(screen, async (signal,current) => {
        const [s,b] = await Promise.all([read("/settings",{},signal),read("/backups",{},signal)]);
        if (!current()) return;
        prefs.replaceChildren(el("h3","Backup preferences"));
        const form = el("form"); prefs.append(form);
        const destination = field(form,"Destination",{value:s.backup.destination,required:true});
        const schedule = field(form,"Schedule",{options:["OFF","DAILY"],value:s.backup.schedule});
        const time = field(form,"Local time",{type:"time",value:s.backup.localTime});
        const retention = field(form,"Retention count",{type:"number",value:s.backup.retentionCount,required:true});
        retention.min = "1"; retention.step = "1";
        const save = el("button","Save Preferences","button button-primary"); save.type = "submit"; form.append(save);
        form.addEventListener("submit",e => {
            e.preventDefault();
            action(save, async () => {
                if (schedule.value === "DAILY" && !time.value) throw new Error("Choose a local backup time.");
                await write("/settings",{...s,backup:{destination:destination.value.trim(),schedule:schedule.value,
                    localTime:time.value || null,retentionCount:Number(retention.value)}},"PUT");
                showSuccess("Backup preferences saved.");
            },loader.refresh);
        });
        table.setRows(b);
    });
    runs.prepend(button("Run Backup",e => action(e.currentTarget,() => write("/backups"),loader.refresh),true));
    return loader.cleanup;
}
