/**
 * Clean Laundry Dialog Component
 *
 * Accessible confirmation dialogs using the native
 * HTML dialog element.
 */

let dialogCounter = 0;


/* =========================
   1. Confirmation Dialog
========================= */

export function confirmDialog({
    title = "Confirm action",
    message = "Do you want to continue?",
    confirmText = "Confirm",
    cancelText = "Cancel",
    danger = false
} = {}) {

    const dialog = document.getElementById("app-dialog");

    if (!dialog) {
        return Promise.reject(
            new Error("Shared dialog element was not found.")
        );
    }

    if (dialog.open) {
        return Promise.resolve(false);
    }

    const previousFocus = document.activeElement;

    const id = `confirm-dialog-${++dialogCounter}`;


    /* =========================
       2. Dialog Header
    ========================= */

    const header = document.createElement("div");

    header.className = "dialog-header";

    const heading = document.createElement("h2");

    heading.id = `${id}-title`;
    heading.className = "dialog-title";
    heading.textContent = title;

    header.append(heading);


    /* =========================
       3. Dialog Body
    ========================= */

    const body = document.createElement("div");

    body.className = "dialog-body";

    const description = document.createElement("p");

    description.id = `${id}-description`;
    description.textContent = message;

    body.append(description);


    /* =========================
       4. Action Buttons
    ========================= */

    const actions = document.createElement("div");

    actions.className = "dialog-actions";

    const cancelButton = document.createElement("button");

    cancelButton.type = "button";
    cancelButton.className = "button button-secondary";
    cancelButton.textContent = cancelText;

    const confirmButton = document.createElement("button");

    confirmButton.type = "button";

    confirmButton.className = danger
        ? "button button-danger"
        : "button button-primary";

    confirmButton.textContent = confirmText;

    actions.append(cancelButton, confirmButton);


    /* =========================
       5. Accessibility
    ========================= */

    dialog.setAttribute("aria-labelledby", heading.id);

    dialog.setAttribute(
        "aria-describedby",
        description.id
    );

    dialog.replaceChildren(
        header,
        body,
        actions
    );


    /* =========================
       6. Dialog Result
    ========================= */

    return new Promise((resolve, reject) => {

        let confirmed = false;


        function handleConfirm() {
            confirmed = true;
            dialog.close();
        }


        function handleCancel() {
            confirmed = false;
            dialog.close();
        }


        function handleClose() {

            cancelButton.removeEventListener(
                "click",
                handleCancel
            );

            confirmButton.removeEventListener(
                "click",
                handleConfirm
            );

            dialog.removeEventListener(
                "close",
                handleClose
            );

            dialog.replaceChildren();

            dialog.removeAttribute("aria-labelledby");

            dialog.removeAttribute("aria-describedby");

            if (previousFocus?.isConnected) {
                previousFocus.focus();
            }

            resolve(confirmed);
        }


        /* =========================
           7. Event Listeners
        ========================= */

        cancelButton.addEventListener(
            "click",
            handleCancel
        );

        confirmButton.addEventListener(
            "click",
            handleConfirm
        );

        dialog.addEventListener(
            "close",
            handleClose
        );


        /* =========================
           8. Open Dialog
        ========================= */

        try {

            dialog.showModal();

            // Start focus on the safer action.
            cancelButton.focus();

        } catch (error) {

            cancelButton.removeEventListener(
                "click",
                handleCancel
            );

            confirmButton.removeEventListener(
                "click",
                handleConfirm
            );

            dialog.removeEventListener(
                "close",
                handleClose
            );

            dialog.replaceChildren();

            reject(error);
        }

    });

}