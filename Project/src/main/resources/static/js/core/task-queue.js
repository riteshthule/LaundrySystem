import { read } from "./api.js";

// Pending tasks with a planned start need attention by that time. Running
// tasks are ordered by their due time. Sort before taking a page.
export function taskPriorityTime(task) {
    return task.status === "PENDING" && Number.isFinite(Date.parse(task.plannedStart || ""))
        ? task.plannedStart : task.dueAt;
}

export function compareTaskDue(a, b) {
    const due = value => {
        const time = value ? Date.parse(value) : NaN;
        return Number.isFinite(time) ? time : Infinity;
    };
    const aDue = due(taskPriorityTime(a)), bDue = due(taskPriorityTime(b));
    if (aDue !== bDue) return aDue < bDue ? -1 : 1;
    if (a.status !== b.status) return a.status === "IN_PROGRESS" ? -1 : b.status === "IN_PROGRESS" ? 1 : 0;
    return (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0) || Number(a.id) - Number(b.id);
}

export async function loadTaskQueue(filters = {}, signal, readPage = read) {
    const statuses = filters.status ? [filters.status] : ["PENDING", "IN_PROGRESS"];
    const batches = await Promise.all(statuses.map(async status => {
        const tasks = [];
        for (let page = 0; ; page++) {
            const data = await readPage("/tasks", {status, taskType: filters.taskType,
                dueBefore: filters.dueBefore, page, size: 100}, signal);
            tasks.push(...data.items);
            if (!data.items.length || (page + 1) * 100 >= data.totalElements) break;
        }
        return tasks;
    }));
    const unique = new Map(batches.flat().map(task => [String(task.id), task]));
    const tasks = [...unique.values()].sort(compareTaskDue);
    const size = Math.max(1, Number(filters.size) || 25);
    const page = Math.min(Math.max(0, Number(filters.page) || 0), Math.max(0, Math.ceil(tasks.length / size) - 1));
    return {items: tasks.slice(page * size, (page + 1) * size), page, size, totalElements: tasks.length};
}
