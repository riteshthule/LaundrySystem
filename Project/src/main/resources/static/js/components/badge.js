/**
 * Clean Laundry Status Badge
 *
 * Provides consistent, accessible status labels.
 */

const STATUS_CONFIG = {

    // Processing
    PENDING: {
        label: "Pending",
        tone: "warning"
    },

    IN_PROGRESS: {
        label: "In Progress",
        tone: "info"
    },

    COMPLETED: {
        label: "Completed",
        tone: "success"
    },

    READY: {
        label: "Ready",
        tone: "success"
    },

    // Due times
    OVERDUE: {
        label: "Overdue",
        tone: "danger"
    },

    DUE_SOON: {
        label: "Due Soon",
        tone: "warning"
    },

    ON_TIME: {
        label: "On Time",
        tone: "success"
    },

    // Payments
    UNPAID: {
        label: "Unpaid",
        tone: "danger"
    },

    PARTIAL: {
        label: "Partially Paid",
        tone: "warning"
    },

    PAID: {
        label: "Paid",
        tone: "success"
    },

    // Storage
    AVAILABLE: {
        label: "Available",
        tone: "success"
    },

    OCCUPIED: {
        label: "Occupied",
        tone: "warning"
    },

    // Fulfillment
    PICKED_UP: {
        label: "Picked Up",
        tone: "success"
    },

    DELIVERED: {
        label: "Delivered",
        tone: "success"
    },

    // General
    CANCELLED: {
        label: "Cancelled",
        tone: "neutral"
    },

    FAILED: {
        label: "Failed",
        tone: "danger"
    },

    UNKNOWN: {
        label: "Unknown",
        tone: "neutral"
    }
};


/* =========================
   1. Format Status Label
========================= */

export function formatStatusLabel(status) {

    if (typeof status !== "string" || !status.trim()) {
        return "Unknown";
    }

    return status
        .trim()
        .toLowerCase()
        .split("_")
        .filter(Boolean)
        .map(word =>
            word.charAt(0).toUpperCase() + word.slice(1)
        )
        .join(" ") || "Unknown";
}


/* =========================
   2. Get Badge Configuration
========================= */

export function getBadgeConfig(status) {

    const key = String(status ?? "")
        .trim()
        .toUpperCase();

    if (Object.hasOwn(STATUS_CONFIG, key)) {
        return { ...STATUS_CONFIG[key] };
    }

    return {
        label: formatStatusLabel(status),
        tone: "neutral"
    };
}


/* =========================
   3. Create Status Badge
========================= */

export function createBadge(status, {
    label,
    tone,
    showDot = true
} = {}) {

    const config = getBadgeConfig(status);

    const allowedTones = [
        "success",
        "warning",
        "danger",
        "info",
        "neutral"
    ];

    const selectedTone = tone ?? config.tone;

    const finalTone = allowedTones.includes(selectedTone)
        ? selectedTone
        : "neutral";

    const badge = document.createElement("span");

    badge.className = `badge badge-${finalTone}`;


    /* Optional decorative status dot */

    if (showDot) {

        const dot = document.createElement("span");

        dot.className = "badge-dot";

        dot.setAttribute("aria-hidden", "true");

        badge.append(dot);
    }


    /* Visible status text */

    const text = document.createElement("span");

    text.textContent = label ?? config.label;

    badge.append(text);

    return badge;
}


/* =========================
   4. Update Existing Badge
========================= */

export function updateBadge(badge, status, options = {}) {

    const updated = createBadge(status, options);

    badge.className = updated.className;

    badge.replaceChildren(...updated.childNodes);
}