/**
 * Clean Laundry Pagination Component
 *
 * Provides accessible page navigation for
 * server-paginated tables.
 */

export function createPagination({
    page = 0,
    size = 25,
    totalElements = 0,
    pageSizes = [10, 25, 50, 100],
    loading = false,
    onChange = null
} = {}) {

    /* =========================
       1. Component State
    ========================= */

    let state = {
        page,
        size,
        totalElements,
        loading
    };

    if (
        !Number.isInteger(size) ||
        size < 1 ||
        size > 100
    ) {
        throw new Error("Page size must be between 1 and 100.");
    }

    if (
        !Number.isInteger(page) ||
        page < 0 ||
        !Number.isInteger(totalElements) ||
        totalElements < 0
    ) {
        throw new Error("Invalid pagination values.");
    }


    /* =========================
       2. Main Container
    ========================= */

    const wrapper = document.createElement("nav");

    wrapper.className = "pagination";

    wrapper.setAttribute(
        "aria-label",
        "Table pagination"
    );


    /* =========================
       3. Record Information
    ========================= */

    const info = document.createElement("p");

    info.className = "pagination-info";

    info.setAttribute(
        "aria-live",
        "polite"
    );


    /* =========================
       4. Page Size Selector
    ========================= */

    const sizeGroup = document.createElement("label");

    sizeGroup.className = "pagination-size";

    const sizeLabel = document.createElement("span");

    sizeLabel.textContent = "Rows per page";

    const sizeSelect = document.createElement("select");

    const availableSizes = [
        ...new Set([...pageSizes, size])
    ]
        .filter(value =>
            Number.isInteger(value) &&
            value >= 1 &&
            value <= 100
        )
        .sort((a, b) => a - b);

    for (const value of availableSizes) {

        const option = document.createElement("option");

        option.value = String(value);

        option.textContent = String(value);

        sizeSelect.append(option);
    }

    sizeGroup.append(sizeLabel, sizeSelect);


    /* =========================
       5. Navigation Buttons
    ========================= */

    const actions = document.createElement("div");

    actions.className = "pagination-actions";


    const previousButton = document.createElement("button");

    previousButton.type = "button";

    previousButton.className = "button button-secondary";

    previousButton.textContent = "Previous";

    previousButton.setAttribute(
        "aria-label",
        "Go to previous page"
    );


    const pageIndicator = document.createElement("span");

    pageIndicator.className = "pagination-indicator";


    const nextButton = document.createElement("button");

    nextButton.type = "button";

    nextButton.className = "button button-secondary";

    nextButton.textContent = "Next";

    nextButton.setAttribute(
        "aria-label",
        "Go to next page"
    );


    actions.append(
        previousButton,
        pageIndicator,
        nextButton
    );


    /* =========================
       6. Assemble Component
    ========================= */

    wrapper.append(
        info,
        sizeGroup,
        actions
    );


    /* =========================
       7. Page Calculations
    ========================= */

    function getTotalPages() {

        return Math.ceil(
            state.totalElements / state.size
        );
    }


    /* =========================
       8. Render State
    ========================= */

    function render() {

        const totalPages = getTotalPages();

        const lastPage = Math.max(0, totalPages - 1);

        const currentPage = Math.min(
            state.page,
            lastPage
        );

        const firstRecord = state.totalElements === 0
            ? 0
            : currentPage * state.size + 1;

        const lastRecord = Math.min(
            (currentPage + 1) * state.size,
            state.totalElements
        );


        /* Record information */

        info.textContent = state.totalElements === 0
            ? "No records"
            : `Showing ${firstRecord}–${lastRecord} of ${state.totalElements} records`;


        /* Page indicator */

        pageIndicator.textContent = totalPages === 0
            ? "Page 0 of 0"
            : `Page ${currentPage + 1} of ${totalPages}`;


        /* Previous button */

        previousButton.disabled =
            state.loading ||
            currentPage === 0;


        /* Next button */

        nextButton.disabled =
            state.loading ||
            totalPages === 0 ||
            currentPage >= lastPage;


        /* Page size */

        sizeSelect.value = String(state.size);

        sizeSelect.disabled = Boolean(state.loading);

        wrapper.setAttribute(
            "aria-busy",
            String(Boolean(state.loading))
        );
    }


    /* =========================
       9. Notify Parent Page
    ========================= */

    function notifyChange(nextPage, nextSize) {

        if (state.loading) {
            return;
        }

        if (typeof onChange === "function") {

            onChange({
                page: nextPage,
                size: nextSize
            });

        } else {

            sizeSelect.value = String(state.size);

        }
    }


    /* =========================
       10. Previous Page
    ========================= */

    function handlePrevious() {

        if (previousButton.disabled) {
            return;
        }

        notifyChange(
            Math.max(0, state.page - 1),
            state.size
        );
    }


    /* =========================
       11. Next Page
    ========================= */

    function handleNext() {

        if (nextButton.disabled) {
            return;
        }

        notifyChange(
            state.page + 1,
            state.size
        );
    }


    /* =========================
       12. Change Page Size
    ========================= */

    function handleSizeChange() {

        const selectedSize = Number(
            sizeSelect.value
        );

        if (
            !Number.isInteger(selectedSize) ||
            selectedSize < 1 ||
            selectedSize > 100
        ) {
            sizeSelect.value = String(state.size);
            return;
        }

        // Start from the first page when size changes.

        notifyChange(0, selectedSize);
    }


    /* =========================
       13. Event Listeners
    ========================= */

    previousButton.addEventListener(
        "click",
        handlePrevious
    );

    nextButton.addEventListener(
        "click",
        handleNext
    );

    sizeSelect.addEventListener(
        "change",
        handleSizeChange
    );


    /* =========================
       14. Update Component
    ========================= */

    function setState(updates = {}) {

        const next = {
            ...state,
            ...updates
        };

        if (
            !Number.isInteger(next.page) ||
            next.page < 0 ||
            !Number.isInteger(next.size) ||
            next.size < 1 ||
            next.size > 100 ||
            !Number.isInteger(next.totalElements) ||
            next.totalElements < 0
        ) {
            throw new Error("Invalid pagination values.");
        }

        const lastPage = Math.max(
            0,
            Math.ceil(next.totalElements / next.size) - 1
        );

        next.page = Math.min(
            next.page,
            lastPage
        );

        state = next;

        if (!Array.from(sizeSelect.options).some(
            option => option.value === String(state.size)
        )) {

            const option = document.createElement("option");

            option.value = String(state.size);

            option.textContent = String(state.size);

            sizeSelect.append(option);
        }

        render();
    }


    /* =========================
       15. Initial Render
    ========================= */

    render();


    /* =========================
       16. Public Methods
    ========================= */

    return {

        element: wrapper,

        setState,

        setLoading(isLoading) {

            setState({
                loading: Boolean(isLoading)
            });
        },

        destroy() {

            previousButton.removeEventListener(
                "click",
                handlePrevious
            );

            nextButton.removeEventListener(
                "click",
                handleNext
            );

            sizeSelect.removeEventListener(
                "change",
                handleSizeChange
            );

            wrapper.remove();
        }
    };
}