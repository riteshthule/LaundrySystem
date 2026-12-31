/**
 * Clean Laundry Date Utilities
 *
 * Default shop timezone: Asia/Kolkata
 */

const SHOP_TIME_ZONE = "Asia/Kolkata";
const SHOP_OFFSET = "+05:30";


/* =========================
   1. Format Date
========================= */

export function formatDate(value) {

    if (!value) {
        return "—";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return new Intl.DateTimeFormat("en-IN", {
        timeZone: SHOP_TIME_ZONE,
        day: "2-digit",
        month: "short",
        year: "numeric"
    }).format(date);
}


/* =========================
   2. Format Date and Time
========================= */

export function formatDateTime(value) {

    if (!value) {
        return "—";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return new Intl.DateTimeFormat("en-IN", {
        timeZone: SHOP_TIME_ZONE,
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    }).format(date);
}


/* =========================
   3. Format Time
========================= */

export function formatTime(value) {

    if (!value) {
        return "—";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return new Intl.DateTimeFormat("en-IN", {
        timeZone: SHOP_TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    }).format(date);
}


/* =========================
   4. Shop Date Parts
========================= */

function getShopDateParts(value = new Date()) {

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new Error("Enter a valid date.");
    }

    const formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: SHOP_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    });

    return Object.fromEntries(
        formatter
            .formatToParts(date)
            .filter(part => part.type !== "literal")
            .map(part => [part.type, part.value])
    );
}


/* =========================
   5. Today's Shop Date
========================= */

export function getToday() {

    const parts = getShopDateParts();

    return `${parts.year}-${parts.month}-${parts.day}`;
}


/* =========================
   6. Date Input Value
========================= */

export function toDateInput(value = new Date()) {

    const parts = getShopDateParts(value);

    return `${parts.year}-${parts.month}-${parts.day}`;
}


/* =========================
   7. Date-Time Input Value
========================= */

export function toDateTimeInput(value = new Date()) {

    const parts = getShopDateParts(value);

    return (
        `${parts.year}-${parts.month}-${parts.day}` +
        `T${parts.hour}:${parts.minute}`
    );
}


/* =========================
   8. Validate Local Date
========================= */

export function isValidDate(value) {

    if (typeof value !== "string") {
        return false;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );
}


/* =========================
   9. Convert Input to API Timestamp
========================= */

export function toApiDateTime(value) {

    if (typeof value !== "string") {
        throw new Error("Select a valid date and time.");
    }

    const match =
        /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/
            .exec(value);

    if (!match) {
        throw new Error("Select a valid date and time.");
    }

    const [, date, hour, minute] = match;

    if (
        !isValidDate(date) ||
        Number(hour) > 23 ||
        Number(minute) > 59
    ) {
        throw new Error("Select a valid date and time.");
    }

    return `${date}T${hour}:${minute}:00${SHOP_OFFSET}`;
}


/* =========================
   10. Due Status
========================= */

export function getDueStatus(
    dueAt,
    { dueSoonMinutes, now = Date.now() } = {}
) {

    if (!dueAt) {
        return "UNKNOWN";
    }

    const dueTime = new Date(dueAt).getTime();

    const currentTime = new Date(now).getTime();

    if (
        Number.isNaN(dueTime) ||
        Number.isNaN(currentTime)
    ) {
        return "UNKNOWN";
    }

    const difference = dueTime - currentTime;

    if (difference < 0) {
        return "OVERDUE";
    }

    if (
        Number.isFinite(dueSoonMinutes) &&
        dueSoonMinutes >= 0 &&
        difference <= dueSoonMinutes * 60 * 1000
    ) {
        return "DUE_SOON";
    }

    return "ON_TIME";
}


/* =========================
   11. Human-Friendly Due Label
========================= */

export function getDueLabel(
    dueAt,
    options = {}
) {

    const status = getDueStatus(dueAt, options);

    switch (status) {

        case "OVERDUE":
            return "Overdue";

        case "DUE_SOON":
            return "Due soon";

        case "ON_TIME":
            return "On time";

        default:
            return "No due time";
    }
}