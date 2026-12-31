export const SHOE_TURNAROUND_MINUTES = 48 * 60;
export const SHOE_AIR_DRY_MINUTES = 36 * 60;
const MINUTE = 60000;

export function isShoeService(service) {
    const code = String(service?.code || "").toUpperCase();
    const name = String(service?.name || "").trim().toLowerCase();
    return ["SHOE_CLEANING", "SHOE_WASHING"].includes(code) ||
        ["shoe cleaning", "shoe washing"].includes(name);
}

export function shoeWorkflow() {
    return [
        {taskType: "WASHING", required: true, durationMinutes: null},
        {taskType: "NATURAL_DRYING", required: true, durationMinutes: SHOE_AIR_DRY_MINUTES},
        {taskType: "READY_CHECK", required: true, durationMinutes: null}
    ];
}

export function validShoeWorkflow(steps) {
    const clean = steps.findIndex(s => s.taskType === "WASHING" && s.required);
    const dry = steps.findIndex(s => s.taskType === "NATURAL_DRYING" && s.required);
    const ready = steps.findIndex(s => s.taskType === "READY_CHECK" && s.required);
    return clean === 0 && dry > clean && Number(steps[dry].durationMinutes) >= SHOE_AIR_DRY_MINUTES &&
        (ready < 0 || ready > dry);
}

export function taskDurationMinutes(task) {
    let minutes = Number(task.durationMinutes) || 0;
    if (!minutes && task.taskType === "NATURAL_DRYING") {
        const planned = Date.parse(task.plannedStart || "");
        const due = Date.parse(task.dueAt || "");
        if (Number.isFinite(planned) && Number.isFinite(due)) minutes = Math.max(0, (due - planned) / MINUTE);
    }
    return minutes > 0 ? minutes : null;
}

export function taskAvailableAt(task) {
    const started = Date.parse(task.startedAt || "");
    const minutes = taskDurationMinutes(task);
    return Number.isFinite(started) && minutes ? started + minutes * MINUTE : null;
}

export function earliestShoeHandover(now = Date.now()) {
    return now + SHOE_TURNAROUND_MINUTES * MINUTE;
}

// Plan backwards from handover. Shoe cleaning gets the full two-day window,
// with the final 36 hours reserved for air drying.
export function planWorkflow(steps, dueAt, shoe = false) {
    const end = Date.parse(dueAt);
    if (!Number.isFinite(end)) throw new Error("Enter a valid handover time.");
    let cursor = end;
    const planned = steps.map(s => ({...s}));
    for (let i = planned.length - 1; i >= 0; i--) {
        const step = planned[i];
        const duration = Math.max(0, Number(step.durationMinutes) || 0) * MINUTE;
        step.dueAt = new Date(cursor).toISOString();
        step.plannedStart = duration ? new Date(cursor - duration).toISOString() : null;
        cursor -= duration;
    }
    if (shoe) {
        const clean = planned.find(s => s.taskType === "WASHING");
        if (clean) clean.plannedStart = new Date(Math.min(end - SHOE_TURNAROUND_MINUTES * MINUTE,
            Date.parse(clean.plannedStart || clean.dueAt))).toISOString();
    }
    return planned;
}
