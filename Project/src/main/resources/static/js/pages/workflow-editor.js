import { read, write } from "../core/api.js";
import { listServices } from "./services.js";
import { el, heading, card, field, button, link, bindLoad, action, confirmAction, notice } from "../core/ui.js";
import { showSuccess } from "../components/toast.js";
import { DEMO_MODE } from "../core/mode.js";
import { isShoeService, shoeWorkflow, validShoeWorkflow } from "../core/workflow-schedule.js";
const types = ["WASHING","DRY_CLEANING","NATURAL_DRYING","PRESSING","STARCHING","FOLDING","INSPECTION","READY_CHECK"];
export function mountWorkflowEditor(container, params) {
    const screen = heading(container,"Service Workflow","Configure the sequence of processing tasks.",link("Services","/services"));
    if (DEMO_MODE) notice(screen,"Demo workflow changes are temporary.");
    const body = el("div"); screen.append(body);
    const loader = bindLoad(body, async (signal,current) => {
        const [services, workflow] = await Promise.all([listServices({signal}),read("/services/" + params.id + "/workflow",{},signal)]);
        if (!current()) return;
        const service = services.find(s => String(s.id) === String(params.id));
        if (!service) {notice(body,"Service not found.","danger"); return;}
        body.replaceChildren();
        const panel = card(body,service.name + " · Workflow");
        const form = el("form"); panel.append(form);
        const rows = el("div"); form.append(rows);
        const steps = [];
        if (isShoeService(service)) {
            form.append(el("p", "Shoe cleaning needs a two-day turnaround, including 36 hours of air drying after washing.", "form-help"),
                button("Use shoe workflow", () => {
                    steps.splice(0, steps.length, ...shoeWorkflow()); render();
                }));
        }
        function render() {
            rows.replaceChildren();
            steps.forEach((s,index) => {
                const row = el("div",null,"card order-line"); rows.append(row);
                row.append(el("h4","Step " + (index+1)));
                const type = field(row,"Task",{options:types.map(x => [x,x.replaceAll("_"," ")]),value:s.taskType});
                type.addEventListener("change",() => s.taskType = type.value);
                const label = el("label","Required "); const check = el("input"); check.type = "checkbox"; check.checked = s.required;
                label.append(check); row.append(label); check.addEventListener("change",() => s.required = check.checked);
                const duration = field(row,"Duration in minutes (optional)",{type:"number",value:s.durationMinutes ?? ""});
                duration.min = "0"; duration.step = "1"; duration.addEventListener("input",() => s.durationMinutes = duration.value === "" ? null : Number(duration.value));
                row.append(button("Move up",() => {if (index) {[steps[index-1],steps[index]]=[steps[index],steps[index-1]]; render();}}),
                    button("Remove",() => {steps.splice(index,1); render();}));
            });
        }
        for (const s of workflow?.steps || []) steps.push({...s});
        if (!steps.length) steps.push({taskType:"READY_CHECK",required:true,durationMinutes:null});
        render();
        form.append(button("Add Step",() => {steps.push({taskType:"INSPECTION",required:true,durationMinutes:null}); render();}));
        const save = el("button","Publish Workflow","button button-primary"); save.type = "submit"; form.append(save);
        form.addEventListener("submit",e => {
            e.preventDefault();
            action(save,async () => {
                if (!steps.length || !steps.some(s => s.required)) throw new Error("Add at least one required step.");
                if (isShoeService(service) && !validShoeWorkflow(steps))
                    throw new Error("Shoe cleaning requires washing followed by at least 36 hours of natural drying.");
                if (!await confirmAction("Publish workflow","New orders will use this workflow version. Continue?","Publish")) return;
                await write("/services/" + params.id + "/workflow",{steps:steps.map((s,i) => ({
                    sequenceNo:i+1,taskType:s.taskType,required:s.required,durationMinutes:s.durationMinutes ?? null
                }))},"PUT");
                showSuccess("Workflow published.");
            },loader.refresh);
        });
    });
    return loader.cleanup;
}
