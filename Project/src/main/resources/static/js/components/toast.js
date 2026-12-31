/**
 * Clean Laundry Toast Notifications
 *
 * Displays accessible feedback for user actions.
 */

let toastCounter = 0;


/* =========================
   1. Show Toast
========================= */

export function showToast(message, {
    type = "info",
    duration = 5000
} = {}) {

    const container = document.getElementById(
        "toast-container"
    );

    if (!container || !message) {
        return () => {};
    }

    const validTypes = [
        "success",
        "error",
        "warning",
        "info"
    ];

    const toastType = validTypes.includes(type)
        ? type
        : "info";

    const toast = document.createElement("div");

    toast.id = `toast-${++toastCounter}`;

    toast.className = `toast toast-${toastType}`;


    /* =========================
       2. Notification Title
    ========================= */

    const titles = {
        success: "Success",
        error: "Something went wrong",
        warning: "Please review",
        info: "Information"
    };

    const title = document.createElement("strong");

    title.className = "toast-title";

    title.textContent = titles[toastType];


    /* =========================
       3. Notification Message
    ========================= */

    const description = document.createElement("p");

    description.className = "toast-message";

    description.textContent = message;


    /* =========================
       4. Close Button
    ========================= */

    const closeButton = document.createElement("button");

    closeButton.type = "button";

    closeButton.className = "toast-close";

    closeButton.textContent = "×";

    closeButton.setAttribute(
        "aria-label",
        "Dismiss notification"
    );


    /* =========================
       5. Assemble Notification
    ========================= */

    const content = document.createElement("div");

    content.className = "toast-content";

    content.append(
        title,
        description
    );

    toast.append(
        content,
        closeButton
    );

    container.append(toast);


    /* =========================
       6. Dismiss Notification
    ========================= */

    let timer = null;

    let removed = false;

    function dismiss() {

        if (removed) {
            return;
        }

        removed = true;

        clearTimeout(timer);

        toast.remove();
    }


    /* =========================
       7. Automatic Dismissal
    ========================= */

    function startTimer() {

        clearTimeout(timer);

        if (
            Number.isFinite(duration) &&
            duration > 0
        ) {
            timer = setTimeout(
                dismiss,
                duration
            );
        }
    }

    function pauseTimer() {
        clearTimeout(timer);
    }


    /* =========================
       8. User Interaction
    ========================= */

    closeButton.addEventListener(
        "click",
        dismiss
    );

    toast.addEventListener(
        "mouseenter",
        pauseTimer
    );

    toast.addEventListener(
        "mouseleave",
        startTimer
    );

    toast.addEventListener(
        "focusin",
        pauseTimer
    );

    toast.addEventListener("focusout", (event) => {

        if (!toast.contains(event.relatedTarget)) {
            startTimer();
        }

    });


    /* =========================
       9. Start Notification
    ========================= */

    startTimer();

    return dismiss;
}


/* =========================
   10. Success Notification
========================= */

export function showSuccess(message) {

    return showToast(message, {
        type: "success",
        duration: 4000
    });
}


/* =========================
   11. Error Notification
========================= */

export function showError(message) {

    return showToast(message, {
        type: "error",
        duration: 0
    });
}


/* =========================
   12. Warning Notification
========================= */

export function showWarning(message) {

    return showToast(message, {
        type: "warning",
        duration: 7000
    });
}


/* =========================
   13. Information Notification
========================= */

export function showInfo(message) {

    return showToast(message, {
        type: "info",
        duration: 5000
    });
}


/* =========================
   14. Clear Notifications
========================= */

export function clearToasts() {

    const container = document.getElementById(
        "toast-container"
    );

    if (!container) {
        return;
    }

    const closeButtons = container.querySelectorAll(
        ".toast-close"
    );

    closeButtons.forEach(button => {
        button.click();
    });
}