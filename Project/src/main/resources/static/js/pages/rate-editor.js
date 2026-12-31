/**
 * Clean Laundry Rate Editor
 */

import {
    listServices,
    listServiceRates,
    addServiceRate
} from "./services.js";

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
    createBadge
} from "../components/badge.js";

import {
    confirmDialog
} from "../components/dialog.js";

import {
    showSuccess
} from "../components/toast.js";

import {
    formatCurrency,
    rupeesToPaise
} from "../utils/currency.js";

import {
    formatDateTime,
    toApiDateTime,
    toDateTimeInput
} from "../utils/dates.js";


export function mountRateEditor(container, params) {

    const serviceId = params.id;

    let active = true;
    let saving = false;
    let uncertain = false;

    let page = 0;
    let size = 25;

    let historyRequest = 0;

    const controller = new AbortController();

    const screen = document.createElement("section");

    screen.className = "screen rate-editor-screen";

    screen.innerHTML = `
        <div class="page-heading">
            <div>
                <h2>Service Rates</h2>
                <p id="rate-service-name">
                    Loading service information…
                </p>
            </div>

            <a
                href="/services"
                data-route="/services"
                class="button button-secondary"
            >
                Back to Services
            </a>
        </div>

        <p
            id="rate-page-error"
            class="alert alert-danger"
            role="alert"
            hidden
        ></p>

        <section
            class="card dashboard-section"
            id="rate-form-section"
            hidden
        >
            <div class="card-header">
                <h3>Add New Rate</h3>
            </div>

            <p class="text-secondary">
                Enter the rate and when it should take effect.
                Times use the shop's local time.
            </p>

            <form id="rate-form" novalidate>

                <div id="rate-fields"></div>

                <p
                    id="rate-form-error"
                    class="alert alert-danger"
                    role="alert"
                    hidden
                ></p>

                <div class="form-actions">
                    <button
                        type="button"
                        id="reset-rate"
                        class="button button-secondary"
                    >
                        Clear Form
                    </button>

                    <button
                        type="submit"
                        id="save-rate"
                        class="button button-primary"
                    >
                        Save Rate
                    </button>
                </div>
            </form>
        </section>

        <section class="card dashboard-section">

            <div class="card-header">
                <h3>Rate History</h3>
            </div>

            <div id="rate-history"></div>

            <div id="rate-pagination"></div>

        </section>
    `;

    const find = selector =>
        screen.querySelector(selector);

    const form = find("#rate-form");

    const formSection = find("#rate-form-section");

    const formError = find("#rate-form-error");

    const pageError = find("#rate-page-error");

    const saveButton = find("#save-rate");

    const resetButton = find("#reset-rate");


    /* =========================
       1. Form Fields
    ========================= */

    const fields = {

        rate: createFormField({
            name: "rate",
            label: "Rate in Rupees",
            placeholder: "Enter rate",
            help: "Enter an amount with up to two decimal places.",
            required: true
        }),

        effectiveFrom: createFormField({
            name: "effectiveFrom",
            label: "Effective From",
            type: "datetime-local",
            required: true
        }),

        effectiveTo: createFormField({
            name: "effectiveTo",
            label: "Effective To",
            type: "datetime-local",
            help: "Optional. Leave blank for an open-ended rate."
        }),

        notes: createFormField({
            name: "notes",
            label: "Notes",
            type: "textarea",
            placeholder: "Optional reason for this rate"
        })

    };

    for (const field of Object.values(fields)) {
        find("#rate-fields").append(field.element);
    }

    fields.effectiveFrom.setValue(
        toDateTimeInput()
    );


    /* =========================
       2. Rate Status
    ========================= */

    function getRateBadge(rate) {

        const now = Date.now();

        const start = Date.parse(rate.effectiveFrom);

        const end = rate.effectiveTo
            ? Date.parse(rate.effectiveTo)
            : Infinity;

        if (
            !Number.isFinite(start) ||
            Number.isNaN(end)
        ) {
            return createBadge("UNKNOWN");
        }

        if (now < start) {
            return createBadge("PENDING", {
                label: "Scheduled"
            });
        }

        if (now >= end) {
            return createBadge("UNKNOWN", {
                label: "Expired"
            });
        }

        return createBadge("AVAILABLE", {
            label: "Current"
        });
    }


    /* =========================
       3. Rate History Table
    ========================= */

    const table = createDataTable({

        caption: "Service rate history",

        columns: [

            {
                label: "Rate",
                numeric: true,

                render: row =>
                    formatCurrency(row.ratePaise)
            },

            {
                label: "Effective From",

                render: row =>
                    formatDateTime(row.effectiveFrom)
            },

            {
                label: "Effective To",

                render: row =>
                    row.effectiveTo
                        ? formatDateTime(row.effectiveTo)
                        : "Open-ended"
            },

            {
                label: "Status",

                render: row =>
                    getRateBadge(row)
            },

            {
                key: "notes",
                label: "Notes"
            }

        ],

        emptyMessage:
            "No rates have been configured for this service.",

        onRetry() {
            loadHistory(page, size);
        }

    });

    find("#rate-history").append(table.element);


    /* =========================
       4. Pagination
    ========================= */

    const pagination = createPagination({

        page: 0,
        size: 25,

        onChange(next) {
            loadHistory(next.page, next.size);
        }

    });

    find("#rate-pagination")
        .append(pagination.element);


    /* =========================
       5. Load History
    ========================= */

    async function loadHistory(
        requestedPage = 0,
        requestedSize = 25
    ) {

        const requestNumber = ++historyRequest;

        table.setState({
            loading: true,
            error: ""
        });

        pagination.setLoading(true);

        try {

            const result = await listServiceRates(
                serviceId,
                {
                    page: requestedPage,
                    size: requestedSize,
                    signal: controller.signal
                }
            );

            if (
                !active ||
                requestNumber !== historyRequest
            ) {
                return;
            }

            page = result.page;
            size = result.size;

            table.setRows(result.items);

            pagination.setState({
                page,
                size,
                totalElements: result.totalElements,
                loading: false
            });

        } catch (error) {

            if (
                !active ||
                requestNumber !== historyRequest
            ) {
                return;
            }

            table.setError(
                error.message ||
                "Could not load rate history."
            );

            pagination.setLoading(false);
        }
    }


    /* =========================
       6. Load Service
    ========================= */

    async function loadService() {

        try {

            const services = await listServices({
                signal: controller.signal
            });

            if (!active) {
                return;
            }

            const service = services.find(item =>
                String(item.id) === String(serviceId)
            );

            if (!service) {

                pageError.textContent =
                    "Service not found.";

                pageError.hidden = false;

                find("#rate-service-name").textContent =
                    "Service unavailable";

                return;
            }

            find("#rate-service-name").textContent =
                `${service.name} · ${service.defaultUnit}`;

            formSection.hidden = false;

            loadHistory();

        } catch (error) {

            if (!active) {
                return;
            }

            pageError.textContent =
                error.message ||
                "Could not load service information.";

            pageError.hidden = false;

            find("#rate-service-name").textContent =
                "Unable to load service";
        }
    }


    /* =========================
       7. Validate Form
    ========================= */

    function validateForm() {

        const errors = {};

        let ratePaise;
        let effectiveFrom;
        let effectiveTo = null;

        try {

            ratePaise = rupeesToPaise(
                fields.rate.getValue()
            );

        } catch (error) {

            errors.rate = error.message;
        }

        try {

            effectiveFrom = toApiDateTime(
                fields.effectiveFrom.getValue()
            );

        } catch {

            errors.effectiveFrom =
                "Select a valid start date and time.";
        }

        const endValue =
            fields.effectiveTo.getValue();

        if (endValue) {

            try {

                effectiveTo = toApiDateTime(endValue);

                if (
                    effectiveFrom &&
                    Date.parse(effectiveTo) <=
                    Date.parse(effectiveFrom)
                ) {
                    errors.effectiveTo =
                        "End time must be after the start time.";
                }

            } catch {

                errors.effectiveTo =
                    "Select a valid end date and time.";
            }
        }

        let firstInvalid = null;

        for (
            const [key, field]
            of Object.entries(fields)
        ) {

            field.setError(errors[key] || "");

            if (errors[key] && !firstInvalid) {
                firstInvalid = field;
            }
        }

        if (firstInvalid) {

            firstInvalid.focus();

            return null;
        }

        return {
            ratePaise,
            effectiveFrom,
            effectiveTo,
            notes: fields.notes.getValue().trim() || null
        };
    }


    /* =========================
       8. Reset Form
    ========================= */

    function resetForm() {

        fields.rate.setValue("");

        fields.effectiveFrom.setValue(
            toDateTimeInput()
        );

        fields.effectiveTo.setValue("");

        fields.notes.setValue("");

        formError.hidden = true;

        fields.rate.focus();
    }


    resetButton.addEventListener(
        "click",
        async () => {

            if (saving || uncertain) {
                return;
            }

            const confirmed = await confirmDialog({
                title: "Clear rate form?",
                message: "The entered rate details will be cleared.",
                confirmText: "Clear Form",
                cancelText: "Keep Editing"
            });

            if (confirmed && active) {
                resetForm();
            }
        }
    );


    /* =========================
       9. Loading State
    ========================= */

    function setBusy(busy) {

        saving = busy;

        saveButton.disabled = busy || uncertain;

        resetButton.disabled = busy || uncertain;

        saveButton.textContent = busy
            ? "Saving…"
            : "Save Rate";

        Object.values(fields).forEach(field => {
            field.setDisabled(busy);
        });
    }


    /* =========================
       10. Save Rate
    ========================= */

    form.addEventListener(
        "submit",
        async event => {

            event.preventDefault();

            if (saving || uncertain) {
                return;
            }

            const payload = validateForm();

            if (!payload) {
                return;
            }

            formError.hidden = true;

            setBusy(true);

            try {

                await addServiceRate(
                    serviceId,
                    payload
                );

                if (!active) {
                    return;
                }

                showSuccess(
                    "Service rate saved successfully."
                );

                resetForm();

                await loadHistory(0, size);

            } catch (error) {

                if (!active) {
                    return;
                }

                if (error.outcomeUnknown) {

                    uncertain = true;

                    formError.textContent =
                        "The save result is unknown. " +
                        "Review the rate history before " +
                        "submitting another rate.";

                    loadHistory(0, size);

                } else {

                    formError.textContent =
                        error.message ||
                        "Could not save the rate.";

                    for (
                        const [key, message]
                        of Object.entries(
                            error.fieldErrors || {}
                        )
                    ) {

                        fields[key]?.setError(message);
                    }
                }

                formError.hidden = false;

            } finally {

                if (active) {
                    setBusy(false);
                }
            }
        }
    );


    /* =========================
       11. Mount Screen
    ========================= */

    container.append(screen);

    loadService();


    /* =========================
       12. Cleanup
    ========================= */

    return function cleanup() {

        active = false;

        controller.abort();

        table.destroy();

        pagination.destroy();

        Object.values(fields).forEach(field => {
            field.destroy();
        });

        screen.remove();

    };
}