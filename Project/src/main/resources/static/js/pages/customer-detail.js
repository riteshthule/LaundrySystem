import {
    getCustomer,
    updateCustomer,
    getCustomerHistory
} from "./customers.js";

import {
    createFormField
} from "../components/form-field.js";

import {
    createDataTable
} from "../components/data-table.js";

import {
    createPagination
} from "../components/pagination.js";

import {
    confirmDialog
} from "../components/dialog.js";

import {
    showSuccess,
    showError
} from "../components/toast.js";

import {
    formatCurrency
} from "../utils/currency.js";

import {
    formatDateTime
} from "../utils/dates.js";

import {
    validateName,
    validateLength
} from "../utils/validation.js";


/* =========================
   1. Customer Detail Screen
========================= */

export function mountCustomerDetail(container, params) {

    const id = params.id;

    let active = true;
    let saving = false;
    let uncertain = false;
    let customer = null;

    const controller = new AbortController();

    const screen = document.createElement("section");

    screen.className = "screen customer-detail-screen";

    screen.innerHTML = `

        <div class="page-heading">

            <div>
                <h2>Customer Details</h2>
                <p>View contact information and order history.</p>
            </div>

            <a
                href="/customers"
                data-route="/customers"
                class="button button-secondary"
            >
                Back to Customers
            </a>

        </div>

        <p id="detail-loading" role="status">
            Loading customer details…
        </p>

        <div
            id="detail-error"
            class="alert alert-danger"
            hidden
        >
            <p id="detail-error-message"></p>

            <button
                type="button"
                id="retry-detail"
            >
                Retry
            </button>
        </div>

        <div id="detail-content" hidden>

            <section class="card dashboard-section">

                <div class="card-header">

                    <h3>Customer Information</h3>

                    <button
                        type="button"
                        id="edit-customer"
                        class="button button-primary"
                    >
                        Edit Customer
                    </button>

                </div>

                <div
                    id="customer-info"
                    class="detail-grid"
                ></div>

            </section>

            <section
                class="card dashboard-section"
                id="edit-section"
                hidden
            >

                <h3>Edit Customer</h3>

                <form id="edit-form" novalidate>

                    <div id="edit-fields"></div>

                    <p
                        id="edit-error"
                        class="alert alert-danger"
                        role="alert"
                        hidden
                    ></p>

                    <div class="form-actions">

                        <button
                            type="button"
                            id="cancel-edit"
                            class="button button-secondary"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            id="save-edit"
                            class="button button-primary"
                        >
                            Save Changes
                        </button>

                    </div>

                </form>

            </section>

            <section class="dashboard-section">

                <div class="section-heading">
                    <h3>Account Summary</h3>
                </div>

                <div
                    id="customer-summary"
                    class="content-grid"
                ></div>

            </section>

            <section class="card dashboard-section">

                <div class="card-header">
                    <h3>Order History</h3>
                </div>

                <div id="history-table"></div>

                <div id="history-pagination"></div>

            </section>

        </div>

    `;


    const find = selector =>
        screen.querySelector(selector);

    const loading = find("#detail-loading");
    const errorBox = find("#detail-error");
    const errorMessage = find("#detail-error-message");

    const content = find("#detail-content");

    const editButton = find("#edit-customer");
    const editSection = find("#edit-section");
    const editForm = find("#edit-form");

    const cancelButton = find("#cancel-edit");
    const saveButton = find("#save-edit");
    const editError = find("#edit-error");


    /* =========================
       2. Customer Information
    ========================= */

    function renderCustomer(data) {

        const info = find("#customer-info");

        info.replaceChildren();

        const details = [
            ["Customer Code", data.customerCode],
            ["Customer Name", data.name],
            ["Mobile Number", data.mobile],
            ["Address", data.address],
            ["Notes", data.notes],
            ["Created At", formatDateTime(data.createdAt)]
        ];

        for (const [label, value] of details) {

            const item = document.createElement("div");

            const labelElement =
                document.createElement("p");

            labelElement.className = "detail-label";

            labelElement.textContent = label;

            const valueElement =
                document.createElement("p");

            valueElement.className = "detail-value";

            valueElement.textContent = value || "—";

            item.append(
                labelElement,
                valueElement
            );

            info.append(item);
        }
    }


    /* =========================
       3. Account Summary
    ========================= */

    function renderSummary(history) {

        const summary = find("#customer-summary");

        summary.replaceChildren();

        const metrics = [

            {
                label: "Total Billed",
                amount: history.billedPaise
            },

            {
                label: "Total Paid",
                amount: history.paidPaise
            },

            {
                label: "Outstanding",
                amount: history.outstandingPaise
            }

        ];

        for (const metric of metrics) {

            const card = document.createElement("article");

            card.className = "metric-card grid-third";

            const title = document.createElement("h4");

            title.className = "metric-label";

            title.textContent = metric.label;

            const amount = document.createElement("p");

            amount.className = "metric-value";

            amount.textContent = formatCurrency(
                metric.amount
            );

            card.append(title, amount);

            summary.append(card);
        }
    }


    /* =========================
       4. Order History Table
    ========================= */

    const historyTable = createDataTable({

        caption: "Customer order history",

        columns: [

            {
                key: "orderNumber",
                label: "Order Number"
            },

            {
                key: "createdAt",
                label: "Created",

                render: row =>
                    formatDateTime(row.createdAt)
            },

            {
                key: "totalPaise",
                label: "Total",
                numeric: true,

                render: row =>
                    formatCurrency(row.totalPaise)
            },

            {
                key: "outstandingPaise",
                label: "Outstanding",
                numeric: true,

                render: row =>
                    formatCurrency(row.outstandingPaise)
            },

            {
                label: "Action",

                render(row) {

                    const link =
                        document.createElement("a");

                    link.href = `/orders/${row.id}`;

                    link.dataset.route =
                        `/orders/${row.id}`;

                    link.className =
                        "button button-secondary button-small";

                    link.textContent = "View";

                    return link;
                }
            }

        ],

        emptyMessage:
            "This customer has no orders to display.",

        onRetry() {
            loadHistory(
                paginationPage,
                paginationSize
            );
        }

    });

    find("#history-table")
        .append(historyTable.element);


    /* =========================
       5. History Pagination
    ========================= */

    let paginationPage = 0;
    let paginationSize = 25;
    let historyRequest = 0;

    const pagination = createPagination({

        page: 0,
        size: 25,

        onChange({ page, size }) {

            loadHistory(page, size);
        }

    });

    find("#history-pagination")
        .append(pagination.element);


    /* =========================
       6. Load Order History
    ========================= */

    async function loadHistory(page = 0, size = 25) {

        const requestNumber = ++historyRequest;

        historyTable.setState({
            loading: true,
            error: ""
        });

        pagination.setLoading(true);

        try {

            const history = await getCustomerHistory(
                id,
                {
                    page,
                    size,
                    signal: controller.signal
                }
            );

            if (
                !active ||
                requestNumber !== historyRequest
            ) {
                return;
            }

            renderSummary(history);

            historyTable.setRows(
                history.orders.items
            );

            paginationPage = history.orders.page;
            paginationSize = history.orders.size;

            pagination.setState({

                page: paginationPage,

                size: paginationSize,

                totalElements:
                    history.orders.totalElements,

                loading: false

            });

        } catch (error) {

            if (
                !active ||
                requestNumber !== historyRequest
            ) {
                return;
            }

            historyTable.setError(
                error.message ||
                "Could not load order history."
            );

            pagination.setLoading(false);
        }
    }


    /* =========================
       7. Edit Form Fields
    ========================= */

    const fields = {

        name: createFormField({
            name: "name",
            label: "Customer Name",
            required: true
        }),

        mobile: createFormField({
            name: "mobile",
            label: "Mobile Number",
            type: "tel",
            help: "Optional contact number."
        }),

        address: createFormField({
            name: "address",
            label: "Address",
            type: "textarea"
        }),

        notes: createFormField({
            name: "notes",
            label: "Notes",
            type: "textarea"
        })

    };

    const fieldContainer = find("#edit-fields");

    Object.values(fields).forEach(field => {

        fieldContainer.append(field.element);

    });


    /* =========================
       8. Open Edit Form
    ========================= */

    function openEdit() {

        if (!customer) {
            return;
        }

        for (const [key, field] of Object.entries(fields)) {

            field.setValue(
                customer[key] ?? ""
            );

        }

        editError.hidden = true;

        uncertain = false;

        saveButton.disabled = false;

        editSection.hidden = false;

        editButton.disabled = true;

        fields.name.focus();
    }


    /* =========================
       9. Close Edit Form
    ========================= */

    function closeEdit() {

        editSection.hidden = true;

        editButton.disabled = false;

        editError.hidden = true;

        editButton.focus();
    }


    function hasChanges() {

        return Object.entries(fields).some(
            ([key, field]) => {

                const original =
                    String(customer[key] ?? "").trim();

                const current =
                    field.getValue().trim();

                return current !== original;
            }
        );
    }


    editButton.addEventListener(
        "click",
        openEdit
    );


    cancelButton.addEventListener(
        "click",
        async () => {

            if (saving) {
                return;
            }

            if (hasChanges()) {

                const confirmed = await confirmDialog({

                    title: "Discard Changes",

                    message:
                        "Your unsaved customer changes will be lost.",

                    confirmText: "Discard Changes",

                    cancelText: "Keep Editing",

                    danger: true

                });

                if (!confirmed || !active) {
                    return;
                }

            }

            closeEdit();
        }
    );


    /* =========================
       10. Validate Form
    ========================= */

    function validateForm() {

        const message =

            validateName(fields.name.getValue()) ||

            validateLength(
                fields.name.getValue(),
                {
                    max: 120,
                    label: "Customer name"
                }
            );

        fields.name.setError(message);

        if (message) {

            fields.name.focus();

            return false;
        }

        return true;
    }


    function getPayload() {

        const optional = value =>
            value.trim() || null;

        return {

            name:
                fields.name.getValue().trim(),

            mobile:
                optional(fields.mobile.getValue()),

            address:
                optional(fields.address.getValue()),

            notes:
                optional(fields.notes.getValue())

        };
    }


    /* =========================
       11. Save Customer
    ========================= */

    editForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();

            if (saving || uncertain) {
                return;
            }

            if (!validateForm()) {
                return;
            }

            saving = true;

            saveButton.disabled = true;
            cancelButton.disabled = true;

            saveButton.textContent = "Saving…";

            editError.hidden = true;

            Object.values(fields).forEach(field => {
                field.setDisabled(true);
            });

            try {

                const updated = await updateCustomer(
                    id,
                    getPayload()
                );

                if (!active) {
                    return;
                }

                customer = updated;

                renderCustomer(customer);

                closeEdit();

                showSuccess(
                    "Customer details updated."
                );

            } catch (error) {

                if (!active) {
                    return;
                }

                if (error.outcomeUnknown) {

                    uncertain = true;

                    editError.textContent =
                        "The save result is unknown. Reload the customer " +
                        "details and review them before saving again.";

                } else {

                    editError.textContent =
                        error.message ||
                        "Could not update customer details.";

                    for (const [key, message] of Object.entries(
                        error.fieldErrors || {}
                    )) {

                        fields[key]?.setError(message);

                    }

                }

                editError.hidden = false;

            } finally {

                saving = false;

                if (active) {

                    saveButton.disabled = uncertain;

                    cancelButton.disabled = false;

                    saveButton.textContent =
                        "Save Changes";

                    Object.values(fields).forEach(field => {
                        field.setDisabled(false);
                    });

                }

            }

        }
    );


    /* =========================
       12. Load Customer
    ========================= */

    async function loadCustomer() {

        loading.hidden = false;

        errorBox.hidden = true;

        content.hidden = true;

        try {

            const result = await getCustomer(
                id,
                {
                    signal: controller.signal
                }
            );

            if (!active) {
                return;
            }

            customer = result;

            renderCustomer(customer);

            loading.hidden = true;

            content.hidden = false;

            loadHistory();

        } catch (error) {

            if (!active) {
                return;
            }

            loading.hidden = true;

            errorMessage.textContent =
                error.message ||
                "Could not load customer details.";

            errorBox.hidden = false;

        }
    }


    find("#retry-detail").addEventListener(
        "click",
        loadCustomer
    );


    /* =========================
       13. Mount Screen
    ========================= */

    container.append(screen);

    loadCustomer();


    /* =========================
       14. Cleanup
    ========================= */

    return function cleanup() {

        active = false;

        controller.abort();

        historyTable.destroy();

        pagination.destroy();

        Object.values(fields).forEach(field => {
            field.destroy();
        });

        screen.remove();

    };

}