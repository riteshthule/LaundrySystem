/**
 * Clean Laundry Data Table
 *
 * Reusable tables with accessible loading,
 * empty and error states.
 */

export function createDataTable({
    columns,
    caption = "Records",
    rowKey = "id",
    rows = [],
    loading = false,
    error = "",
    emptyMessage = "No records found.",
    onRetry = null
} = {}) {

    if (!Array.isArray(columns) || columns.length === 0) {
        throw new Error("Table columns are required.");
    }

    const wrapper = document.createElement("div");
    wrapper.className = "data-table-component";

    const status = document.createElement("div");
    status.className = "table-status";
    status.setAttribute("role", "status");

    const tableWrapper = document.createElement("div");
    tableWrapper.className = "table-wrapper";

    const table = document.createElement("table");
    table.className = "data-table";

    const tableCaption = document.createElement("caption");
    tableCaption.className = "sr-only";
    tableCaption.textContent = caption;

    const head = document.createElement("thead");
    const body = document.createElement("tbody");

    const headerRow = document.createElement("tr");


    /* =========================
       1. Column Headings
    ========================= */

    for (const column of columns) {

        const heading = document.createElement("th");

        heading.scope = "col";
        heading.textContent = column.label;

        if (column.numeric) {
            heading.classList.add("table-number");
        }

        headerRow.append(heading);
    }

    head.append(headerRow);

    table.append(tableCaption, head, body);
    tableWrapper.append(table);
    wrapper.append(status, tableWrapper);


    /* =========================
       2. Component State
    ========================= */

    let state = {
        rows,
        loading,
        error,
        emptyMessage
    };


    /* =========================
       3. Render Status
    ========================= */

    function renderStatus() {

        status.replaceChildren();

        tableWrapper.setAttribute(
            "aria-busy",
            String(state.loading)
        );

        if (state.loading) {

            const message = document.createElement("p");

            message.className = "text-secondary";
            message.textContent = "Loading records…";

            status.append(message);
        }

        if (state.error) {

            const alert = document.createElement("div");
            alert.className = "alert alert-danger";

            const message = document.createElement("p");
            message.textContent = state.error;

            alert.append(message);

            if (typeof onRetry === "function") {

                const retryButton = document.createElement("button");

                retryButton.type = "button";
                retryButton.textContent = "Retry";

                retryButton.addEventListener("click", onRetry);

                alert.append(retryButton);
            }

            status.append(alert);
        }
    }


    /* =========================
       4. Render Empty State
    ========================= */

    function renderEmpty() {

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = columns.length;

        const emptyState = document.createElement("div");
        emptyState.className = "empty-state";

        const title = document.createElement("h3");
        title.className = "empty-state-title";
        title.textContent = "No records found";

        const description = document.createElement("p");
        description.className = "empty-state-description";
        description.textContent = state.emptyMessage;

        emptyState.append(title, description);

        cell.append(emptyState);
        row.append(cell);
        body.append(row);
    }


    /* =========================
       5. Render Table Rows
    ========================= */

    function renderRows() {

        body.replaceChildren();

        if (!Array.isArray(state.rows)) {
            throw new Error("Table rows must be an array.");
        }

        if (state.rows.length === 0) {

            if (!state.loading && !state.error) {
                renderEmpty();
            }

            return;
        }

        for (const record of state.rows) {

            const row = document.createElement("tr");

            if (record[rowKey] !== null &&
                record[rowKey] !== undefined) {

                row.dataset.rowId = String(record[rowKey]);
            }

            for (const column of columns) {

                const cell = document.createElement("td");

                if (column.numeric) {
                    cell.classList.add("table-number");
                }

                const value = typeof column.render === "function"
                    ? column.render(record)
                    : record[column.key];

                if (value instanceof Node) {

                    cell.append(value);

                } else {

                    cell.textContent =
                        value === null ||
                        value === undefined ||
                        value === ""
                            ? "—"
                            : String(value);
                }

                row.append(cell);
            }

            body.append(row);
        }
    }


    /* =========================
       6. Render Component
    ========================= */

    function render() {

        renderStatus();
        renderRows();
    }


    /* =========================
       7. Update Table
    ========================= */

    function setState(updates = {}) {

        state = {
            ...state,
            ...updates
        };

        render();
    }


    /* =========================
       8. Public Methods
    ========================= */

    render();

    return {

        element: wrapper,

        setState,

        setRows(newRows) {

            setState({
                rows: newRows,
                loading: false,
                error: ""
            });
        },

        setLoading(isLoading) {

            setState({
                loading: Boolean(isLoading)
            });
        },

        setError(message = "") {

            setState({
                error: message,
                loading: false
            });
        },

        destroy() {
            wrapper.remove();
        }
    };
}