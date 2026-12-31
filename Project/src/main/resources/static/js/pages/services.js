import { DEMO_MODE } from "../core/mode.js";
import { createDataTable } from "../components/data-table.js";
import { createFormField } from "../components/form-field.js";
import { createBadge } from "../components/badge.js";
import { confirmDialog } from "../components/dialog.js";
import { showSuccess } from "../components/toast.js";

import { get, post, put, buildQuery } from "../core/http.js";
import { formatCurrency } from "../utils/currency.js";
import { formatDateTime } from "../utils/dates.js";


// Development only. Set false when the backend is ready.


const demoServices = [
    {
        id: 1,
        code: "WASHING",
        name: "Washing",
        nameMr: "धुलाई",
        defaultUnit: "KG",
        pricingMode: "FIXED",
        active: false,
        currentRate: null,
        workflowVersion: null,
        notes: null
    },
    {
        id: 2,
        code: "IRONING",
        name: "Ironing",
        nameMr: "इस्त्री",
        defaultUnit: "PIECE",
        pricingMode: "FIXED",
        active: false,
        currentRate: null,
        workflowVersion: null,
        notes: null
    },
    {
        id: 3,
        code: "DRY_CLEANING",
        name: "Dry Cleaning",
        nameMr: "ड्राय क्लीनिंग",
        defaultUnit: "PIECE",
        pricingMode: "FIXED",
        active: false,
        currentRate: null,
        workflowVersion: null,
        notes: null
    },
    {
        id: 4,
        code: "SHOE_CLEANING",
        name: "Shoe Cleaning",
        nameMr: "शू क्लीनिंग",
        defaultUnit: "PAIR",
        pricingMode: "FIXED",
        active: false,
        currentRate: null,
        workflowVersion: null,
        notes: null
    }
];


// Shared catalogue functions

export async function listServices(options = {}) {

    if (!DEMO_MODE) {
        return get("/services", options);
    }

    return demoServices.map(service => ({ ...service }));
}


export async function saveService(payload, id = null) {

    if (!DEMO_MODE) {
        return id === null
            ? post("/services", payload)
            : put(`/services/${id}`, payload);
    }

    if (demoServices.some(service =>
        service.code === payload.code &&
        service.id !== id
    )) {
        throw new Error("A service with this code already exists.");
    }

    if (id !== null) {

        const service = demoServices.find(item => item.id === id);

        if (!service) {
            throw new Error("Service not found.");
        }

        Object.assign(service, payload);

        return { ...service };
    }

    const service = {
        ...payload,
        id: Math.max(0, ...demoServices.map(item => item.id)) + 1,
        currentRate: null,
        workflowVersion: null
    };

    demoServices.push(service);

    return { ...service };
}


// Services screen

export function mountServices(container) {

    let active = true;
    let services = [];
    let editingId = null;
    let saving = false;
    let uncertain = false;
    let readController = null;

    const screen = document.createElement("section");

    screen.className = "screen services-screen";

    screen.innerHTML = `
        <div class="page-heading">
            <div>
                <h2>Services &amp; Rates</h2>
                <p>Manage the laundry service catalogue.</p>
            </div>

            <button
                type="button"
                id="add-service"
                class="button button-primary"
            >
                + Add Service
            </button>
        </div>

        <p class="dashboard-demo-notice" id="service-demo" hidden>
            Demo mode. Services are temporary and prices are not configured.
        </p>

        <section class="card dashboard-section">
            <div class="form-group">
                <label for="service-search">Search services</label>

                <input
                    type="search"
                    id="service-search"
                    placeholder="Search by service name or code"
                >
            </div>

            <div id="services-table"></div>
        </section>

        <section
            class="card"
            id="service-editor"
            aria-labelledby="service-editor-title"
            hidden
        >
            <div class="card-header">
                <h3 id="service-editor-title">Add Service</h3>
            </div>

            <form id="service-form" novalidate>
                <div id="service-fields"></div>

                <p
                    id="service-error"
                    class="alert alert-danger"
                    role="alert"
                    hidden
                ></p>

                <div class="form-actions">
                    <button
                        type="button"
                        id="cancel-service"
                        class="button button-secondary"
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        id="save-service"
                        class="button button-primary"
                    >
                        Save Service
                    </button>
                </div>
            </form>
        </section>
    `;

    const find = selector => screen.querySelector(selector);

    const addButton = find("#add-service");
    const searchInput = find("#service-search");
    const editor = find("#service-editor");
    const form = find("#service-form");
    const errorBox = find("#service-error");
    const saveButton = find("#save-service");
    const cancelButton = find("#cancel-service");

    find("#service-demo").hidden = !DEMO_MODE;


    // Form fields

    const fields = {

        code: createFormField({
            name: "code",
            label: "Service Code",
            placeholder: "Example: WASHING",
            help: "Use uppercase letters, numbers and underscores.",
            required: true
        }),

        name: createFormField({
            name: "name",
            label: "Service Name",
            placeholder: "Example: Washing",
            required: true
        }),

        nameMr: createFormField({
            name: "nameMr",
            label: "Marathi Name",
            placeholder: "Optional Marathi name"
        }),

        defaultUnit: createFormField({
            name: "defaultUnit",
            label: "Billing Unit",
            type: "select",
            required: true,
            value: "PIECE",

            options: [
                { value: "KG", label: "Kilogram" },
                { value: "PIECE", label: "Piece" },
                { value: "PAIR", label: "Pair" },
                { value: "SET", label: "Set" },
                { value: "CUSTOM", label: "Custom" }
            ]
        }),

        pricingMode: createFormField({
            name: "pricingMode",
            label: "Pricing Mode",
            type: "select",
            required: true,
            value: "FIXED",

            options: [
                { value: "FIXED", label: "Fixed rate" },
                { value: "STARTING", label: "Starting rate" },
                { value: "MANUAL", label: "Manual pricing" }
            ]
        }),

        active: createFormField({
            name: "active",
            label: "Service Status",
            type: "select",
            value: "false",

            options: [
                { value: "false", label: "Inactive" },
                { value: "true", label: "Active" }
            ]
        }),

        notes: createFormField({
            name: "notes",
            label: "Notes",
            type: "textarea",
            placeholder: "Optional service notes"
        })

    };

    for (const field of Object.values(fields)) {
        find("#service-fields").append(field.element);
    }


    // Services table

    const table = createDataTable({

        caption: "Laundry services",

        columns: [

            {
                key: "code",
                label: "Code"
            },

            {
                key: "name",
                label: "Service"
            },

            {
                key: "defaultUnit",
                label: "Unit"
            },

            {
                key: "currentRate",
                label: "Current Rate",
                numeric: true,

                render: row =>
                    row.currentRate
                        ? formatCurrency(row.currentRate.ratePaise)
                        : "Not configured"
            },

            {
                label: "Effective From",

                render: row =>
                    row.currentRate
                        ? formatDateTime(row.currentRate.effectiveFrom)
                        : "—"
            },

            {
                label: "Status",

                render: row => createBadge(
                    row.active ? "AVAILABLE" : "UNKNOWN",
                    {
                        label: row.active ? "Active" : "Inactive",
                        tone: row.active ? "success" : "neutral"
                    }
                )
            },
            {
    label: "Rates",

    render(row) {

        const link = document.createElement("a");

        const path = `/services/${row.id}/rates`;

        link.href = path;
        link.dataset.route = path;

        link.className =
            "button button-secondary button-small";

        link.textContent = "Manage Rates";

        return link;
    }
},

            {
                label: "Workflow",
                render(row) {
                    const a = document.createElement("a");
                    a.href = "/services/" + row.id + "/workflow";
                    a.dataset.route = a.getAttribute("href");
                    a.className = "button button-secondary button-small";
                    a.textContent = "Edit Workflow";
                    return a;
                }
            },
            {
                label: "Action",

                render(row) {

                    const button = document.createElement("button");

                    button.type = "button";
                    button.className =
                        "button button-secondary button-small";

                    button.textContent = "Edit";
                    button.setAttribute(
                        "aria-label",
                        `Edit ${row.name}`
                    );

                    button.addEventListener("click", () => {
                        openEditor(row);
                    });

                    return button;
                }
            }

        ],

        emptyMessage: "Add a service or change your search.",

        onRetry() {
            loadServices();
        }

    });

    find("#services-table").append(table.element);


    // Search and loading

    function renderServices() {

        const query = searchInput.value.trim().toLowerCase();

        const filtered = services.filter(service =>
            [service.name, service.nameMr, service.code]
                .some(value =>
                    String(value ?? "")
                        .toLowerCase()
                        .includes(query)
                )
        );

        table.setRows(filtered);
    }

    async function loadServices() {

        readController?.abort();
        readController = new AbortController();

        const controller = readController;

        table.setState({
            loading: true,
            error: ""
        });

        try {

            const result = await listServices({
                signal: controller.signal
            });

            if (!active || controller.signal.aborted) {
                return;
            }

            services = result;

            renderServices();

        } catch (error) {

            if (!active || controller.signal.aborted) {
                return;
            }

            table.setError(
                error.message || "Could not load services."
            );
        }
    }

    searchInput.addEventListener("input", renderServices);


    // Open editor

    function openEditor(service = null) {

        if (saving || !editor.hidden) {
            return;
        }

        editingId = service?.id ?? null;
        uncertain = false;

        find("#service-editor-title").textContent =
            service ? "Edit Service" : "Add Service";

        const values = {
            code: service?.code ?? "",
            name: service?.name ?? "",
            nameMr: service?.nameMr ?? "",
            defaultUnit: service?.defaultUnit ?? "PIECE",
            pricingMode: service?.pricingMode ?? "FIXED",
            active: String(service?.active ?? false),
            notes: service?.notes ?? ""
        };

        for (const [key, field] of Object.entries(fields)) {
            field.setValue(values[key]);
        }

        errorBox.hidden = true;
        saveButton.disabled = false;
        addButton.disabled = true;
        editor.hidden = false;

        fields.code.focus();

        editor.scrollIntoView({
            block: "nearest"
        });
    }

    addButton.addEventListener("click", () => {
        openEditor();
    });


    // Close editor

    function closeEditor() {

        editor.hidden = true;
        addButton.disabled = false;
        editingId = null;
        errorBox.hidden = true;

        addButton.focus();
    }

    function hasChanges() {

        const original = services.find(
            service => service.id === editingId
        );

        const defaults = {
            code: "",
            name: "",
            nameMr: "",
            defaultUnit: "PIECE",
            pricingMode: "FIXED",
            active: false,
            notes: ""
        };

        const baseline = original ?? defaults;

        return Object.entries(fields).some(([key, field]) =>
            field.getValue().trim() !==
            String(baseline[key] ?? "").trim()
        );
    }

    cancelButton.addEventListener("click", async () => {

        if (saving) {
            return;
        }

        if (hasChanges()) {

            const confirmed = await confirmDialog({
                title: "Discard service changes?",
                message: "Your unsaved service details will be cleared.",
                confirmText: "Discard Changes",
                cancelText: "Keep Editing",
                danger: true
            });

            if (!confirmed || !active) {
                return;
            }
        }

        closeEditor();
    });


    // Validation

    function validateForm() {

        const code = fields.code.getValue().trim();
        const name = fields.name.getValue().trim();

        const errors = {};

        if (!/^[A-Z0-9_]{1,40}$/.test(code)) {
            errors.code =
                "Enter 1–40 uppercase letters, numbers or underscores.";
        }

        if (!name) {
            errors.name = "Enter a service name.";
        } else if (name.length > 120) {
            errors.name = "Service name must be 120 characters or fewer.";
        }

        let firstInvalid = null;

        for (const [key, field] of Object.entries(fields)) {

            field.setError(errors[key] || "");

            if (errors[key] && !firstInvalid) {
                firstInvalid = field;
            }
        }

        if (firstInvalid) {
            firstInvalid.focus();
            return false;
        }

        return true;
    }


    // Prepare API payload

    function getPayload() {

        const optional = value => value.trim() || null;

        return {
            code: fields.code.getValue().trim(),
            name: fields.name.getValue().trim(),
            nameMr: optional(fields.nameMr.getValue()),
            defaultUnit: fields.defaultUnit.getValue(),
            pricingMode: fields.pricingMode.getValue(),
            active: fields.active.getValue() === "true",
            notes: optional(fields.notes.getValue())
        };
    }


    // Save service

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (saving || uncertain || !validateForm()) {
            return;
        }

        const payload = getPayload();

        saving = true;
        errorBox.hidden = true;
        saveButton.disabled = true;
        cancelButton.disabled = true;
        saveButton.textContent = "Saving…";

        Object.values(fields).forEach(field => {
            field.setDisabled(true);
        });

        try {

            await saveService(payload, editingId);

            if (!active) {
                return;
            }

            closeEditor();

            showSuccess(
                DEMO_MODE
                    ? "Demo service saved."
                    : "Service saved successfully."
            );

            await loadServices();

        } catch (error) {

            if (!active) {
                return;
            }

            if (error.outcomeUnknown) {

                uncertain = true;

                errorBox.textContent =
                    "The save result is unknown. Review the service list " +
                    "before attempting another save.";

            } else {

                errorBox.textContent =
                    error.message || "Could not save the service.";

                for (const [key, message] of Object.entries(
                    error.fieldErrors || {}
                )) {
                    fields[key]?.setError(message);
                }
            }

            errorBox.hidden = false;

        } finally {

            saving = false;

            if (active) {

                saveButton.disabled = uncertain;
                cancelButton.disabled = false;
                saveButton.textContent = "Save Service";

                Object.values(fields).forEach(field => {
                    field.setDisabled(false);
                });
            }
        }
    });


    // Mount screen

    container.append(screen);
    loadServices();


    // Cleanup

    return function cleanup() {

        active = false;
        readController?.abort();

        table.destroy();

        Object.values(fields).forEach(field => {
            field.destroy();
        });

        screen.remove();
    };
}
/* =========================
   Service Rate Data
========================= */

const demoRates = new Map();

export async function listServiceRates(
    id,
    { page = 0, size = 25, signal } = {}
) {

    if (!DEMO_MODE) {
        const query = buildQuery({ page, size });

        return get(
            `/services/${id}/rates${query}`,
            { signal }
        );
    }

    const rates = [...(demoRates.get(String(id)) ?? [])];

    rates.sort(
        (a, b) =>
            Date.parse(b.effectiveFrom) -
            Date.parse(a.effectiveFrom)
    );

    return {
        items: rates.slice(
            page * size,
            (page + 1) * size
        ),
        page,
        size,
        totalElements: rates.length
    };
}


export async function addServiceRate(id, payload) {

    if (!DEMO_MODE) {
        return post(`/services/${id}/rates`, payload);
    }

    const service = demoServices.find(
        item => String(item.id) === String(id)
    );

    if (!service) {
        throw new Error("Service not found.");
    }

    const key = String(id);

    const rates = (demoRates.get(key) ?? [])
        .map(rate => ({ ...rate }));

    const start = Date.parse(payload.effectiveFrom);

    const end = payload.effectiveTo
        ? Date.parse(payload.effectiveTo)
        : Infinity;

    if (
        !Number.isFinite(start) ||
        !(end > start) ||
        !Number.isSafeInteger(payload.ratePaise) ||
        payload.ratePaise < 0
    ) {
        throw new Error("Enter a valid rate and effective period.");
    }

    // A later rate may close the preceding open interval.
    const previous = rates
        .filter(rate =>
            Date.parse(rate.effectiveFrom) < start
        )
        .sort((a, b) =>
            Date.parse(b.effectiveFrom) -
            Date.parse(a.effectiveFrom)
        )[0];

    if (previous && !previous.effectiveTo) {
        previous.effectiveTo = payload.effectiveFrom;
    }

    // Start is inclusive. End is exclusive.
    const overlaps = rates.some(rate => {
        const existingStart = Date.parse(rate.effectiveFrom);

        const existingEnd = rate.effectiveTo
            ? Date.parse(rate.effectiveTo)
            : Infinity;

        return start < existingEnd && end > existingStart;
    });

    if (overlaps) {
        throw new Error(
            "This period overlaps an existing rate."
        );
    }

    const rate = {
        ...payload,
        id: Math.max(0, ...rates.map(item => item.id)) + 1
    };

    rates.push(rate);

    demoRates.set(key, rates);

    const now = Date.now();

    service.currentRate = rates.find(item =>
        Date.parse(item.effectiveFrom) <= now &&
        (
            !item.effectiveTo ||
            now < Date.parse(item.effectiveTo)
        )
    ) ?? null;

    return { ...rate };
}