import { el, field, button } from "../core/ui.js";

// Each form has its own native dialog and returns null when cancelled.
export function inputDialog(title, definitions, description = "") {
    return new Promise(resolve => {
        const previous = document.activeElement;
        const dialog = el("dialog", null, "app-dialog");
        const heading = el("h2", title);
        heading.id = "input-dialog-title";
        dialog.setAttribute("aria-labelledby", heading.id);
        const form = el("form");
        dialog.append(heading);
        if (description) dialog.append(el("p", description, "text-secondary"));
        dialog.append(form);
        const inputs = {};
        for (const d of definitions) inputs[d.name] = field(form, d.label, d);
        const actions = el("div", null, "form-actions");
        let result = null;
        actions.append(button("Cancel", () => dialog.close()));
        const submit = el("button", "Continue", "button button-primary");
        submit.type = "submit";
        actions.append(submit); form.append(actions);
        form.addEventListener("submit", e => {
            e.preventDefault();
            result = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value.trim()]));
            dialog.close();
        });
        dialog.addEventListener("close", () => {
            dialog.remove();
            if (previous?.isConnected) previous.focus();
            resolve(result);
        }, {once: true});
        document.body.append(dialog); dialog.showModal();
    });
}
