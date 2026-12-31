import { confirmDialog } from "../components/dialog.js";
import { showError } from "../components/toast.js";

export function el(tag, text = "", className = "") {
    const node = document.createElement(tag);
    if (text !== null) node.textContent = String(text);
    if (className) node.className = className;
    return node;
}
export function link(text, path, primary = false) {
    const a = el("a", text, "button " + (primary ? "button-primary" : "button-secondary"));
    a.href = path;
    a.dataset.route = path;
    return a;
}
export function button(text, action, primary = false) {
    const b = el("button", text, "button " + (primary ? "button-primary" : "button-secondary"));
    b.type = "button";
    b.addEventListener("click", action);
    return b;
}
export function heading(container, title, description, action) {
    const screen = el("section", null, "screen");
    const head = el("div", null, "page-heading");
    const text = el("div", null);
    text.append(el("h2", title), el("p", description));
    head.append(text);
    if (action) head.append(action);
    screen.append(head);
    container.append(screen);
    return screen;
}
export function card(parent, title) {
    const c = el("section", null, "card dashboard-section");
    if (title) c.append(el("h3", title, "card-title"));
    parent.append(c);
    return c;
}
export function notice(parent, message, kind = "info") {
    const n = el("p", message, "alert alert-" + kind);
    n.setAttribute("role", kind === "danger" ? "alert" : "status");
    parent.append(n);
    return n;
}
export function selectField(parent, label, values, initial = "") {
    const wrap = el("div", null, "form-group");
    const l = el("label", label);
    const select = el("select");
    for (const v of values) {
        const pair = Array.isArray(v) ? v : [v, v];
        select.add(new Option(pair[1], pair[0]));
    }
    select.value = String(initial);
    l.append(select);
    wrap.append(l);
    parent.append(wrap);
    return select;
}
// Native controls retain their values when validation or a request fails.
export function field(parent, label, {value = "", type = "text", required = false, options, help = ""} = {}) {
    if (options) return selectField(parent, label, options, value);
    const wrap = el("div", null, "form-group");
    const l = el("label", label + (required ? " *" : ""));
    const input = el(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type;
    input.value = value ?? "";
    input.required = required;
    l.append(input);
    wrap.append(l);
    if (help) wrap.append(el("p", help, "form-help"));
    parent.append(wrap);
    return input;
}
export async function confirmAction(title, message, confirmText = "Confirm") {
    return confirmDialog({title, message, confirmText, cancelText: "Cancel"});
}
export function errorMessage(error) {
    return error?.outcomeUnknown
        ? "The result is unknown. Refresh and check the current record before trying again."
        : error?.message || "The local application could not complete the request.";
}
export async function action(button, fn, refresh) {
    if (button.disabled) return;
    button.disabled = true;
    try {
        await fn();
        if (refresh) await refresh();
    } catch (e) {
        showError(errorMessage(e));
        if (e?.status === 409 && refresh) await refresh();
    } finally {
        button.disabled = false;
    }
}
export function facts(parent, entries) {
    const grid = el("div", null, "detail-grid");
    for (const [label, value] of entries) {
        const item = el("div");
        item.append(el("p", label, "detail-label"), el("p", value ?? "—", "detail-value"));
        grid.append(item);
    }
    parent.append(grid);
}
export function bindLoad(screen, loader) {
    let generation = 0;
    let alive = true;
    const controller = new AbortController();
    async function refresh() {
        const ticket = ++generation;
        try { await loader(controller.signal, () => alive && ticket === generation); }
        catch (e) {
            if (!alive || ticket !== generation) return;
            const box = notice(screen, errorMessage(e), "danger");
            box.append(" ", button("Retry", () => { box.remove(); refresh(); }));
        }
    }
    refresh();
    return {refresh, cleanup() { alive = false; controller.abort(); screen.remove(); }};
}
