/**
 * Clean Laundry Form Field Component
 *
 * Creates accessible, reusable form fields.
 */

import {
    showFieldError,
    clearFieldError
} from "../utils/validation.js";


let fieldCounter = 0;


/* =========================
   1. Create Form Field
========================= */

export function createFormField({

    name,
    label,
    type = "text",
    value = "",
    placeholder = "",
    required = false,
    disabled = false,
    help = "",
    error = "",
    options = [],
    onChange = null

} = {}) {

    if (!name || !label) {
        throw new Error("Field name and label are required.");
    }

    const id = `field-${++fieldCounter}`;


    /* =========================
       2. Wrapper
    ========================= */

    const wrapper = document.createElement("div");

    wrapper.className = "form-group";


    /* =========================
       3. Label
    ========================= */

    const labelElement = document.createElement("label");

    labelElement.htmlFor = id;
    labelElement.textContent = label;

    if (required) {

        const requiredMark = document.createElement("span");

        requiredMark.className = "required-mark";
        requiredMark.textContent = " *";
        requiredMark.setAttribute("aria-hidden", "true");

        labelElement.append(requiredMark);
    }


    /* =========================
       4. Input Element
    ========================= */

    let input;

    if (type === "textarea") {

        input = document.createElement("textarea");

    } else if (type === "select") {

        input = document.createElement("select");

        if (placeholder) {

            const emptyOption = document.createElement("option");

            emptyOption.value = "";
            emptyOption.textContent = placeholder;

            input.append(emptyOption);
        }

        for (const option of options) {

            const optionElement = document.createElement("option");

            optionElement.value = String(option.value);
            optionElement.textContent = option.label;

            input.append(optionElement);
        }

    } else {

        input = document.createElement("input");
        input.type = type;
    }

    input.id = id;
    input.name = name;
    input.value = String(value ?? "");
    input.required = required;
    input.disabled = disabled;

    if (placeholder && type !== "select") {
        input.placeholder = placeholder;
    }


    /* =========================
       5. Help Text
    ========================= */

    const helpElement = document.createElement("p");

    helpElement.id = `${id}-help`;
    helpElement.className = "form-help";
    helpElement.textContent = help;

    helpElement.hidden = !help;

    if (help) {
        input.setAttribute(
            "aria-describedby",
            helpElement.id
        );
    }


    /* =========================
       6. Error Message
    ========================= */

    const errorElement = document.createElement("p");

    errorElement.id = `${id}-error`;
    errorElement.className = "form-error";
    errorElement.setAttribute("aria-live", "polite");
    errorElement.hidden = true;


    /* =========================
       7. Set Error
    ========================= */

    function setError(message = "") {

        if (!message) {

            clearFieldError(input, errorElement);

            if (help) {
                input.setAttribute(
                    "aria-describedby",
                    helpElement.id
                );
            } else {
                input.removeAttribute("aria-describedby");
            }

            return;
        }

        showFieldError(
            input,
            errorElement,
            message
        );
    }


    /* =========================
       8. Handle Changes
    ========================= */

    function handleChange(event) {

        // Clear an old error when the user edits the field.
        if (!errorElement.hidden) {
            setError("");
        }

        if (typeof onChange === "function") {

            onChange(
                input.value,
                event
            );
        }
    }

    const changeEvent = type === "select"
        ? "change"
        : "input";

    input.addEventListener(
        changeEvent,
        handleChange
    );


    /* =========================
       9. Assemble Component
    ========================= */

    wrapper.append(
        labelElement,
        input,
        helpElement,
        errorElement
    );

    if (error) {
        setError(error);
    }


    /* =========================
       10. Public Methods
    ========================= */

    return {

        element: wrapper,

        input,

        getValue() {
            return input.value;
        },

        setValue(newValue) {
            input.value = String(newValue ?? "");
            setError("");
        },

        setError,

        setDisabled(isDisabled) {
            input.disabled = Boolean(isDisabled);
        },

        focus() {
            input.focus();
        },

        destroy() {

            input.removeEventListener(
                changeEvent,
                handleChange
            );

            wrapper.remove();
        }
    };
}