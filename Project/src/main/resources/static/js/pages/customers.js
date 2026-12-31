import { DEMO_MODE } from "../core/mode.js";
import { createDataTable } from "../components/data-table.js";
import { createPagination } from "../components/pagination.js";
import { createFormField } from "../components/form-field.js";
import { confirmDialog } from "../components/dialog.js";
import { showSuccess } from "../components/toast.js";

import {
    get,
    post,
    put,
    buildQuery
} from "../core/http.js";

import {
    validateName,
    validateLength
} from "../utils/validation.js";


/* =========================
   1. Development Mode
========================= */

// Change to false when Spring Boot is ready.


// Temporary sample records. Reset when the page reloads.
const demoCustomers = [
    {
        id: 1,
        customerCode: "DEMO-001",
        name: "Amit Patil",
        mobile: "9876543210",
        address: null,
        notes: null
    },
    {
        id: 2,
        customerCode: "DEMO-002",
        name: "Neha Joshi",
        mobile: "9876501234",
        address: null,
        notes: null
    },
    {
        id: 3,
        customerCode: "DEMO-003",
        name: "Rahul Sharma",
        mobile: null,
        address: null,
        notes: null
    }
];


/* =========================
   2. Customer Data
========================= */

export async function fetchCustomers({ q, page, size, signal }) {
    if (!DEMO_MODE) {
        return get(
            `/customers${buildQuery({ q, page, size })}`,
            { signal }
        );
    }

    const search = q.toLowerCase();

    const filtered = demoCustomers.filter(customer =>
        [
            customer.name,
            customer.mobile,
            customer.customerCode
        ].some(value =>
            String(value ?? "").toLowerCase().includes(search)
        )
    );

    return {
        items: filtered.slice(page * size, (page + 1) * size),
        page,
        size,
        totalElements: filtered.length
    };
}


export async function saveCustomer(payload) {
    if (!DEMO_MODE) {
        return post("/customers", payload);
    }

    const id = demoCustomers.length + 1;

    const customer = {
        ...payload,
        id,
        customerCode: `DEMO-${String(id).padStart(3, "0")}`
    };

    demoCustomers.push(customer);

    return customer;
}


/* =========================
   3. Customers Screen
========================= */

export function mountCustomers(container) {
    let active = true;
    let saving = false;
    let uncertain = false;
    let currentRead = null;

    let filters = {
        q: "",
        page: 0,
        size: 25
    };

    const screen = document.createElement("section");
    screen.className = "screen customers-screen";

    screen.innerHTML = `
        <div class="page-heading">
            <div>
                <h2>Customers</h2>
                <p>Find customers and manage their contact details.</p>
            </div>

            <button
                type="button"
                class="button button-primary"
                id="add-customer"
            >
                + Add Customer
            </button>
        </div>

        <p class="dashboard-demo-notice" id="demo-notice" hidden>
            Demo mode. Customer changes are temporary.
        </p>

        <section class="card dashboard-section">
            <form class="filter-bar" id="customer-search-form">
                <div class="form-group">
                    <label for="customer-search">
                        Search customers
                    </label>

                    <input
                        id="customer-search"
                        type="search"
                        placeholder="Name, mobile or customer code"
                    >
                </div>

                <button type="submit" class="button button-primary">
                    Search
                </button>

                <button
                    type="button"
                    class="button button-secondary"
                    id="clear-search"
                >
                    Clear
                </button>
            </form>

            <div id="customer-table"></div>
            <div id="customer-pagination"></div>
        </section>

        <section
            class="card"
            id="customer-form-section"
            aria-labelledby="customer-form-title"
            hidden
        >
            <h3 id="customer-form-title">Add Customer</h3>
            <p class="text-secondary">
                Enter the customer details below.
            </p>

            <form id="customer-form" novalidate>
                <div id="customer-fields"></div>

                <p
                    id="customer-form-error"
                    class="alert alert-danger"
                    role="alert"
                    hidden
                ></p>

                <div class="form-actions">
                    <button
                        type="button"
                        class="button button-secondary"
                        id="cancel-customer"
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        class="button button-primary"
                        id="save-customer"
                    >
                        Save Customer
                    </button>
                </div>
            </form>
        </section>
    `;

    const find = selector => screen.querySelector(selector);

    const addButton = find("#add-customer");
    const searchForm = find("#customer-search-form");
    const searchInput = find("#customer-search");
    const clearButton = find("#clear-search");

    const formSection = find("#customer-form-section");
    const form = find("#customer-form");
    const formError = find("#customer-form-error");

    const saveButton = find("#save-customer");
    const cancelButton = find("#cancel-customer");

    find("#demo-notice").hidden = !DEMO_MODE;


    /* =========================
       4. Customer Table
    ========================= */

    const table = createDataTable({
        caption: "Customer list",

        columns: [
            {
                key: "name",
                label: "Customer Name"
            },
            {
                key: "customerCode",
                label: "Reference"
            },
            {
                key: "mobile",
                label: "Mobile"
            },
            {
    label: "Action",

    render: row => {

        const link = document.createElement("a");

        link.href = `/customers/${row.id}`;

        link.dataset.route = `/customers/${row.id}`;

        link.className =
            "button button-secondary button-small";

        link.textContent = "View Customer";

        return link;
    }
}
        ],

        emptyMessage: "Add a customer or try a different search.",

        onRetry() {
            loadCustomers();
        }
    });

    find("#customer-table").append(table.element);


    /* =========================
       5. Pagination
    ========================= */

    const pagination = createPagination({
        page: 0,
        size: 25,

        onChange({ page, size }) {
            filters = { ...filters, page, size };
            loadCustomers();
        }
    });

    find("#customer-pagination").append(pagination.element);


    /* =========================
       6. Load Customers
    ========================= */

    async function loadCustomers() {
        currentRead?.abort();

        const controller = new AbortController();
        currentRead = controller;

        table.setState({
            loading: true,
            error: ""
        });

        pagination.setLoading(true);

        try {
            const result = await fetchCustomers({
                ...filters,
                signal: controller.signal
            });

            if (!active || controller.signal.aborted) {
                return;
            }

            table.setRows(result.items);

            filters.page = result.page;
            filters.size = result.size;

            pagination.setState({
                page: result.page,
                size: result.size,
                totalElements: result.totalElements,
                loading: false
            });

        } catch (error) {
            if (!active || controller.signal.aborted) {
                return;
            }

            table.setError(
                error.message || "Could not load customers."
            );

            pagination.setLoading(false);
        }
    }


    /* =========================
       7. Customer Form Fields
    ========================= */

    const fields = {
        name: createFormField({
            name: "name",
            label: "Customer Name",
            placeholder: "Enter customer name",
            required: true
        }),

        mobile: createFormField({
            name: "mobile",
            label: "Mobile Number",
            type: "tel",
            placeholder: "Enter mobile number",
            help: "Optional. Include the country code if needed."
        }),

        address: createFormField({
            name: "address",
            label: "Address",
            type: "textarea",
            placeholder: "Enter customer address"
        }),

        notes: createFormField({
            name: "notes",
            label: "Notes",
            type: "textarea",
            placeholder: "Add any relevant customer notes"
        })
    };

    const fieldsContainer = find("#customer-fields");

    Object.values(fields).forEach(field => {
        fieldsContainer.append(field.element);
    });


    /* =========================
       8. Open and Close Form
    ========================= */

    function openForm() {
        formSection.hidden = false;
        addButton.disabled = true;
        fields.name.focus();
    }

    function resetForm() {
        Object.values(fields).forEach(field => {
            field.setValue("");
            field.setError("");
        });

        formError.textContent = "";
        formError.hidden = true;

        uncertain = false;
        saveButton.disabled = false;
    }

    function closeForm() {
        resetForm();

        formSection.hidden = true;
        addButton.disabled = false;
        addButton.focus();
    }

    function isDirty() {
        return Object.values(fields).some(field =>
            field.getValue().trim() !== ""
        );
    }

    addButton.addEventListener("click", openForm);

    cancelButton.addEventListener("click", async () => {
        if (saving) {
            return;
        }

        if (isDirty()) {
            const confirmed = await confirmDialog({
                title: "Discard customer details?",
                message: "Your unfinished customer details will be cleared.",
                confirmText: "Discard Changes",
                cancelText: "Keep Editing",
                danger: true
            });

            if (!confirmed || !active) {
                return;
            }
        }

        closeForm();
    });


    /* =========================
       9. Form Validation
    ========================= */

    function validateForm() {
        const errors = {
            name:
                validateName(fields.name.getValue()) ||
                validateLength(fields.name.getValue(), {
                    max: 120,
                    label: "Customer name"
                })
        };

        for (const [key, field] of Object.entries(fields)) {
            field.setError(errors[key] || "");
        }

        if (errors.name) {
            fields.name.focus();
            return false;
        }

        return true;
    }

    function getFormPayload() {
        const optional = value => value.trim() || null;

        return {
            name: fields.name.getValue().trim(),
            mobile: optional(fields.mobile.getValue()),
            address: optional(fields.address.getValue()),
            notes: optional(fields.notes.getValue())
        };
    }

    function setFormBusy(busy) {
        saving = busy;

        saveButton.disabled = busy || uncertain;
        cancelButton.disabled = busy;

        saveButton.textContent = busy
            ? "Saving…"
            : "Save Customer";

        Object.values(fields).forEach(field => {
            field.setDisabled(busy);
        });
    }


    /* =========================
       10. Save Customer
    ========================= */

    async function handleSave(event) {
        event.preventDefault();

        if (saving || uncertain || !validateForm()) {
            return;
        }

        formError.hidden = true;
        setFormBusy(true);

        try {
            await saveCustomer(getFormPayload());

            if (!active) {
                return;
            }

            closeForm();

            showSuccess(
                DEMO_MODE
                    ? "Demo customer added."
                    : "Customer saved successfully."
            );

            filters = {
                ...filters,
                q: "",
                page: 0
            };

            searchInput.value = "";

            await loadCustomers();

        } catch (error) {
            if (!active) {
                return;
            }

            if (error.outcomeUnknown) {
                uncertain = true;

                formError.textContent =
                    "The save result is unknown. Check the customer list " +
                    "before creating this customer again.";

            } else {
                let firstInvalid = null;

                for (const [key, message] of Object.entries(
                    error.fieldErrors || {}
                )) {
                    if (fields[key]) {
                        fields[key].setError(message);
                        firstInvalid ??= fields[key];
                    }
                }

                formError.textContent =
                    error.message || "Could not save the customer.";

                firstInvalid?.focus();
            }

            formError.hidden = false;

        } finally {
            if (active) {
                setFormBusy(false);
            }
        }
    }

    form.addEventListener("submit", handleSave);


    /* =========================
       11. Search and Clear
    ========================= */

    function handleSearch(event) {
        event.preventDefault();

        filters.q = searchInput.value.trim();
        filters.page = 0;

        loadCustomers();
    }

    function clearSearch() {
        searchInput.value = "";
        filters.q = "";
        filters.page = 0;

        loadCustomers();
        searchInput.focus();
    }

    searchForm.addEventListener("submit", handleSearch);
    clearButton.addEventListener("click", clearSearch);


    /* =========================
       12. Mount Screen
    ========================= */

    container.append(screen);
    loadCustomers();


    /* =========================
       13. Cleanup
    ========================= */

    return function cleanup() {
        active = false;
        currentRead?.abort();

        table.destroy();
        pagination.destroy();

        Object.values(fields).forEach(field => {
            field.destroy();
        });

        screen.remove();
    };
}
export async function getCustomer(id, options = {}) {

    if (!DEMO_MODE) {
        return get(`/customers/${id}`, options);
    }

    const customer = demoCustomers.find(
        item => String(item.id) === String(id)
    );

    if (!customer) {
        throw new Error("Customer not found.");
    }

    return { ...customer };
}


export async function updateCustomer(id, payload) {

    if (!DEMO_MODE) {
        return put(`/customers/${id}`, payload);
    }

    const customer = demoCustomers.find(
        item => String(item.id) === String(id)
    );

    if (!customer) {
        throw new Error("Customer not found.");
    }

    Object.assign(customer, payload);

    return { ...customer };
}


export async function getCustomerHistory(
    id,
    { page = 0, size = 25, signal } = {}
) {

    if (!DEMO_MODE) {

        const query = buildQuery({ page, size });

        return get(
            `/customers/${id}/history${query}`,
            { signal }
        );
    }

    const { demoRequest } = await import("../core/demo.js");
    return demoRequest("GET", "/customer-history/" + id, {page, size});
}
