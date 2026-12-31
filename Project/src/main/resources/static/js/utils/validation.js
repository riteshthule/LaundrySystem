/**
 * Clean Laundry Form Validation
 *
 * Shared validation functions for frontend forms.
 */

import { isValidDate } from "./dates.js";


/* =========================
   1. Required Field
========================= */

export function validateRequired(
    value,
    label = "This field"
) {

    if (
        value === null ||
        value === undefined ||
        String(value).trim() === ""
    ) {
        return `${label} is required.`;
    }

    return "";
}


/* =========================
   2. Customer Name
========================= */

export function validateName(value) {

    const name = String(value ?? "").trim();

    if (!name) {
        return "Enter the customer name.";
    }

    return "";
}


/* =========================
   3. Phone Number
========================= */

export function validatePhone(
    value,
    { required = false } = {}
) {

    const phone = String(value ?? "").trim();

    if (!phone) {

        return required
            ? "Enter a phone number."
            : "";

    }

    // Allow common formatting characters.
    const normalized = phone.replace(/[\s()-]/g, "");

    // Support Indian mobile numbers with or without +91.
    const match = /^(?:\+91)?([6-9]\d{9})$/
        .exec(normalized);

    if (!match) {

        return "Enter a valid 10-digit Indian mobile number.";

    }

    return "";
}


/* =========================
   4. Normalize Phone
========================= */

export function normalizePhone(value) {

    const phone = String(value ?? "")
        .trim()
        .replace(/[\s()-]/g, "");

    if (!phone) {
        return null;
    }

    const error = validatePhone(phone);

    if (error) {
        throw new Error(error);
    }

    return phone.replace(/^\+91/, "");
}


/* =========================
   5. Email Address
========================= */

export function validateEmail(
    value,
    { required = false } = {}
) {

    const email = String(value ?? "").trim();

    if (!email) {

        return required
            ? "Enter an email address."
            : "";

    }

    const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!pattern.test(email)) {
        return "Enter a valid email address.";
    }

    return "";
}


/* =========================
   6. Order Quantity
========================= */

export function validateQuantity(value) {

    const quantity = String(value ?? "").trim();

    if (!quantity) {
        return "Enter a quantity.";
    }

    // Allow up to three decimal places.
    const pattern = /^\d+(?:\.\d{1,3})?$/;

    if (!pattern.test(quantity)) {

        return "Enter a positive quantity with up to 3 decimal places.";

    }

    // Check positivity without rounding decimal input.
    if (!/[1-9]/.test(quantity)) {
        return "Quantity must be greater than zero.";
    }

    return "";
}


/* =========================
   7. Local Date
========================= */

export function validateDate(
    value,
    { required = true } = {}
) {

    const date = String(value ?? "").trim();

    if (!date) {

        return required
            ? "Select a date."
            : "";

    }

    if (!isValidDate(date)) {
        return "Select a valid date.";
    }

    return "";
}


/* =========================
   8. Date Range
========================= */

export function validateDateRange(from, to) {

    const fromError = validateDate(from);
    const toError = validateDate(to);

    if (fromError) {
        return "Select a valid start date.";
    }

    if (toError) {
        return "Select a valid end date.";
    }

    if (to < from) {
        return "End date must be on or after the start date.";
    }

    return "";
}


/* =========================
   9. Text Length
========================= */

export function validateLength(
    value,
    { min = 0, max, label = "Text" } = {}
) {

    const text = String(value ?? "").trim();

    if (text.length < min) {

        return `${label} must contain at least ${min} characters.`;

    }

    if (max !== undefined && text.length > max) {

        return `${label} must contain no more than ${max} characters.`;

    }

    return "";
}


/* =========================
   10. Numeric Range
========================= */

export function validateRange(
    value,
    { min, max, label = "Value" } = {}
) {

    const text = String(value ?? "").trim();

    if (!text) {
        return `${label} is required.`;
    }

    const number = Number(text);

    if (!Number.isFinite(number)) {
        return `Enter a valid number for ${label}.`;
    }

    if (min !== undefined && number < min) {
        return `${label} must be at least ${min}.`;
    }

    if (max !== undefined && number > max) {
        return `${label} must be at most ${max}.`;
    }

    return "";
}


/* =========================
   11. Validate Multiple Fields
========================= */

/**
 * Each rule returns an error message
 * or an empty string when valid.
 */

export function validateFields(values, rules) {

    const errors = {};

    for (const [field, validators] of Object.entries(rules)) {

        const fieldRules = Array.isArray(validators)
            ? validators
            : [validators];

        for (const validate of fieldRules) {

            const message = validate(values[field]);

            if (message) {
                errors[field] = message;
                break;
            }

        }

    }

    return {
        valid: Object.keys(errors).length === 0,
        errors
    };
}


/* =========================
   12. Clear Field Error
========================= */

export function clearFieldError(
    input,
    errorElement
) {

    if (input) {
        input.removeAttribute("aria-invalid");
    }

    if (errorElement) {
        errorElement.textContent = "";
        errorElement.hidden = true;
    }

}


/* =========================
   13. Show Field Error
========================= */

export function showFieldError(
    input,
    errorElement,
    message
) {

    if (!input || !errorElement) {
        return;
    }

    if (!message) {
        clearFieldError(input, errorElement);
        return;
    }

    input.setAttribute("aria-invalid", "true");

    if (errorElement.id) {

        const describedBy = (
            input.getAttribute("aria-describedby") || ""
        ).split(/\s+/).filter(Boolean);

        if (!describedBy.includes(errorElement.id)) {
            describedBy.push(errorElement.id);
        }

        input.setAttribute(
            "aria-describedby",
            describedBy.join(" ")
        );

    }

    errorElement.textContent = message;
    errorElement.hidden = false;

}